import { describe, expect, it } from "vitest";
import {
  canEnterCssPod,
  createInitialCssState,
  enterCssPod,
  moveCssToken,
  resolveCssLaunch,
} from "../css";
import type { CssPodId, CssState, CssTokenEffect } from "../css";

function stateWithToken(effect: CssTokenEffect = "launch_a"): CssState {
  return {
    tokens: [{ id: "token", effect, space: 8, revealed: false }],
    pods: { A: null, B: null, C: null },
    evacuatedPlayerIds: [],
  };
}

describe("CSS setup", () => {
  it("deals six distinct, face-down tokens to the printed spaces and leaves one out", () => {
    const state = createInitialCssState(() => 0.99);
    expect(state.tokens.map(({ space }) => space)).toEqual([10, 8, 6, 4, 2, 1]);
    expect(state.tokens.every(({ revealed }) => !revealed)).toBe(true);
    expect(new Set(state.tokens.map(({ id }) => id)).size).toBe(6);
    expect(state).toMatchObject({ pods: { A: null, B: null, C: null }, evacuatedPlayerIds: [] });
    expect(createInitialCssState(() => 0.99)).toEqual(state);
    expect(createInitialCssState(() => 0).tokens).not.toEqual(state.tokens);
    const effectsById = new Map(
      [state, createInitialCssState(() => 0)].flatMap(({ tokens }) => tokens.map(({ id, effect }) => [id, effect])),
    );
    expect([...effectsById.values()].sort()).toEqual([
      "launch_a", "launch_all", "launch_b", "launch_c", "no_launch", "no_launch", "no_launch",
    ]);
  });
});

describe("entering a CSS pod", () => {
  it("boards a player only when their pod is free and the time space has a CSS token", () => {
    const state = stateWithToken("no_launch");
    const next = enterCssPod(state, 8, "A", 0);

    expect(canEnterCssPod(state, 8, "A")).toBe(true);
    expect(next.pods).toEqual({ A: 0, B: null, C: null });
    expect(state.pods.A).toBeNull();
    expect(canEnterCssPod(next, 8, "A")).toBe(false);
    expect(enterCssPod(next, 8, "A", 1)).toBe(next);
    expect(canEnterCssPod(state, 7, "B")).toBe(false);
    expect(enterCssPod(state, 7, "B", 1)).toBe(state);
    expect(canEnterCssPod(resolveCssLaunch(state, 8).nextState, 8, "C")).toBe(true);
  });

  it("blocks players already in another pod and players who have evacuated", () => {
    const state = stateWithToken();
    state.pods.B = 2;
    state.evacuatedPlayerIds = [3];

    expect(enterCssPod(state, 8, "A", 2)).toBe(state);
    expect(enterCssPod(state, 8, "C", 3)).toBe(state);
  });
});

describe("CSS launch", () => {
  it.each<[CssTokenEffect, number[], number[]]>([
    ["launch_a", [0], [1, 2]],
    ["launch_b", [1], [0, 2]],
    ["launch_c", [2], [0, 1]],
    ["launch_all", [0, 1, 2], []],
    ["no_launch", [], [0, 1, 2]],
  ])("resolves %s and empties every pod", (effect, evacuatedIds, returnedWithHeavyWoundIds) => {
    const state = stateWithToken(effect);
    state.pods = { A: 0, B: 1, C: 2 };
    state.evacuatedPlayerIds = [3];
    const result = resolveCssLaunch(state, 8);

    expect(result).toEqual({
      nextState: {
        tokens: [{ ...state.tokens[0], revealed: true }],
        pods: { A: null, B: null, C: null },
        evacuatedPlayerIds: [3, ...evacuatedIds],
      },
      triggeredToken: { ...state.tokens[0], revealed: true },
      evacuatedIds,
      returnedWithHeavyWoundIds,
    });
    expect(state.pods).toEqual({ A: 0, B: 1, C: 2 });
    expect(state.evacuatedPlayerIds).toEqual([3]);
    expect(state.tokens[0].revealed).toBe(false);
  });

  it("returns an occupant with a wound even if the pod named by the token is empty", () => {
    const state = enterCssPod(stateWithToken(), 8, "B", 1);
    expect(resolveCssLaunch(state, 8)).toMatchObject({ evacuatedIds: [], returnedWithHeavyWoundIds: [1] });
  });

  it("does nothing without a token to reveal, including when the token is already resolved", () => {
    const state = stateWithToken();
    const resolved = resolveCssLaunch(state, 8).nextState;

    for (const [current, space] of [[state, 7], [resolved, 8]] as const) {
      expect(resolveCssLaunch(current, space)).toEqual({
        nextState: current,
        triggeredToken: null,
        evacuatedIds: [],
        returnedWithHeavyWoundIds: [],
      });
    }
  });
});

describe("CSS Control", () => {
  it.each([-1, 1] as const)("moves a token by %i onto a free space, including the current time space", (delta) => {
    const state = stateWithToken();
    const next = moveCssToken(state, "token", delta, 8 + delta);
    expect(next.tokens).toEqual([{ ...state.tokens[0], space: 8 + delta }]);
    expect(state.tokens[0].space).toBe(8);
  });

  it("blocks moves outside the track, off the current time space, or onto another token", () => {
    const state = stateWithToken();
    state.tokens.push(
      { ...state.tokens[0], id: "occupied", space: 7, revealed: true },
      { ...state.tokens[0], id: "minimum", space: 1 },
      { ...state.tokens[0], id: "maximum", space: 15 },
    );
    expect(moveCssToken(state, "minimum", -1, 11)).toBe(state);
    expect(moveCssToken(state, "maximum", 1, 11)).toBe(state);
    expect(moveCssToken(state, "token", -1, 11)).toBe(state);
    expect(moveCssToken(state, "token", 1, 8)).toBe(state);
    expect(moveCssToken(state, "missing", 1, 11)).toBe(state);
  });

  it.each<[CssPodId, number]>([["A", 7], ["C", 9]])("uses the current CSS schedule when entering pod %s", (pod, space) => {
    const next = moveCssToken(stateWithToken(), "token", space === 7 ? -1 : 1, space);
    expect(canEnterCssPod(next, 8, pod)).toBe(false);
    expect(canEnterCssPod(next, space, pod)).toBe(true);
  });
});
