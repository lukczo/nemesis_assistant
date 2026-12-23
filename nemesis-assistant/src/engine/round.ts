import type { EndGameReason } from "./timers";

export const EVENT_PHASE_ORDER = [
  "css-launch",
  "time-track",
  "alien-attacks",
  "fire-damage",
  "event-card",
  "colony-development",
] as const;

export type EventPhaseStep = (typeof EVENT_PHASE_ORDER)[number];

export type RoundState = {
  roundNumber: number;
  phase: "player-phase" | "event-phase" | "endgame";
  eventStep: EventPhaseStep | null;
  endGameReason: EndGameReason | null;
  lastStepSummary: string[];
};

export function createInitialRoundState(): RoundState {
  return {
    roundNumber: 1,
    phase: "player-phase",
    eventStep: null,
    endGameReason: null,
    lastStepSummary: [],
  };
}

export function startEventPhase(round: RoundState): RoundState {
  if (round.phase !== "player-phase") return round;

  return { ...round, phase: "event-phase", eventStep: EVENT_PHASE_ORDER[0], lastStepSummary: [] };
}

export function advanceEventStep(round: RoundState): RoundState {
  if (round.phase !== "event-phase" || round.eventStep === null) return round;

  const stepIndex = EVENT_PHASE_ORDER.indexOf(round.eventStep);
  const nextStep = EVENT_PHASE_ORDER[stepIndex + 1];
  if (nextStep) return { ...round, eventStep: nextStep };

  return { ...round, phase: "player-phase", eventStep: null, roundNumber: round.roundNumber + 1 };
}

export function triggerEndGame(round: RoundState, reason: EndGameReason): RoundState {
  if (round.phase === "endgame") return round;

  return { ...round, phase: "endgame", eventStep: null, endGameReason: reason };
}
