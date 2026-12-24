import { DEFAULT_GAME_MODE } from "./game-mode";
import type { GameModeConfig } from "./game-mode";
import type { Player, PlayersSelection } from "./players";

export type ResearchObjectType = "egg" | "corpse" | "carcass";

export type WeaknessSlot = {
  slotIndex: 0 | 1 | 2;
  objectType: ResearchObjectType;
  requiredKnowledge: 3 | 5 | 8;
  discovered: boolean;
  labelKey: string;
};

export type LabState = {
  eggsInNest: number;
  nestDiscovered: boolean;
  weaknesses: [WeaknessSlot, WeaknessSlot, WeaknessSlot];
};

export function createInitialLabState(alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace): LabState {
  return {
    eggsInNest: 5,
    nestDiscovered: false,
    weaknesses: [
      { slotIndex: 0, objectType: "egg", requiredKnowledge: 3, discovered: alienRace === "nightstalkers", labelKey: "lab.weaknessLabels.egg" },
      { slotIndex: 1, objectType: "corpse", requiredKnowledge: 5, discovered: false, labelKey: "lab.weaknessLabels.corpse" },
      { slotIndex: 2, objectType: "carcass", requiredKnowledge: 8, discovered: false, labelKey: "lab.weaknessLabels.carcass" },
    ],
  };
}

function adjustCounter(value: number, delta: number): number {
  const next = value + delta;
  return Number.isSafeInteger(delta) && Number.isSafeInteger(next) ? Math.max(0, next) : value;
}

function updatePlayer(
  players: PlayersSelection,
  playerId: number,
  update: (player: Player) => Player,
): PlayersSelection {
  const index = players.findIndex((player) => player?.id === playerId);
  const player = players[index];
  if (!player) return players;
  const nextPlayer = update(player);
  if (nextPlayer === player) return players;

  const nextPlayers: [...PlayersSelection] = [...players];
  nextPlayers[index] = nextPlayer;
  return nextPlayers;
}

export function adjustPlayerKnowledge(players: PlayersSelection, playerId: number, delta: number): PlayersSelection {
  return updatePlayer(players, playerId, (player) => {
    const knowledge = adjustCounter(player.knowledge, delta);
    return knowledge === player.knowledge ? player : { ...player, knowledge };
  });
}

export function activateArchivesKnowledge(players: PlayersSelection, playerId: number): PlayersSelection {
  return updatePlayer(players, playerId, (player) => player.knowledgeTokenActive === false
    ? { ...player, knowledge: adjustCounter(player.knowledge, 2), knowledgeTokenActive: true }
    : player);
}

export function researchObject(
  lab: LabState,
  players: PlayersSelection,
  playerId: number,
  objectType: ResearchObjectType,
): { nextLab: LabState; nextPlayers: PlayersSelection; newlyDiscoveredWeakness: boolean; discardObject: boolean } {
  const slot = lab.weaknesses.find((weakness) => weakness.objectType === objectType);
  const nextPlayers = slot ? adjustPlayerKnowledge(players, playerId, 3) : players;
  if (!slot || nextPlayers === players) {
    return { nextLab: lab, nextPlayers: players, newlyDiscoveredWeakness: false, discardObject: false };
  }
  if (slot.discovered) {
    return { nextLab: lab, nextPlayers, newlyDiscoveredWeakness: false, discardObject: true };
  }

  const weaknesses: LabState["weaknesses"] = [...lab.weaknesses];
  weaknesses[slot.slotIndex] = { ...slot, discovered: true };
  return { nextLab: { ...lab, weaknesses }, nextPlayers, newlyDiscoveredWeakness: true, discardObject: true };
}

export function adjustEggsInNest(lab: LabState, delta: number): LabState {
  const eggsInNest = adjustCounter(lab.eggsInNest, delta);
  return eggsInNest === lab.eggsInNest ? lab : { ...lab, eggsInNest };
}

export function getUnlockedWeaknessesForPlayer(
  lab: LabState,
  player: Player,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): WeaknessSlot[] {
  return lab.weaknesses.filter(({ discovered, requiredKnowledge }) =>
    discovered && (alienRace === "intruders" || player.knowledge >= requiredKnowledge));
}

export type QueenNestOutcome = "egg-added" | "check-occupancy" | "encounter";

export function resolveQueenNest(lab: LabState, hasCharacters?: boolean): { outcome: QueenNestOutcome; nextLab: LabState } {
  if (!lab.nestDiscovered || hasCharacters === false) {
    return { outcome: "egg-added", nextLab: adjustEggsInNest(lab, 1) };
  }
  return { outcome: hasCharacters ? "encounter" : "check-occupancy", nextLab: lab };
}
