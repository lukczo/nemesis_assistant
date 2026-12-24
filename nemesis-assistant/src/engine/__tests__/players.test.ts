import { describe, expect, it } from "vitest";
import {
  CHARACTER_CONFIG,
  getAvailableCharacters,
  removePlayer,
  revivePlayersWithAutoDoc,
  upsertPlayer,
  validatePlayersForStart,
} from "../players";
import type { CharacterClasses, Player, PlayersSelection } from "../players";

const emptySlots = (): [...PlayersSelection] => [undefined, undefined, undefined, undefined, undefined];

const player = (id: number, character?: CharacterClasses): Player => ({
  id,
  name: `Player ${id + 1}`,
  character,
  knowledge: 0,
  knowledgeTokenActive: false,
  status: "active",
});

describe("AutoDoc", () => {
  const dead = Object.freeze({ ...player(0, "rabbit"), status: "dead" } as const);
  const active = Object.freeze(player(2));
  const bunker = Object.freeze({ ...player(3), status: "bunker" } as const);
  const otherDead = Object.freeze({ ...player(4), status: "dead" } as const);
  const players: PlayersSelection = Object.freeze([dead, undefined, active, bunker, otherDead] as const);
  const eligible = { corpsePlayerIds: [0, 0, 1, 2, 3], medbayOperational: true };

  it("revives confirmed dead characters once and preserves the other slots", () => {
    const revived = revivePlayersWithAutoDoc(players, true, eligible);
    expect(revived).toEqual([{ ...dead, status: "active" }, undefined, active, bunker, otherDead]);
    expect(revived[2]).toBe(active);
    expect(revived[4]).toBe(otherDead);
    expect(revivePlayersWithAutoDoc(revived, true, eligible)).toBe(revived);
  });

  it("requires cooperative mode, corpse delivery and a working, empty Medbay", () => {
    expect(revivePlayersWithAutoDoc(players, false, eligible)).toBe(players);
    expect(revivePlayersWithAutoDoc(players, true, { ...eligible, medbayOperational: false })).toBe(players);
    expect(revivePlayersWithAutoDoc(players, true, { ...eligible, corpsePlayerIds: [] })).toBe(players);
  });
});

describe("player setup", () => {
  it("defines the starting conditions for all six characters", () => {
    expect(CHARACTER_CONFIG).toEqual({
      survivor: { startingKnowledge: 3, group: "survivor", startingRoom: "isolation" },
      rabbit: { startingKnowledge: 3, group: "survivor", startingRoom: "isolation" },
      watchman: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
      hacker: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
      astrobiologist: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
      cleaner: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
    });
  });

  it("lists only unclaimed classes", () => {
    expect(getAvailableCharacters(emptySlots())).toHaveLength(6);
    expect(getAvailableCharacters([player(0, "rabbit"), undefined, player(2)])).toEqual(
      expect.arrayContaining(["survivor", "watchman", "hacker", "astrobiologist", "cleaner"]),
    );
    expect(getAvailableCharacters([player(0, "rabbit")])).not.toContain("rabbit");
  });

  it("creates and updates players immutably and resets knowledge on class changes", () => {
    const empty = emptySlots();
    const selected = upsertPlayer(Object.freeze(empty), 4, {
      name: "Ada",
      character: "rabbit",
    });
    expect(empty[4]).toBeUndefined();
    expect(selected[4]).toEqual({
      id: 4, name: "Ada", character: "rabbit", knowledge: 3, knowledgeTokenActive: false, status: "active",
    });

    Object.freeze(selected[4]);
    const changed = upsertPlayer(Object.freeze(selected), 4, { character: "hacker" });
    expect(selected[4]?.knowledge).toBe(3);
    expect(changed[4]).toMatchObject({ name: "Ada", character: "hacker", knowledge: 0 });
    expect(upsertPlayer(changed, 4, { character: "survivor" })[4]?.knowledge).toBe(3);
  });

  it("keeps acquired knowledge and the token when editing only the name", () => {
    const slots = emptySlots();
    slots[0] = { ...player(0, "hacker"), knowledge: 5, knowledgeTokenActive: true };
    expect(upsertPlayer(slots, 0, { name: "Ada", character: "hacker" })[0]).toMatchObject({
      name: "Ada", knowledge: 5, knowledgeTokenActive: true,
    });
  });

  it("rejects a class held by another player for both new and existing slots", () => {
    const slots = emptySlots();
    slots[0] = player(0, "hacker");
    slots[2] = player(2, "rabbit");
    expect(upsertPlayer(slots, 1, { character: "hacker" })).toBe(slots);
    expect(upsertPlayer(slots, 2, { character: "hacker" })).toBe(slots);
  });

  it("rejects invalid slot indices", () => {
    const slots = emptySlots();
    for (const index of [-1, 0.5, 5]) {
      expect(upsertPlayer(slots, index, { name: "Ada" })).toBe(slots);
      expect(removePlayer(slots, index)).toBe(slots);
    }
  });

  it("removes a player without moving other slots and releases the class", () => {
    const slots = emptySlots();
    slots[1] = player(1, "hacker");
    slots[2] = player(2, "rabbit");
    const updated = removePlayer(Object.freeze(slots), 1);
    expect(slots[1]?.character).toBe("hacker");
    expect(updated[1]).toBeUndefined();
    expect(updated[2]).toBe(slots[2]);
    expect(getAvailableCharacters(updated)).toContain("hacker");
  });
});

describe("validatePlayersForStart", () => {
  it("accepts one player including a non-first slot, and five players", () => {
    const solo = [undefined, player(1, "hacker")];
    const five = getAvailableCharacters([]).slice(0, 5).map((character, id) => player(id, character));
    expect(validatePlayersForStart(solo)).toEqual({ valid: true, errors: [] });
    expect(validatePlayersForStart(five)).toEqual({ valid: true, errors: [] });
  });

  it("rejects zero and six players", () => {
    const six = getAvailableCharacters([]).map((character, id) => player(id, character));
    for (const players of [emptySlots(), six]) {
      expect(validatePlayersForStart(players)).toEqual({ valid: false, errors: ["player_count"] });
    }
  });

  it.each([undefined, "", " \t"])("rejects an empty name (%j)", (name) => {
    expect(validatePlayersForStart([{ ...player(0, "rabbit"), name }])).toEqual({
      valid: false, errors: ["name_required"],
    });
  });

  it("rejects missing and duplicate characters", () => {
    expect(validatePlayersForStart([player(0), player(1, "hacker"), player(2, "hacker")])).toEqual({
      valid: false, errors: ["character_required", "duplicate_character"],
    });
  });
});
