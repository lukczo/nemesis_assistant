import { describe, expect, it } from "vitest";
import {
  CONTINGENCY_PLANS,
  createInitialContingencyState,
  returnPlayerPlansToNeutral,
  revealActivePlan,
  takePlanFromNeutralPool,
} from "../contingency";
import type { ContingencyState } from "../contingency";

const noSwap = () => 0.99;

function expectCompletePool(state: ContingencyState) {
  const tokens = [state.activePlan, ...Object.values(state.playerPlans).flat(), ...state.neutralPool];
  expect(tokens).toHaveLength(7);
  expect(new Set(tokens)).toEqual(new Set(Object.keys(CONTINGENCY_PLANS)));
}

describe("contingency plans", () => {
  it("starts cooperative games with one public neutral token and no private tokens", () => {
    const state = createInitialContingencyState([1, 4], noSwap, true);
    expect(state.activePlan).toBe("save-all");
    expect(state.activePlanRevealed).toBe(false);
    expect(state.playerPlans).toEqual({});
    expect(state.neutralPool).toHaveLength(6);
    expect(state.revealedNeutralPlans).toEqual(["kill-isolation"]);
    expect(createInitialContingencyState([1, 4], () => 0, true).revealedNeutralPlans)
      .not.toEqual(state.revealedNeutralPlans);
    expectCompletePool(state);
  });

  it("reveals further cooperative draws publicly and skips already revealed tokens", () => {
    const state = Object.freeze(createInitialContingencyState([1, 4], noSwap, true));
    const next = takePlanFromNeutralPool(state, 4, () => 0);
    expect(next.revealedNeutralPlans).toEqual(["kill-isolation", "kill-css"]);
    expect(next.neutralPool).toBe(state.neutralPool);
    expect(next.playerPlans).toEqual({});
    expect(returnPlayerPlansToNeutral(next, 4)).toBe(next);
    const fullyRevealed = { ...next, revealedNeutralPlans: next.neutralPool };
    expect(takePlanFromNeutralPool(fullyRevealed, 4, noSwap)).toBe(fullyRevealed);
    expectCompletePool(next);
  });

  it.each([
    { playerIds: [4], perPlayer: 1, remaining: 5 },
    { playerIds: [1, 4], perPlayer: 2, remaining: 2 },
    { playerIds: [0, 2, 4], perPlayer: 1, remaining: 3 },
    { playerIds: [0, 1, 3, 4], perPlayer: 1, remaining: 2 },
    { playerIds: [0, 1, 2, 3, 4], perPlayer: 1, remaining: 1 },
  ])("deals $perPlayer token(s) to each player in $playerIds", ({ playerIds, perPlayer, remaining }) => {
    const state = createInitialContingencyState(playerIds, noSwap);

    expect(Object.keys(state.playerPlans)).toEqual(playerIds.map(String));
    for (const id of playerIds) expect(state.playerPlans[id]).toHaveLength(perPlayer);
    expect(state.neutralPool).toHaveLength(remaining);
    expect(state.activePlanRevealed).toBe(false);
    expectCompletePool(state);
  });

  it("uses the supplied RNG to shuffle the whole pool, including the active plan", () => {
    const ordered = createInitialContingencyState([3, 1], noSwap);
    const shuffled = createInitialContingencyState([3, 1], () => 0);

    expect(ordered.playerPlans[3]).toEqual(Object.keys(CONTINGENCY_PLANS).slice(1, 3));
    expect(shuffled.activePlan).not.toBe(ordered.activePlan);
    expectCompletePool(shuffled);
  });

  it("moves a randomly selected neutral token without mutating the old state", () => {
    const state = createInitialContingencyState([1, 4], noSwap);
    const [first, second] = state.neutralPool;
    Object.freeze(state.neutralPool);
    Object.freeze(state.playerPlans[4]);
    Object.freeze(state.playerPlans);
    Object.freeze(state);

    const next = takePlanFromNeutralPool(state, 4, noSwap);

    expect(next.playerPlans[4]).toEqual([...state.playerPlans[4], second]);
    expect(next.playerPlans[1]).toBe(state.playerPlans[1]);
    expect(next.neutralPool).toEqual([first]);
    expectCompletePool(next);
  });

  it("leaves an empty pool and unknown players alone", () => {
    const state = createInitialContingencyState([0, 1, 2, 3, 4], noSwap);
    const empty = takePlanFromNeutralPool(state, 0, noSwap);

    expect(empty.neutralPool).toEqual([]);
    expect(takePlanFromNeutralPool(empty, 0, noSwap)).toBe(empty);
    expect(takePlanFromNeutralPool(state, 7, noSwap)).toBe(state);
    expect(returnPlayerPlansToNeutral(state, 7)).toBe(state);
  });

  it("returns all of a dead player's tokens and can be repeated safely", () => {
    const state = takePlanFromNeutralPool(createInitialContingencyState([1, 4], noSwap), 4, noSwap);
    Object.freeze(state.neutralPool);
    Object.freeze(state.playerPlans[4]);
    Object.freeze(state.playerPlans);
    Object.freeze(state);

    const next = returnPlayerPlansToNeutral(state, 4);

    expect(next.playerPlans[4]).toEqual([]);
    expect(next.playerPlans[1]).toBe(state.playerPlans[1]);
    expect(next.neutralPool).toEqual([...state.neutralPool, ...state.playerPlans[4]]);
    expect(returnPlayerPlansToNeutral(next, 4)).toBe(next);
    expectCompletePool(next);
  });

  it("keeps the active plan unchanged through draws and returns until explicitly revealed", () => {
    const state = createInitialContingencyState([2], noSwap);
    const drawn = takePlanFromNeutralPool(state, 2, () => 0);
    const returned = returnPlayerPlansToNeutral(drawn, 2);

    for (const current of [drawn, returned]) {
      expect(current.activePlan).toBe(state.activePlan);
      expect(current.activePlanRevealed).toBe(false);
      expectCompletePool(current);
    }

    const revealed = revealActivePlan(Object.freeze(returned));
    expect(revealed).toEqual({ ...returned, activePlanRevealed: true });
    expect(revealActivePlan(revealed)).toBe(revealed);
  });
});
