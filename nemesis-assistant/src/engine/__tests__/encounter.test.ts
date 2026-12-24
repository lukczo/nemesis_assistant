import { describe, expect, it } from "vitest";
import type { ColonyState } from "../bag";
import { resolveEncounter, selectAlienAttackTarget } from "../encounter";

describe("resolveEncounter", () => {
  it.each([false, true])("uses a single Intruder threshold when darkness is %s", (isDark) => {
    const token = { kind: "adult", surprise: 4 } as const;
    const colony: ColonyState = { bag: [token], unleashed: [] };
    expect(resolveEncounter(colony, { isDark, handSize: 3 }, () => 0)).toMatchObject({
      token, threshold: 4, surpriseAttack: true,
    });
    expect(resolveEncounter(colony, { isDark, handSize: 4 }, () => 0)).toMatchObject({
      token, threshold: 4, surpriseAttack: false,
    });
  });

  it("uses the upper value in light and the lower value in darkness for the same token", () => {
    const adult = Object.freeze({ kind: "adult", surpriseLight: 3, surpriseDark: 5 } as const);
    const colony: ColonyState = { bag: ["blank", adult], unleashed: [] };
    Object.freeze(colony.bag);
    Object.freeze(colony.unleashed);

    expect(resolveEncounter(colony, { isDark: false, handSize: 3 }, () => 0.75)).toMatchObject({
      type: "stalker",
      token: adult,
      threshold: 3,
      surpriseAttack: false,
      nextState: { bag: ["blank"], unleashed: ["adult"] },
    });
    expect(resolveEncounter(colony, { isDark: true, handSize: 3 }, () => 0.75)).toMatchObject({
      type: "stalker",
      token: adult,
      threshold: 5,
      surpriseAttack: true,
    });
  });

  it("returns a blank without adding to a bag that still has other tokens", () => {
    const colony: ColonyState = {
      bag: ["blank", { kind: "larva", surpriseLight: 1, surpriseDark: 2 }],
      unleashed: [],
    };

    expect(resolveEncounter(colony, { isDark: false, handSize: 0 }, () => 0)).toEqual({
      type: "blank",
      nextState: colony,
      addedAdultOnLastBlank: false,
    });
  });

  it("adds an adult from the reserve when the blank was the last token", () => {
    const colony: ColonyState = { bag: ["blank"], unleashed: [] };

    expect(resolveEncounter(colony, { isDark: true, handSize: 0 }, () => 0)).toMatchObject({
      type: "blank",
      nextState: { bag: ["blank", { kind: "adult" }], unleashed: [] },
      addedAdultOnLastBlank: true,
    });
    expect(colony.bag).toEqual(["blank"]);
  });

  it("keeps the last blank on its own when every adult token is in use", () => {
    const colony: ColonyState = { bag: ["blank"], unleashed: Array(12).fill("adult") };

    expect(resolveEncounter(colony, { isDark: true, handSize: 0 }, () => 0)).toEqual({
      type: "blank",
      nextState: colony,
      addedAdultOnLastBlank: false,
    });
  });

  it("handles an empty bag without reporting a blank encounter", () => {
    const colony: ColonyState = { bag: [], unleashed: [] };

    expect(resolveEncounter(colony, { isDark: true, handSize: 0 })).toEqual({
      type: "empty",
      nextState: colony,
    });
  });
});

describe("selectAlienAttackTarget", () => {
  it("targets the smallest hand and breaks ties by turn order", () => {
    const earliest = { playerId: 2, handSize: 4, turnOrder: 0 };
    const later = { playerId: 1, handSize: 2, turnOrder: 2 };
    const target = { playerId: 4, handSize: 2, turnOrder: 1 };

    expect(selectAlienAttackTarget(Object.freeze([later, earliest, target]))).toBe(target);
    expect(selectAlienAttackTarget([target, earliest, later])).toBe(target);
  });

  it("has no target without candidates", () => {
    expect(selectAlienAttackTarget([])).toBeUndefined();
  });
});
