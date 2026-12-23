import { describe, expect, it } from "vitest";
import { createInitialPowerState } from "../power";
import type { PowerState } from "../power";
import {
  abortSelfDestruct,
  activateAlarmProcedure,
  advanceTimeTrack,
  createInitialTimersState,
  openMainGate,
  startSelfDestruct,
} from "../timers";
import type { TimersState } from "../timers";

function frozenTimers(overrides: Partial<TimersState> = {}): TimersState {
  const timers = { ...createInitialTimersState(), ...overrides };
  Object.freeze(timers.selfDestruct);
  return Object.freeze(timers);
}

function frozenPower(backupPowerActive = false): PowerState {
  const power = createInitialPowerState(() => 0.99);
  Object.values(power.zones).forEach(Object.freeze);
  Object.freeze(power.zones);
  return Object.freeze({ ...power, backupPowerActive });
}

it("starts at 15 with both doors closed and neither procedure active", () => {
  expect(createInitialTimersState()).toEqual({
    timeSpace: 15,
    selfDestruct: { status: "inactive" },
    alarmProcedureSpace: null,
    mainGateOpen: false,
    isolationOpen: false,
  });
});

describe("self-destruct and room actions", () => {
  it.each([[15, 12], [2, 0]])("starts a yellow countdown from %i at %i", (timeSpace, space) => {
    const timers = frozenTimers({ timeSpace });

    expect(startSelfDestruct(timers)).toEqual({ ...timers, selfDestruct: { status: "yellow", space } });
  });

  it.each(["yellow", "red"] as const)("does not restart a %s countdown", (status) => {
    const timers = frozenTimers({ selfDestruct: { status, space: 3 } });

    expect(startSelfDestruct(timers)).toBe(timers);
  });

  it("aborts only yellow self-destruct", () => {
    const inactive = frozenTimers();
    const yellow = frozenTimers({ selfDestruct: { status: "yellow", space: 12 } });
    const red = frozenTimers({ selfDestruct: { status: "red", space: 9 }, mainGateOpen: true });

    expect(abortSelfDestruct(yellow)).toEqual(inactive);
    expect(abortSelfDestruct(inactive)).toBe(inactive);
    expect(abortSelfDestruct(red)).toBe(red);
  });

  it.each([[15, 7], [10, 5], [1, 0]])("places the alarm from %i at %i and opens isolation immediately", (timeSpace, space) => {
    const timers = frozenTimers({ timeSpace });

    expect(activateAlarmProcedure(timers)).toEqual({
      ...timers, alarmProcedureSpace: space, isolationOpen: true,
    });
  });

  it("opens the main gate permanently", () => {
    const timers = frozenTimers();
    const opened = openMainGate(timers);

    expect(opened).toEqual({ ...timers, mainGateOpen: true });
    expect(openMainGate(opened)).toBe(opened);
  });
});

describe("advanceTimeTrack", () => {
  it("advances one space and opens isolation on the first white space", () => {
    const timers = frozenTimers({ timeSpace: 9 });
    const power = frozenPower();

    expect(advanceTimeTrack(timers, power)).toEqual({
      nextTimers: { ...timers, timeSpace: 8, isolationOpen: true },
      nextPower: power,
      events: [],
    });
  });

  it("keeps isolation open after an alarm on a nonwhite space", () => {
    const timers = activateAlarmProcedure(frozenTimers({ timeSpace: 12 }));

    expect(advanceTimeTrack(timers, frozenPower(true)).nextTimers.isolationOpen).toBe(true);
  });

  it.each([
    [15, false, true],
    [15, true, false],
    [12, false, true],
    [12, true, true],
    [13, false, false],
  ])("advances from %i with backup power %s (drop: %s)", (timeSpace, backupPowerActive, dropsPower) => {
    const timers = frozenTimers({ timeSpace });
    const power = frozenPower(backupPowerActive);
    const result = advanceTimeTrack(timers, power);

    expect(result.nextTimers).toEqual({ ...timers, timeSpace: timeSpace - 1 });
    if (dropsPower) {
      expect(result.nextPower).toEqual({
        ...power,
        zones: { ...power.zones, "S-02": { id: 2, isActive: false } },
      });
      expect(result.events).toEqual([{ type: "power_drop", droppedZone: "S-02", droppedTokenId: 2 }]);
    } else {
      expect(result.nextPower).toBe(power);
      expect(result.events).toEqual([]);
    }
  });

  it("emits no drop when all zones are dark", () => {
    const { nextPower } = advanceTimeTrack(frozenTimers(), frozenPower());
    const { nextPower: darkPower } = advanceTimeTrack(frozenTimers({ timeSpace: 14 }), nextPower);

    expect(advanceTimeTrack(frozenTimers({ timeSpace: 12 }), darkPower)).toEqual({
      nextTimers: frozenTimers({ timeSpace: 11 }),
      nextPower: darkPower,
      events: [],
    });
  });

  it("flips yellow to red, moves the token three spaces, and opens the gate before dropping power", () => {
    const timers = frozenTimers({ timeSpace: 12, selfDestruct: { status: "yellow", space: 11 } });
    const power = frozenPower(true);
    const result = advanceTimeTrack(timers, power);

    expect(result.nextTimers).toEqual({
      ...timers, timeSpace: 11, mainGateOpen: true, selfDestruct: { status: "red", space: 8 },
    });
    expect(result.events).toEqual([
      { type: "self_destruct_red" },
      { type: "power_drop", droppedZone: "S-02", droppedTokenId: 2 },
    ]);
  });

  it("places the red token at zero if fewer than three spaces remain", () => {
    const timers = frozenTimers({ timeSpace: 3, selfDestruct: { status: "yellow", space: 2 } });

    expect(advanceTimeTrack(timers, frozenPower()).nextTimers.selfDestruct).toEqual({
      status: "red", space: 0,
    });
  });

  it("ends only when leaving the alarm space and gives it priority over self-destruct and power", () => {
    const timers = frozenTimers({
      timeSpace: 9,
      alarmProcedureSpace: 8,
      selfDestruct: { status: "red", space: 7 },
      mainGateOpen: true,
      isolationOpen: true,
    });
    const power = frozenPower();
    const arrival = advanceTimeTrack(timers, power);

    expect(arrival.nextTimers.timeSpace).toBe(8);
    expect(arrival.events).toEqual([]);
    expect(advanceTimeTrack(arrival.nextTimers, arrival.nextPower)).toEqual({
      nextTimers: { ...timers, timeSpace: 7 },
      nextPower: power,
      events: [{ type: "end_game", endGameReason: "alarm_procedure" }],
    });
  });

  it("ends on red self-destruct before applying a power threshold", () => {
    const timers = frozenTimers({
      timeSpace: 12, selfDestruct: { status: "red", space: 11 }, mainGateOpen: true,
    });
    const power = frozenPower(true);

    expect(advanceTimeTrack(timers, power)).toEqual({
      nextTimers: { ...timers, timeSpace: 11 },
      nextPower: power,
      events: [{ type: "end_game", endGameReason: "base_destroyed" }],
    });
  });

  const lastSpaceCases = [
    { selfDestruct: { status: "inactive" }, reason: "time_expired" },
    { selfDestruct: { status: "yellow", space: 0 }, reason: "time_expired" },
    { selfDestruct: { status: "red", space: 0 }, reason: "base_destroyed" },
  ] as const;

  it.each(lastSpaceCases)("ends at zero with $selfDestruct.status self-destruct", ({ selfDestruct, reason }) => {
    const timers = frozenTimers({ timeSpace: 1, selfDestruct });
    const power = frozenPower();

    expect(advanceTimeTrack(timers, power)).toEqual({
      nextTimers: { ...timers, timeSpace: 0 },
      nextPower: power,
      events: [{ type: "end_game", endGameReason: reason }],
    });
  });

  it("gives the alarm priority when leaving its space also enters the last space", () => {
    const timers = frozenTimers({
      timeSpace: 1, alarmProcedureSpace: 1, selfDestruct: { status: "red", space: 0 },
    });

    expect(advanceTimeTrack(timers, frozenPower()).events).toEqual([
      { type: "end_game", endGameReason: "alarm_procedure" },
    ]);
  });

  it("does not advance or repeat an end-game event at zero", () => {
    const timers = frozenTimers({ timeSpace: 0, alarmProcedureSpace: 0 });
    const power = frozenPower();

    expect(advanceTimeTrack(timers, power)).toEqual({ nextTimers: timers, nextPower: power, events: [] });
  });
});
