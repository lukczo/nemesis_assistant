import { describe, expect, it } from "vitest";
import {
  activateArchivesKnowledge,
  adjustEggsInNest,
  adjustPlayerKnowledge,
  createInitialLabState,
  getUnlockedWeaknessesForPlayer,
  researchObject,
  resolveQueenNest,
} from "../lab";
import { upsertPlayer } from "../players";
import type { PlayersSelection } from "../players";

function createPlayers(): PlayersSelection {
  const empty: PlayersSelection = [undefined, undefined, undefined, undefined, undefined];
  const survivor = upsertPlayer(empty, 0, { character: "survivor" });
  const withRabbit = upsertPlayer(survivor, 2, { character: "rabbit" });
  return upsertPlayer(withRabbit, 4, { character: "hacker" });
}

function playerAt(players: PlayersSelection, slot: number) {
  const player = players[slot];
  if (!player) throw new Error(`Missing test player in slot ${slot}`);
  return player;
}

describe("createInitialLabState", () => {
  it("starts with all Intruder weaknesses hidden and makes researched weaknesses available at any Knowledge", () => {
    const lab = createInitialLabState("intruders");
    const players = createPlayers();
    const hacker = playerAt(players, 4);
    expect(hacker.knowledge).toBe(0);
    expect(lab.eggsInNest).toBe(5);
    expect(lab.weaknesses.map(({ discovered }) => discovered)).toEqual([false, false, false]);
    expect(getUnlockedWeaknessesForPlayer(lab, { ...hacker, knowledge: 8 }, "intruders")).toEqual([]);

    let updated = lab;
    for (const { objectType } of lab.weaknesses) {
      const { nextLab, newlyDiscoveredWeakness } = researchObject(updated, players, 0, objectType);
      expect(newlyDiscoveredWeakness).toBe(true);
      updated = nextLab;
    }
    expect(getUnlockedWeaknessesForPlayer(updated, hacker, "intruders")).toEqual(updated.weaknesses);
    expect(getUnlockedWeaknessesForPlayer(updated, hacker)).toEqual([]);
  });

  it("starts with five eggs, a hidden Nest and the first weakness revealed", () => {
    const lab = createInitialLabState();
    expect(lab).toMatchObject({
      eggsInNest: 5,
      nestDiscovered: false,
      weaknesses: [
        { slotIndex: 0, objectType: "egg", requiredKnowledge: 3, discovered: true },
        { slotIndex: 1, objectType: "corpse", requiredKnowledge: 5, discovered: false },
        { slotIndex: 2, objectType: "carcass", requiredKnowledge: 8, discovered: false },
      ],
    });
  });

  it("lets the Survivor and Lab Rat use the initial weakness and checks both unlock conditions", () => {
    const lab = createInitialLabState();
    const players = createPlayers();
    expect(getUnlockedWeaknessesForPlayer(lab, playerAt(players, 0))).toEqual([lab.weaknesses[0]]);
    expect(getUnlockedWeaknessesForPlayer(lab, playerAt(players, 2))).toEqual([lab.weaknesses[0]]);
    expect(getUnlockedWeaknessesForPlayer(lab, playerAt(players, 4))).toEqual([]);
    const trained = adjustPlayerKnowledge(players, 4, 3);
    expect(getUnlockedWeaknessesForPlayer(lab, playerAt(trained, 4))).toEqual([lab.weaknesses[0]]);
    const expert = adjustPlayerKnowledge(trained, 4, 5);
    expect(getUnlockedWeaknessesForPlayer(lab, playerAt(expert, 4))).toEqual([lab.weaknesses[0]]);
  });
});

describe("researchObject", () => {
  it("gains three Knowledge per object and reveals only the first of each type", () => {
    const lab = Object.freeze(createInitialLabState());
    lab.weaknesses.forEach(Object.freeze);
    Object.freeze(lab.weaknesses);
    const players = Object.freeze(createPlayers());
    Object.freeze(players[4]);

    const first = researchObject(lab, players, 4, "corpse");
    expect(first).toMatchObject({ newlyDiscoveredWeakness: true, discardObject: true });
    expect(first.nextPlayers[4]?.knowledge).toBe(3);
    expect(first.nextLab.weaknesses[1].discovered).toBe(true);
    expect(first.nextLab.weaknesses[2]).toBe(lab.weaknesses[2]);
    expect(getUnlockedWeaknessesForPlayer(first.nextLab, playerAt(first.nextPlayers, 4))).toEqual([lab.weaknesses[0]]);

    const repeat = researchObject(first.nextLab, first.nextPlayers, 4, "corpse");
    expect(repeat).toMatchObject({ newlyDiscoveredWeakness: false, discardObject: true });
    expect(repeat.nextPlayers[4]?.knowledge).toBe(6);
    expect(repeat.nextLab).toBe(first.nextLab);
    expect(getUnlockedWeaknessesForPlayer(repeat.nextLab, playerAt(repeat.nextPlayers, 4))).toEqual(
      repeat.nextLab.weaknesses.slice(0, 2),
    );
    const last = researchObject(repeat.nextLab, repeat.nextPlayers, 4, "carcass");
    expect(last.nextPlayers[4]?.knowledge).toBe(9);
    expect(getUnlockedWeaknessesForPlayer(last.nextLab, playerAt(last.nextPlayers, 4))).toEqual(last.nextLab.weaknesses);
  });

  it("uses a carried egg without changing the number still in the Nest", () => {
    const lab = createInitialLabState();
    const result = researchObject(lab, createPlayers(), 0, "egg");
    expect(result.nextLab).toBe(lab);
    expect(result.nextPlayers[0]?.knowledge).toBe(6);
    expect(result).toMatchObject({ newlyDiscoveredWeakness: false, discardObject: true });
  });

  it("leaves all state untouched when the player is missing", () => {
    const lab = createInitialLabState();
    const players = createPlayers();
    expect(researchObject(lab, players, 1, "carcass")).toEqual({
      nextLab: lab,
      nextPlayers: players,
      newlyDiscoveredWeakness: false,
      discardObject: false,
    });
  });
});

describe("activateArchivesKnowledge", () => {
  it("activates each player's token only once, even if they later lose Knowledge", () => {
    const players = createPlayers();
    const activated = activateArchivesKnowledge(players, 0);
    expect(activated[0]).toMatchObject({ knowledge: 5, knowledgeTokenActive: true });
    expect(activated[2]).toBe(players[2]);
    const reduced = adjustPlayerKnowledge(activated, 0, -5);
    expect(reduced[0]).toMatchObject({ knowledge: 0, knowledgeTokenActive: true });
    expect(activateArchivesKnowledge(reduced, 0)).toBe(reduced);
    expect(activateArchivesKnowledge(reduced, 1)).toBe(reduced);
    expect(activateArchivesKnowledge(reduced, 2)[2]).toMatchObject({ knowledge: 5, knowledgeTokenActive: true });
  });
});

it("keeps knowledge above or at zero and ignores invalid deltas", () => {
  const players = createPlayers();
  const adjusted = adjustPlayerKnowledge(players, 2, -10);
  expect(adjusted[2]?.knowledge).toBe(0);
  expect(adjustPlayerKnowledge(adjusted, 2, -1)).toBe(adjusted);
  expect(adjustPlayerKnowledge(adjusted, 2, Number.NaN)).toBe(adjusted);
});

it("adjusts eggs in either direction and keeps the count above or at zero", () => {
  const lab = createInitialLabState();
  const empty = adjustEggsInNest(lab, -7);
  expect(empty.eggsInNest).toBe(0);
  expect(adjustEggsInNest(empty, -1)).toBe(empty);
  expect(adjustEggsInNest(empty, Number.POSITIVE_INFINITY)).toBe(empty);
  expect(adjustEggsInNest(empty, 1).eggsInNest).toBe(1);
  expect(lab.eggsInNest).toBe(5);
});

it("adds a Queen egg to an undiscovered or unoccupied Nest and otherwise prompts an encounter", () => {
  const hidden = createInitialLabState();
  const discovered = { ...hidden, nestDiscovered: true };

  expect(resolveQueenNest(hidden)).toMatchObject({ outcome: "egg-added", nextLab: { eggsInNest: 6 } });
  expect(resolveQueenNest(discovered)).toEqual({ outcome: "check-occupancy", nextLab: discovered });
  expect(resolveQueenNest(discovered, false)).toMatchObject({ outcome: "egg-added", nextLab: { eggsInNest: 6 } });
  expect(resolveQueenNest(discovered, true)).toEqual({ outcome: "encounter", nextLab: discovered });
});
