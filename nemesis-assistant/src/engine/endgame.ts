import { CHARACTER_CONFIG } from "./players";
import type { Player } from "./players";
import type { EndGameReason, TimersState } from "./timers";

type EndGameTrigger = { triggered: false } | { triggered: true; reason: EndGameReason };

export function checkPrematureEndGame(
  players: readonly (Player | undefined)[],
  timers: TimersState,
): EndGameTrigger {
  if (!players.some(Boolean) || players.some((player) => player?.status === "active")) {
    return { triggered: false };
  }

  return {
    triggered: true,
    reason: timers.selfDestruct.status === "inactive" ? "time_expired" : "base_destroyed",
  };
}

export function evaluateLocationSurvival(
  players: readonly (Player | undefined)[],
  endGameReason: EndGameReason,
): Player[] {
  return players.filter((player): player is Player =>
    player?.status === "css" || player?.status === "bunker" ||
    (player?.status === "isolation" && endGameReason !== "base_destroyed"));
}

export type FinalScanInput = {
  hasLarvaOnBoard: boolean;
  hasInfectedContaminationCard: boolean;
  drewAnyContaminationInTop4: boolean;
};

export type FinalScanResult = "survived" | "died_step_b";
export type FinalScanQuestion = keyof FinalScanInput;
export type FinalScanAnswers = Partial<FinalScanInput>;

export function resolveFinalScan(input: FinalScanInput): FinalScanResult {
  if (!input.hasLarvaOnBoard && !input.hasInfectedContaminationCard) return "survived";
  return input.drewAnyContaminationInTop4 ? "died_step_b" : "survived";
}

export function getFinalScanQuestion(answers: FinalScanAnswers): FinalScanQuestion | null {
  if (answers.hasLarvaOnBoard === undefined) return "hasLarvaOnBoard";
  if (!answers.hasLarvaOnBoard && answers.hasInfectedContaminationCard === undefined) {
    return "hasInfectedContaminationCard";
  }
  if ((answers.hasLarvaOnBoard || answers.hasInfectedContaminationCard) &&
      answers.drewAnyContaminationInTop4 === undefined) {
    return "drewAnyContaminationInTop4";
  }
  return null;
}

type PlayerSurvivalResult = {
  survivedLocation: boolean;
  survivedContingency?: boolean;
  finalScanResult?: FinalScanResult;
  objectiveCompleted?: boolean;
};

export type SurvivalResults = Readonly<Partial<Record<number, PlayerSurvivalResult>>>;

export function computeFinalWinners(players: readonly (Player | undefined)[], survivalResults: SurvivalResults) {
  const survivingPlayers: Player[] = [];
  const summaries = players.filter((player): player is Player => Boolean(player)).map((player) => {
    const result = survivalResults[player.id];
    const survivedLocation = result?.survivedLocation === true;
    const survivedContingency = survivedLocation && result?.survivedContingency === true;
    const finalScanResult = survivedContingency ? result.finalScanResult ?? null : null;
    const survived = finalScanResult === "survived";
    if (survived) survivingPlayers.push(player);

    const objectiveCompleted = survived && result?.objectiveCompleted === true;
    return {
      playerId: player.id,
      survivedLocation,
      survivedContingency,
      finalScanResult,
      objectiveCompleted,
      isWinner: objectiveCompleted,
    };
  });

  return {
    players: summaries,
    soleSurvivorId: survivingPlayers.length === 1 ? survivingPlayers[0].id : null,
    anyNemesisSurvivorAlive: survivingPlayers.some(({ character }) =>
      character !== undefined && CHARACTER_CONFIG[character].group === "survivor"),
  };
}
