export const POWER_ZONE_IDS = ["S-01", "S-02", "S-03", "elevator"] as const;
export const POWER_TOKEN_IDS = [1, 2, 3, 4] as const;

export type PowerZoneId = typeof POWER_ZONE_IDS[number];
export type PowerToken = { id: typeof POWER_TOKEN_IDS[number]; isActive: boolean };
export type PowerState = {
  zones: Record<PowerZoneId, PowerToken>;
  backupPowerActive: boolean;
};
export type PowerThresholdType = "red" | "blue";

type TimeTrackSpace = Readonly<{
  threshold: PowerThresholdType | null;
  isWhiteSpace: boolean;
}>;

// Basic board, rulebook p. 7. Each row gives the threshold on entry from the
// preceding space (e.g. 15 -> 14) and whether the destination unlocks isolation.
export const TIME_TRACK_CONFIG: Readonly<Record<number, TimeTrackSpace>> = {
  15: { threshold: null, isWhiteSpace: false },
  14: { threshold: "red", isWhiteSpace: false },
  13: { threshold: "red", isWhiteSpace: false },
  12: { threshold: null, isWhiteSpace: false },
  11: { threshold: "blue", isWhiteSpace: false },
  10: { threshold: null, isWhiteSpace: false },
  9: { threshold: "red", isWhiteSpace: false },
  8: { threshold: null, isWhiteSpace: true },
  7: { threshold: "red", isWhiteSpace: true },
  6: { threshold: null, isWhiteSpace: true },
  5: { threshold: "blue", isWhiteSpace: true },
  4: { threshold: "red", isWhiteSpace: true },
  3: { threshold: "blue", isWhiteSpace: true },
  2: { threshold: null, isWhiteSpace: true },
  1: { threshold: null, isWhiteSpace: true },
  0: { threshold: null, isWhiteSpace: false },
};

export type PowerAssignment = Record<PowerZoneId, PowerToken["id"]>;
type PowerDropResult =
  | { nextState: PowerState; droppedZone: null; droppedTokenId: null }
  | { nextState: PowerState; droppedZone: PowerZoneId; droppedTokenId: number };

function assignTokens(
  assignment: PowerAssignment,
  activeIds: readonly PowerToken["id"][],
): PowerState["zones"] {
  const tokenFor = (zoneId: PowerZoneId): PowerToken => {
    const id = assignment[zoneId];
    return { id, isActive: activeIds.includes(id) };
  };

  return {
    "S-01": tokenFor("S-01"),
    "S-02": tokenFor("S-02"),
    "S-03": tokenFor("S-03"),
    elevator: tokenFor("elevator"),
  };
}

const INITIAL_ACTIVE_IDS = [1, 2] as const;

export function createInitialPowerState(rng: () => number = Math.random): PowerState {
  const ids = [...POWER_TOKEN_IDS];
  for (let index = ids.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [ids[index], ids[swapIndex]] = [ids[swapIndex], ids[index]];
  }

  return {
    zones: assignTokens(
      { "S-01": ids[0], "S-02": ids[1], "S-03": ids[2], elevator: ids[3] },
      INITIAL_ACTIVE_IDS,
    ),
    backupPowerActive: false,
  };
}

export function applyPowerDrop(state: PowerState): PowerDropResult {
  let droppedZone: PowerZoneId | null = null;
  for (const zoneId of POWER_ZONE_IDS) {
    const token = state.zones[zoneId];
    if (token.isActive && (droppedZone === null || token.id > state.zones[droppedZone].id)) {
      droppedZone = zoneId;
    }
  }

  if (droppedZone === null) {
    return { nextState: state, droppedZone: null, droppedTokenId: null };
  }

  return {
    nextState: toggleZonePower(state, droppedZone),
    droppedZone,
    droppedTokenId: state.zones[droppedZone].id,
  };
}

export function shouldTriggerPowerDrop(
  threshold: PowerThresholdType,
  backupPowerActive: boolean,
): boolean {
  return threshold === "blue" || !backupPowerActive;
}

export function toggleZonePower(state: PowerState, zoneId: PowerZoneId): PowerState {
  const token = state.zones[zoneId];
  return {
    ...state,
    zones: { ...state.zones, [zoneId]: { ...token, isActive: !token.isActive } },
  };
}

export function getBackupPowerPlan(state: PowerState) {
  const activeIds = Object.values(state.zones).filter((token) => token.isActive).map((token) => token.id);
  const resetsTokens = activeIds.length < 3;
  return { resetsTokens, activeIds: resetsTokens ? INITIAL_ACTIVE_IDS : activeIds };
}

export function restoreBackupPower(state: PowerState, newAssignment: PowerAssignment): PowerState {
  const assignedIds = new Set(POWER_ZONE_IDS.map((zoneId) => newAssignment[zoneId]));
  if (assignedIds.size !== POWER_ZONE_IDS.length) {
    throw new RangeError("Assign each power token to exactly one zone");
  }

  return {
    zones: assignTokens(newAssignment, getBackupPowerPlan(state).activeIds),
    backupPowerActive: true,
  };
}
