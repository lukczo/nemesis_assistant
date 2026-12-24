import { describe, expect, it, vi } from "vitest";
import {
  addSurpriseValues,
  addTokenToBag,
  createInitialBag,
  developColony,
  drawForEncounter,
  getBagSummary,
  getTokenKind,
  removeUnleashed,
  replenishAfterLastBlank,
  returnUnleashedToBag,
} from "../bag";
import type { BagTokenKind, ColonyState } from "../bag";

function frozenColony(kinds: BagTokenKind[], unleashed: ColonyState["unleashed"] = []): ColonyState {
  const bag = addSurpriseValues(kinds);
  Object.freeze(bag);
  Object.freeze(unleashed);
  return Object.freeze({ bag, unleashed });
}

describe("createInitialBag", () => {
  it("uses single-value Intruder tokens and selects them from the supply without replacement", () => {
    const bag = createInitialBag(2, "intruders", () => 0);
    expect(getBagSummary(bag).counts).toEqual({ blank: 1, larva: 4, creeper: 1, adult: 5, breeder: 0, queen: 1 });
    expect(bag.filter((token) => getTokenKind(token) === "adult")).toEqual([
      ...Array.from({ length: 4 }, () => ({ kind: "adult", surprise: 2 })),
      { kind: "adult", surprise: 3 },
    ]);
    expect(bag.every((token) => token === "blank" || "surprise" in token)).toBe(true);
    expect(createInitialBag(2, "intruders", () => 0.99)).not.toEqual(bag);
  });

  it.each([[1, 4], [2, 5], [5, 8]])("sets up the bag for %i players", (players, adults) => {
    const bag = createInitialBag(players);

    expect(bag).toHaveLength(10 + players);
    expect(getBagSummary(bag)).toEqual({
      counts: { blank: 1, larva: 4, creeper: 1, adult: adults, breeder: 0, queen: 1 },
      nonBlankCount: 9 + players,
    });
  });
});

it("keeps replenished, evolved and returned Intruders single-valued", () => {
  const intruderBag: ColonyState = { bag: ["blank", { kind: "creeper", surprise: 1 }], unleashed: ["queen"] };
  const rng = () => 0;
  expect(addTokenToBag(intruderBag, "adult", rng, "intruders").bag.at(-1)).toEqual({ kind: "adult", surprise: 2 });
  expect(replenishAfterLastBlank({ ...intruderBag, bag: ["blank"] }, rng, "intruders").bag)
    .toEqual(["blank", { kind: "adult", surprise: 2 }]);
  expect(developColony(intruderBag, () => 0.99, "intruders").nextState.bag)
    .toEqual(["blank", { kind: "breeder", surprise: 4 }]);
  expect(returnUnleashedToBag(intruderBag, "queen", rng, "intruders").bag.at(-1)).toEqual({ kind: "queen", surprise: 4 });
});

describe("drawForEncounter", () => {
  it("moves the token at the drawn index from the bag to the board", () => {
    const state = frozenColony(["adult", "blank", "adult"], ["creeper"]);
    const rng = vi.fn(() => 0.9);

    expect(drawForEncounter(state, rng)).toEqual({
      nextState: { bag: state.bag.slice(0, 2), unleashed: ["creeper", "adult"] },
      drawnToken: state.bag[2],
      isLastBlank: false,
    });
    expect(rng).toHaveBeenCalledTimes(1);
  });

  it("keeps a blank in the bag without adding an adult when other tokens remain", () => {
    const state = frozenColony(["queen", "blank", "adult"]);

    const result = drawForEncounter(state, () => 0.5);
    expect(result.nextState).toBe(state);
    expect(result.drawnToken).toBe("blank");
    expect(result.isLastBlank).toBe(false);
  });

  it("reports the last blank and leaves both pools alone until an adult is confirmed", () => {
    const state = frozenColony(["blank"], ["adult"]);

    expect(drawForEncounter(state, () => 0)).toEqual({
      nextState: state,
      drawnToken: "blank",
      isLastBlank: true,
    });
  });
});

describe("replenishAfterLastBlank", () => {
  it("adds a confirmed adult exactly once while only the blank remains", () => {
    const state = frozenColony(["blank"], ["adult"]);
    const nextState = replenishAfterLastBlank(state, () => 0);

    expect(nextState).toEqual({ bag: addSurpriseValues(["blank", "adult"]), unleashed: ["adult"] });
    expect(replenishAfterLastBlank(nextState)).toBe(nextState);
  });

  const otherBags: { bag: BagTokenKind[] }[] = [
    { bag: [] }, { bag: ["adult"] }, { bag: ["blank", "queen"] },
  ];

  it.each(otherBags)("leaves any other bag unchanged ($bag)", ({ bag }) => {
    const state = frozenColony(bag);
    expect(replenishAfterLastBlank(state)).toBe(state);
  });
});

describe("developColony", () => {
  const cases: { token: BagTokenKind; expectedBag: BagTokenKind[]; effect: string }[] = [
    { token: "larva", expectedBag: ["queen", "adult", "adult"], effect: "none" },
    { token: "creeper", expectedBag: ["queen", "adult", "breeder"], effect: "none" },
    { token: "blank", expectedBag: ["queen", "blank", "adult", "adult"], effect: "none" },
    { token: "adult", expectedBag: ["queen", "adult", "adult"], effect: "roll-noise" },
    { token: "breeder", expectedBag: ["queen", "breeder", "adult"], effect: "roll-noise" },
    { token: "queen", expectedBag: ["queen", "queen", "adult"], effect: "check-nest" },
  ];

  it.each(cases)("develops the colony when drawing $token", ({ token, expectedBag, effect }) => {
    const state = frozenColony(["queen", token, "adult"], ["larva"]);
    const rng = vi.fn(() => 0.5);

    const { nextState, drawnToken, effect: actualEffect } = developColony(state, rng);

    expect(nextState.bag.map(getTokenKind)).toEqual(expectedBag);
    expect(nextState.unleashed).toEqual(["larva"]);
    expect(drawnToken).toBe(token);
    expect(actualEffect).toBe(effect);
    expect(rng).toHaveBeenCalledTimes(effect === "none" ? 2 : 1);
  });
});

it("returns no token or effect on an empty bag without calling the RNG", () => {
  const state = frozenColony([], ["adult"]);
  const rng = vi.fn(() => 0);

  const encounter = drawForEncounter(state, rng);
  expect(encounter.nextState).toBe(state);
  expect(encounter.drawnToken).toBeUndefined();
  expect(encounter.isLastBlank).toBe(false);

  const development = developColony(state, rng);
  expect(development.nextState).toBe(state);
  expect(development.drawnToken).toBeUndefined();
  expect(development.effect).toBe("none");
  expect(rng).not.toHaveBeenCalled();
});

describe("colony token changes", () => {
  it.each(["queen", "blank"] as const)("adds %s only to the bag", (token) => {
    const state = frozenColony(["blank"], ["creeper"]);

    expect(addTokenToBag(state, token, () => 0)).toEqual({
      bag: addSurpriseValues(["blank", token]),
      unleashed: ["creeper"],
    });
  });

  it("returns exactly one matching stalker to the bag", () => {
    const state = frozenColony(["blank"], ["adult", "queen", "adult"]);

    expect(returnUnleashedToBag(state, "adult", () => 0)).toEqual({
      bag: addSurpriseValues(["blank", "adult"]),
      unleashed: ["queen", "adult"],
    });
  });

  it("removes exactly one matching stalker from the board", () => {
    const state = frozenColony(["blank"], ["creeper", "queen", "creeper"]);

    expect(removeUnleashed(state, "creeper")).toEqual({
      bag: ["blank"],
      unleashed: ["queen", "creeper"],
    });
  });

  it("leaves all tokens in place when the requested stalker is absent", () => {
    const state = frozenColony(["blank"], ["queen", "adult"]);

    expect(returnUnleashedToBag(state, "larva")).toBe(state);
    expect(removeUnleashed(state, "larva")).toBe(state);
  });
});

describe("getBagSummary", () => {
  it("counts no monsters in an empty bag or a bag containing only blanks", () => {
    expect(getBagSummary([]).nonBlankCount).toBe(0);
    expect(getBagSummary(["blank", "blank"]).nonBlankCount).toBe(0);
  });

  it("counts monsters even when the bag has no blank", () => {
    expect(getBagSummary(frozenColony(["larva", "breeder", "breeder"]).bag)).toEqual({
      counts: { blank: 0, larva: 1, creeper: 0, adult: 0, breeder: 2, queen: 0 },
      nonBlankCount: 3,
    });
  });

  it("excludes every blank from the monster count", () => {
    const { bag } = frozenColony(["blank", "adult", "blank"]);
    expect(getBagSummary(bag)).toEqual({
      counts: { blank: 2, larva: 0, creeper: 0, adult: 1, breeder: 0, queen: 0 },
      nonBlankCount: 1,
    });
  });
});
