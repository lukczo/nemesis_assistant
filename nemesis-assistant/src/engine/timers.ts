import { applyPowerDrop, shouldTriggerPowerDrop, TIME_TRACK_CONFIG } from "./power";
import type { PowerState, PowerZoneId } from "./power";

export type TimersState = {
  timeSpace: number;
  selfDestruct: { status: "inactive" } | { status: "yellow" | "red"; space: number };
  alarmProcedureSpace: number | null;
  mainGateOpen: boolean;
  isolationOpen: boolean;
};

export type EndGameReason = "alarm_procedure" | "time_expired" | "base_destroyed";
export type TimeTrackEvent =
  | { type: "end_game"; endGameReason: EndGameReason }
  | { type: "self_destruct_red" }
  | { type: "power_drop"; droppedZone: PowerZoneId; droppedTokenId: number };

export type AdvanceTimeTrackResult = {
  nextTimers: TimersState;
  nextPower: PowerState;
  events: TimeTrackEvent[];
};

export function createInitialTimersState(): TimersState {
  return {
    timeSpace: 15,
    selfDestruct: { status: "inactive" },
    alarmProcedureSpace: null,
    mainGateOpen: false,
    isolationOpen: false,
  };
}

function nextSelfDestructSpace(timeSpace: number): number {
  return Math.max(0, timeSpace - 3);
}

export function startSelfDestruct(state: TimersState): TimersState {
  if (state.selfDestruct.status !== "inactive") return state;

  return {
    ...state,
    selfDestruct: { status: "yellow", space: nextSelfDestructSpace(state.timeSpace) },
  };
}

export function abortSelfDestruct(state: TimersState): TimersState {
  if (state.selfDestruct.status !== "yellow") return state;

  return { ...state, selfDestruct: { status: "inactive" } };
}

export function getAlarmProcedureSpace(timeSpace: number): number {
  return Math.floor(timeSpace / 2);
}

export function activateAlarmProcedure(state: TimersState): TimersState {
  return { ...state, alarmProcedureSpace: getAlarmProcedureSpace(state.timeSpace), isolationOpen: true };
}

export function openMainGate(state: TimersState): TimersState {
  return state.mainGateOpen ? state : { ...state, mainGateOpen: true };
}

export function advanceTimeTrack(timers: TimersState, power: PowerState): AdvanceTimeTrackResult {
  if (timers.timeSpace === 0) return { nextTimers: timers, nextPower: power, events: [] };

  const timeSpace = timers.timeSpace - 1;
  const { alarmProcedureSpace, selfDestruct } = timers;
  const redSelfDestructReached = selfDestruct.status === "red" && selfDestruct.space === timeSpace;
  let nextTimers = { ...timers, timeSpace };

  let endGameReason: EndGameReason | undefined;
  if (alarmProcedureSpace !== null && timeSpace < alarmProcedureSpace) {
    endGameReason = "alarm_procedure";
  } else if (redSelfDestructReached) {
    endGameReason = "base_destroyed";
  } else if (timeSpace === 0) {
    endGameReason = "time_expired";
  }

  if (endGameReason) {
    return { nextTimers, nextPower: power, events: [{ type: "end_game", endGameReason }] };
  }

  const events: TimeTrackEvent[] = [];
  if (selfDestruct.status === "yellow" && selfDestruct.space === timeSpace) {
    nextTimers = openMainGate({
      ...nextTimers,
      selfDestruct: { status: "red", space: nextSelfDestructSpace(timeSpace) },
    });
    events.push({ type: "self_destruct_red" });
  }

  const { threshold, isWhiteSpace } = TIME_TRACK_CONFIG[timeSpace];
  if (isWhiteSpace) nextTimers.isolationOpen = true;

  let nextPower = power;
  if (threshold && shouldTriggerPowerDrop(threshold, power.backupPowerActive)) {
    const { nextState, droppedZone, droppedTokenId } = applyPowerDrop(power);
    nextPower = nextState;
    if (droppedZone !== null) events.push({ type: "power_drop", droppedZone, droppedTokenId });
  }

  return { nextTimers, nextPower, events };
}
