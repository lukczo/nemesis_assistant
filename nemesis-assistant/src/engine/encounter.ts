import { drawForEncounter, replenishAfterLastBlank } from "./bag";
import type { AlienToken, ColonyState } from "./bag";
import { DEFAULT_GAME_MODE } from "./game-mode";
import type { GameModeConfig } from "./game-mode";

export type EncounterOptions = { isDark: boolean; handSize: number };

export type EncounterResolution =
  | { type: "empty"; nextState: ColonyState }
  | { type: "blank"; nextState: ColonyState; addedAdultOnLastBlank: boolean }
  | ({
    type: "stalker";
    nextState: ColonyState;
    token: AlienToken;
    threshold: number;
    surpriseAttack: boolean;
  } & EncounterOptions);

export function resolveEncounter(
  colony: ColonyState,
  { isDark, handSize }: EncounterOptions,
  rng: () => number = Math.random,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): EncounterResolution {
  const { drawnToken, nextState, isLastBlank } = drawForEncounter(colony, rng);
  if (!drawnToken) return { type: "empty", nextState };

  if (drawnToken === "blank") {
    const replenished = isLastBlank ? replenishAfterLastBlank(nextState, rng, alienRace) : nextState;
    return { type: "blank", nextState: replenished, addedAdultOnLastBlank: replenished !== nextState };
  }

  const threshold = "surprise" in drawnToken
    ? drawnToken.surprise
    : isDark ? drawnToken.surpriseDark : drawnToken.surpriseLight;
  return {
    type: "stalker",
    nextState,
    token: drawnToken,
    isDark,
    handSize,
    threshold,
    surpriseAttack: handSize < threshold,
  };
}

type AttackCandidate = { playerId: number; handSize: number; turnOrder: number };

export function selectAlienAttackTarget(candidates: readonly AttackCandidate[]): AttackCandidate | undefined {
  let target: AttackCandidate | undefined;
  for (const candidate of candidates) {
    if (!target || candidate.handSize < target.handSize ||
      (candidate.handSize === target.handSize && candidate.turnOrder < target.turnOrder)) {
      target = candidate;
    }
  }
  return target;
}
