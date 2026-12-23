import { describe, expect, it } from "vitest";
import {
  advanceEventStep,
  createInitialRoundState,
  EVENT_PHASE_ORDER,
  startEventPhase,
  triggerEndGame,
} from "../round";

describe("round transitions", () => {
  it("starts in the player phase and visits all six event steps before round two", () => {
    const initial = Object.freeze(createInitialRoundState());
    expect(initial).toEqual({
      roundNumber: 1,
      phase: "player-phase",
      eventStep: null,
      endGameReason: null,
      lastStepSummary: [],
    });
    expect(advanceEventStep(initial)).toBe(initial);
    expect(EVENT_PHASE_ORDER).toEqual([
      "css-launch", "time-track", "alien-attacks", "fire-damage", "event-card", "colony-development",
    ]);

    let round = startEventPhase(initial);
    for (const eventStep of EVENT_PHASE_ORDER) {
      expect(round).toMatchObject({ roundNumber: 1, phase: "event-phase", eventStep });
      expect(startEventPhase(round)).toBe(round);
      round = advanceEventStep(Object.freeze(round));
    }

    expect(round).toEqual({ ...initial, roundNumber: 2 });
  });

  it("immediately ends the game during the event phase and blocks further transitions", () => {
    const round = advanceEventStep(startEventPhase(createInitialRoundState()));
    const ended = triggerEndGame(Object.freeze(round), "base_destroyed");

    expect(ended).toEqual({
      ...round,
      phase: "endgame",
      eventStep: null,
      endGameReason: "base_destroyed",
    });
    expect(advanceEventStep(ended)).toBe(ended);
    expect(startEventPhase(ended)).toBe(ended);
    expect(triggerEndGame(ended, "time_expired")).toBe(ended);
  });
});
