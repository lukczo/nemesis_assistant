import { describe, expect, it } from "vitest";
import {
  applyPowerDrop,
  createInitialPowerState,
  restoreBackupPower,
  shouldTriggerPowerDrop,
  TIME_TRACK_CONFIG,
  toggleZonePower,
} from "../power";
import type { PowerState, PowerToken, PowerZoneId } from "../power";

function frozenPower(...activeIds: PowerToken["id"][]): PowerState {
  const token = (id: PowerToken["id"]) => Object.freeze({ id, isActive: activeIds.includes(id) });
  return Object.freeze({
    zones: Object.freeze({
      "S-01": token(3),
      "S-02": token(1),
      "S-03": token(4),
      elevator: token(2),
    }),
    backupPowerActive: false,
  });
}

describe("TIME_TRACK_CONFIG", () => {
  it("matches the thresholds and isolation spaces on the basic side of the board", () => {
    const spaces = Array.from({ length: 16 }, (_, index) => 15 - index);

    expect(Object.keys(TIME_TRACK_CONFIG)).toHaveLength(16);
    expect(spaces.filter((space) => TIME_TRACK_CONFIG[space].threshold === "red")).toEqual([
      14, 13, 9, 7, 4,
    ]);
    expect(spaces.filter((space) => TIME_TRACK_CONFIG[space].threshold === "blue")).toEqual([11, 5, 3]);
    expect(spaces.filter((space) => TIME_TRACK_CONFIG[space].isWhiteSpace)).toEqual([
      8, 7, 6, 5, 4, 3, 2, 1,
    ]);
  });
});

describe("createInitialPowerState", () => {
  it("starts with one copy of each token and only the two lowest tokens active", () => {
    const state = createInitialPowerState();

    expect(Object.keys(state.zones).sort()).toEqual(["S-01", "S-02", "S-03", "elevator"]);
    expect(Object.values(state.zones).sort((a, b) => a.id - b.id)).toEqual([
      { id: 1, isActive: true },
      { id: 2, isActive: true },
      { id: 3, isActive: false },
      { id: 4, isActive: false },
    ]);
    expect(state.backupPowerActive).toBe(false);
  });

  it("uses the supplied RNG and can produce all 24 assignments", () => {
    const assignments = new Set<string>();

    for (const first of [0, 0.25, 0.5, 0.75]) {
      for (const second of [0, 0.34, 0.67]) {
        for (const third of [0, 0.5]) {
          const draws = [first, second, third];
          const { zones } = createInitialPowerState(() => draws.shift() ?? 0);
          const ids = [zones["S-01"].id, zones["S-02"].id, zones["S-03"].id, zones.elevator.id];
          assignments.add(ids.join(","));
        }
      }
    }

    expect(assignments.size).toBe(24);
  });
});

describe("applyPowerDrop", () => {
  it("turns off active tokens in descending ID order regardless of their zones", () => {
    const initial = frozenPower(1, 2, 3, 4);
    const expectedDrops: [PowerToken["id"], PowerZoneId][] = [
      [4, "S-03"], [3, "S-01"], [2, "elevator"], [1, "S-02"],
    ];
    let state = initial;

    for (const [id, zone] of expectedDrops) {
      const { nextState, droppedZone, droppedTokenId } = applyPowerDrop(state);

      expect(droppedZone).toBe(zone);
      expect(droppedTokenId).toBe(id);
      expect(nextState).toEqual({
        ...state,
        zones: { ...state.zones, [zone]: { id, isActive: false } },
      });
      expect(state.zones[zone].isActive).toBe(true);
      state = nextState;
    }

    expect(applyPowerDrop(state)).toEqual({
      nextState: state,
      droppedZone: null,
      droppedTokenId: null,
    });
  });
});

describe("shouldTriggerPowerDrop", () => {
  it.each([
    ["red", false, true],
    ["red", true, false],
    ["blue", false, true],
    ["blue", true, true],
  ] as const)("checks the %s threshold with backup power %s", (threshold, backupActive, expected) => {
    expect(shouldTriggerPowerDrop(threshold, backupActive)).toBe(expected);
  });
});

describe("toggleZonePower", () => {
  it("toggles only the requested zone in either direction", () => {
    const state = frozenPower(1, 2);
    const nextState = toggleZonePower(state, "S-03");

    expect(nextState).toEqual({
      ...state,
      zones: { ...state.zones, "S-03": { id: 4, isActive: true } },
    });
    expect(toggleZonePower(nextState, "S-03")).toEqual(state);
  });
});

describe("restoreBackupPower", () => {
  const assignment = Object.freeze({ "S-01": 1, "S-02": 4, "S-03": 2, elevator: 3 } as const);

  it("resets token sides and then applies the new assignment with fewer than three active", () => {
    const state = frozenPower(3, 4);

    expect(restoreBackupPower(state, assignment)).toEqual({
      zones: {
        "S-01": { id: 1, isActive: true },
        "S-02": { id: 4, isActive: false },
        "S-03": { id: 2, isActive: true },
        elevator: { id: 3, isActive: false },
      },
      backupPowerActive: true,
    });
  });

  it.each([false, true])("preserves token sides with at least three active (token 2 active: %s)", (token2Active) => {
    const state = token2Active ? frozenPower(1, 2, 3, 4) : frozenPower(1, 3, 4);

    expect(restoreBackupPower(state, assignment)).toEqual({
      zones: {
        "S-01": { id: 1, isActive: true },
        "S-02": { id: 4, isActive: true },
        "S-03": { id: 2, isActive: token2Active },
        elevator: { id: 3, isActive: true },
      },
      backupPowerActive: true,
    });
  });

  it("rejects an assignment with a duplicated token", () => {
    expect(() => restoreBackupPower(frozenPower(1, 2), { ...assignment, elevator: 1 })).toThrow(RangeError);
  });
});
