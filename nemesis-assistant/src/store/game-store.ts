import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { GameStage, NightStalker } from "../shared-types";
import {
  addSurpriseValues,
  addTokenToBag,
  createInitialBag,
  developColony,
  drawForEncounter,
  getTokenKind,
  removeUnleashed,
  replenishAfterLastBlank,
  returnUnleashedToBag,
} from "../engine/bag";
import type { BagToken, BagTokenKind, ColonyState, ColonyDevelopmentResult, EncounterResult } from "../engine/bag";
import {
  createInitialContingencyState,
  returnPlayerPlansToNeutral,
  revealActivePlan,
  takePlanFromNeutralPool,
} from "../engine/contingency";
import type { ContingencyPlanId, ContingencyState } from "../engine/contingency";
import {
  createInitialCssState,
  CSS_POD_IDS,
  enterCssPod,
  getPendingCssToken,
  moveCssToken,
  resolveCssLaunch,
} from "../engine/css";
import type { CssPodId, CssState, CssToken } from "../engine/css";
import {
  checkPrematureEndGame,
  computeFinalWinners,
  evaluateLocationSurvival,
  getFinalScanQuestion,
  resolveFinalScan,
} from "../engine/endgame";
import type { FinalScanAnswers, FinalScanQuestion, SurvivalResults } from "../engine/endgame";
import { resolveEncounter } from "../engine/encounter";
import type { EncounterOptions, EncounterResolution } from "../engine/encounter";
import { DEFAULT_GAME_MODE } from "../engine/game-mode";
import type { GameModeConfig } from "../engine/game-mode";
import {
  activateArchivesKnowledge,
  adjustEggsInNest,
  adjustPlayerKnowledge,
  createInitialLabState,
  researchObject,
  resolveQueenNest,
} from "../engine/lab";
import type { LabState, QueenNestOutcome, ResearchObjectType } from "../engine/lab";
import { removePlayer, revivePlayersWithAutoDoc, upsertPlayer } from "../engine/players";
import type { AutoDocConfirmation, Player, PlayerSetupData, PlayerStatus, PlayersSelection } from "../engine/players";
import { createInitialPowerState, restoreBackupPower, toggleZonePower } from "../engine/power";
import type { PowerState, PowerZoneId } from "../engine/power";
import { advanceEventStep, createInitialRoundState, startEventPhase, triggerEndGame } from "../engine/round";
import type { EventPhaseStep, RoundState } from "../engine/round";
import {
  abortSelfDestruct,
  activateAlarmProcedure,
  advanceTimeTrack,
  createInitialTimersState,
  openMainGate,
  startSelfDestruct,
} from "../engine/timers";
import type { EndGameReason, TimersState, TimeTrackEvent } from "../engine/timers";
import { playAlarm, playClick, playCssLaunch, playEncounter, playPowerDrop, setSoundEnabled } from "../utils/sound";

type AutomatedEventStep = Extract<EventPhaseStep, "css-launch" | "time-track" | "colony-development">;
type EventStepResult =
  | {
    step: "css-launch";
    triggeredToken: CssToken;
    evacuatedIds: number[];
    returnedWithHeavyWounds: { playerId: number; podId: CssPodId }[];
  }
  | { step: "time-track"; events: TimeTrackEvent[]; isolationOpened: boolean }
  | { step: "colony-development"; drawnToken: BagTokenKind | null; queenOutcome?: QueenNestOutcome };

type GameRound = RoundState & { eventStepResult?: EventStepResult };

type PlayerAnswers<T> = Partial<Record<number, T>>;
type EndGameWizardState = {
  step: 1 | 2 | 3;
  contingencyResults: PlayerAnswers<boolean>;
  scanAnswers: PlayerAnswers<FinalScanAnswers>;
  objectiveResults: PlayerAnswers<boolean>;
  completed: boolean;
};

const createInitialEndGameWizard = (): EndGameWizardState => ({
  step: 1,
  contingencyResults: {},
  scanAnswers: {},
  objectiveResults: {},
  completed: false,
});

type GamePreferences = {
  language: "polish" | "english";
  soundEnabled: boolean;
  keepScreenAwake: boolean;
};

export type GlobalState = GamePreferences & {
  gameStage: GameStage;
  gameMode: GameModeConfig;
  players: PlayersSelection;
  bag: BagToken[];
  unleashedStalkers: NightStalker[];
  power: PowerState;
  timers: TimersState;
  css: CssState;
  contingency: ContingencyState;
  lab: LabState;
  round: GameRound;
  endgame: EndGameWizardState;
};

const createInitialGameProgress = (playerIds: number[], gameMode: GameModeConfig) => ({
  bag: createInitialBag(playerIds.length, gameMode.alienRace),
  unleashedStalkers: [],
  power: createInitialPowerState(),
  timers: createInitialTimersState(),
  css: createInitialCssState(),
  contingency: createInitialContingencyState(playerIds, undefined, gameMode.cooperative),
  lab: createInitialLabState(gameMode.alienRace),
  round: createInitialRoundState(),
  endgame: createInitialEndGameWizard(),
});

const defaultPreferences: GamePreferences = {
  language: "polish",
  soundEnabled: true,
  keepScreenAwake: true,
};

const initialState = (): GameSnapshot => ({
  gameStage: "start",
  gameMode: DEFAULT_GAME_MODE,
  players: [undefined, undefined, undefined, undefined, undefined],
  ...createInitialGameProgress([], DEFAULT_GAME_MODE),
});

export type GameSnapshot = Omit<GlobalState, keyof GamePreferences>;
type PersistedGame = GlobalState & {
  history: GameSnapshot[];
};
type ProgressFields = Pick<GameSnapshot, "power" | "timers" | "css" | "lab" | "round">;
type LegacyPlayer = Omit<Player, "knowledgeTokenActive" | "status"> &
  Partial<Pick<Player, "knowledgeTokenActive" | "status">>;
type LegacySnapshot = Pick<GameSnapshot, "gameStage"> & Partial<ProgressFields> & {
  players: readonly (LegacyPlayer | null | undefined)[];
  bag: (BagToken | BagTokenKind | null)[];
  unleashedStalkers: (NightStalker | null)[];
};
type LegacyGame = LegacySnapshot & Pick<PersistedGame, "language"> & {
  history: LegacySnapshot[];
};
type GameBeforeModes = Omit<PersistedGame, "gameMode" | "history"> & {
  history: Omit<GameSnapshot, "gameMode">[];
};
type GameBeforeEndGameWizard = Omit<GameBeforeModes, "endgame" | "history" | "soundEnabled" | "keepScreenAwake"> & {
  history: Omit<GameSnapshot, "endgame" | "gameMode">[];
};
type GameChanges = Partial<Omit<GameSnapshot, "contingency" | "endgame" | "gameMode">>;
type GameStore = PersistedGame & {
  updateGame: (changes: GameChanges) => void;
  setGameMode: (gameMode: GameModeConfig) => void;
  upsertPlayer: (slotIndex: number, data: PlayerSetupData) => void;
  removePlayer: (slotIndex: number) => void;
  setPlayerStatus: (playerId: number, status: PlayerStatus) => void;
  takePlanFromNeutralPool: (playerId: number, rng?: () => number) => ContingencyPlanId | undefined;
  revealActivePlan: () => void;
  endGameManually: (reason: EndGameReason) => void;
  setContingencyResult: (playerId: number, survived: boolean) => void;
  answerFinalScan: (playerId: number, question: FinalScanQuestion, answer: boolean) => void;
  setObjectiveCompleted: (playerId: number, completed: boolean) => void;
  advanceEndGameWizard: () => void;
  adjustEggsInNest: (delta: number) => void;
  setNestDiscovered: (discovered: boolean) => void;
  researchObject: (playerId: number, objectType: ResearchObjectType) => ReturnType<typeof researchObject>;
  adjustPlayerKnowledge: (playerId: number, delta: number) => void;
  activateArchivesKnowledge: (playerId: number) => void;
  drawForEncounter: (rng?: () => number) => Omit<EncounterResult, "drawnToken"> & { drawnToken: BagTokenKind | undefined };
  triggerEncounter: (options: EncounterOptions, rng?: () => number) => EncounterResolution;
  replenishAfterLastBlank: () => boolean;
  developColony: (rng?: () => number) => ColonyDevelopmentResult;
  addTokenToBag: (token: BagTokenKind) => void;
  returnUnleashedToBag: (stalker: NightStalker) => void;
  removeUnleashed: (stalker: NightStalker) => void;
  startEventPhase: () => void;
  nextEventStep: (rng?: () => number, autoDoc?: AutoDocConfirmation) => ColonyDevelopmentResult | undefined;
  resolveEventStep: (step: AutomatedEventStep, rng?: () => number) => void;
  resolveQueenNest: (hasCharacters: boolean) => void;
  continueEventStep: (step: EventPhaseStep, autoDoc?: AutoDocConfirmation) => void;
  enterCssPod: (podId: CssPodId, playerId: number) => void;
  moveCssToken: (tokenId: string, delta: -1 | 1) => boolean;
  toggleZonePower: (zoneId: PowerZoneId) => void;
  restoreBackupPower: (assignment: Parameters<typeof restoreBackupPower>[1]) => void;
  startSelfDestruct: () => void;
  abortSelfDestruct: () => void;
  activateAlarmProcedure: () => void;
  openMainGate: () => void;
  setLanguage: (language: GlobalState["language"]) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setKeepScreenAwake: (enabled: boolean) => void;
  undo: () => void;
  canUndo: () => boolean;
  resetGame: () => void;
};

function snapshot(state: GameSnapshot): GameSnapshot {
  const players: [...PlayersSelection] = [...state.players];
  players.forEach((player, index) => {
    if (player) players[index] = { ...player };
  });
  return {
    gameStage: state.gameStage,
    gameMode: state.gameMode,
    players,
    bag: [...state.bag],
    unleashedStalkers: [...state.unleashedStalkers],
    power: state.power,
    timers: state.timers,
    css: state.css,
    contingency: state.contingency,
    lab: state.lab,
    round: state.round,
    endgame: state.endgame,
  };
}

function migrateSnapshot(state: LegacySnapshot, defaults: Pick<GameSnapshot, "power" | "css" | "contingency">): GameSnapshot {
  const [first, second, third, fourth, fifth] = state.players;
  const migratePlayer = (player: LegacyPlayer | null | undefined): Player | undefined => player ? {
    ...player,
    knowledgeTokenActive: player.knowledgeTokenActive ?? false,
    status: player.status ?? (state.css?.evacuatedPlayerIds.includes(player.id) ? "css" : "active"),
  } : undefined;
  const players: PlayersSelection = [
    migratePlayer(first), migratePlayer(second), migratePlayer(third), migratePlayer(fourth), migratePlayer(fifth),
  ];
  return snapshot({
    ...state,
    gameMode: DEFAULT_GAME_MODE,
    players,
    bag: addSurpriseValues(state.bag),
    unleashedStalkers: state.unleashedStalkers.filter((token): token is NightStalker => token !== null),
    power: state.power ?? defaults.power,
    timers: state.timers ?? createInitialTimersState(),
    css: state.css ?? defaults.css,
    contingency: defaults.contingency,
    lab: state.lab ?? createInitialLabState(),
    round: state.round ?? createInitialRoundState(),
    endgame: createInitialEndGameWizard(),
  });
}

function recordGameChange(
  state: GameStore,
  changes: GameChanges & Partial<Pick<GameSnapshot, "endgame" | "gameMode">>,
  contingency = state.contingency,
): Partial<GameStore> {
  const history = [...state.history, snapshot(state)].slice(-30);
  if (state.gameStage === "add-players" && changes.gameStage === "players-stage") {
    const playerIds = (changes.players ?? state.players).flatMap((player) => player ? [player.id] : []);
    return { ...changes, history, ...createInitialGameProgress(playerIds, state.gameMode) };
  }

  changes.players?.forEach((player) => {
    if (player?.status === "dead") contingency = returnPlayerPlansToNeutral(contingency, player.id);
  });

  const round = changes.round ?? state.round;
  if (state.gameStage === "players-stage" && round.phase !== "endgame" &&
      changes.players && state.players.some((player) => player?.status === "active")) {
    const timers = changes.timers ?? state.timers;
    const trigger = checkPrematureEndGame(changes.players, timers);
    if (trigger.triggered) {
      return {
        ...changes,
        history,
        contingency,
        round: finishRound(round, trigger.reason),
        timers: { ...timers, timeSpace: timers.selfDestruct.status === "inactive" ? 0 : timers.selfDestruct.space },
        endgame: createInitialEndGameWizard(),
      };
    }
  }
  if (state.round.phase !== "endgame" && round.phase === "endgame") {
    return { ...changes, history, contingency, endgame: createInitialEndGameWizard() };
  }
  return { ...changes, history, contingency };
}

function finishRound(round: GameRound, reason: EndGameReason): GameRound {
  return { ...triggerEndGame(round, reason), eventStepResult: undefined };
}

export function getEndGameSummary(
  { players, round, endgame, contingency }: Pick<GameSnapshot, "players" | "round" | "endgame" | "contingency">,
) {
  const locationSurvivors = round.endGameReason ? evaluateLocationSurvival(players, round.endGameReason) : [];
  const survivalResults: SurvivalResults = Object.fromEntries(locationSurvivors.map(({ id }) => {
    const answers = endgame.scanAnswers[id] ?? {};
    const finalScanResult = getFinalScanQuestion(answers) === null ? resolveFinalScan({
      hasLarvaOnBoard: answers.hasLarvaOnBoard ?? false,
      hasInfectedContaminationCard: answers.hasInfectedContaminationCard ?? false,
      drewAnyContaminationInTop4: answers.drewAnyContaminationInTop4 ?? false,
    }) : undefined;
    return [id, {
      survivedLocation: true,
      survivedContingency: endgame.contingencyResults[id],
      finalScanResult,
      objectiveCompleted: endgame.objectiveResults[id],
    }];
  }));
  const summary = computeFinalWinners(players, survivalResults);
  const canAdvance = round.phase === "endgame" && !endgame.completed && {
    1: contingency.activePlanRevealed && locationSurvivors.every(({ id }) => endgame.contingencyResults[id] !== undefined),
    2: summary.players.every((player) => !player.survivedContingency || player.finalScanResult !== null),
    3: true,
  }[endgame.step];
  return { ...summary, canAdvance };
}

function getColony(state: GameSnapshot): ColonyState {
  return { bag: state.bag, unleashed: state.unleashedStalkers };
}

function updateColony(state: GameStore, { bag, unleashed }: ColonyState): void {
  if (bag !== state.bag || unleashed !== state.unleashedStalkers) {
    state.updateGame({ bag, unleashedStalkers: unleashed });
  }
}

function updateTimers(state: GameStore, timers: TimersState): void {
  if (timers !== state.timers) state.updateGame({ timers });
}

function requiresResolution(state: GameStore, step: EventPhaseStep | null): step is AutomatedEventStep {
  if (step === "css-launch") return Boolean(getPendingCssToken(state.css, state.timers.timeSpace));
  return step === "time-track" || step === "colony-development";
}

function getAutoDocChanges(state: GameStore, nextRound: RoundState, confirmation?: AutoDocConfirmation): GameChanges {
  if (!confirmation || nextRound.roundNumber === state.round.roundNumber) return {};

  const players = revivePlayersWithAutoDoc(state.players, state.gameMode.cooperative, confirmation);
  return players === state.players ? {} : { players };
}

function applyEventStep(
  state: GameStore,
  step: AutomatedEventStep,
  nextRound: RoundState,
  rng?: () => number,
  autoDoc?: AutoDocConfirmation,
): ColonyDevelopmentResult | undefined {
  const awaitsConfirmation = nextRound === state.round;
  if (step === "css-launch") {
    const { nextState, triggeredToken, evacuatedIds, returnedWithHeavyWoundIds } =
      resolveCssLaunch(state.css, state.timers.timeSpace);
    if (!triggeredToken) return;

    const returnedWithHeavyWounds = CSS_POD_IDS.flatMap((podId) => {
      const playerId = state.css.pods[podId];
      return playerId !== null && returnedWithHeavyWoundIds.includes(playerId) ? [{ playerId, podId }] : [];
    });
    const players: [...PlayersSelection] = [...state.players];
    players.forEach((player, index) => {
      if (player?.status === "active" && evacuatedIds.includes(player.id)) {
        players[index] = { ...player, status: "css" };
      }
    });
    state.updateGame({
      players,
      css: nextState,
      round: {
        ...nextRound,
        lastStepSummary: [triggeredToken.effect],
        ...(awaitsConfirmation && {
          eventStepResult: { step, triggeredToken, evacuatedIds, returnedWithHeavyWounds },
        }),
      },
    });
    if (triggeredToken.effect === "no_launch") playClick();
    else playCssLaunch();
    return;
  }

  if (step === "time-track") {
    const { nextTimers, nextPower, events } = advanceTimeTrack(state.timers, state.power);
    const endGame = events.find((event) => event.type === "end_game");
    const round = endGame?.type === "end_game" ? finishRound(state.round, endGame.endGameReason) : nextRound;
    state.updateGame({
      round: {
        ...round,
        lastStepSummary: events.map(({ type }) => type),
        ...(awaitsConfirmation && !endGame && {
          eventStepResult: {
            step,
            events,
            isolationOpened: nextTimers.isolationOpen && !state.timers.isolationOpen,
          },
        }),
      },
      timers: nextTimers,
      power: nextPower,
    });
    const powerDropped = events.some(({ type }) => type === "power_drop");
    const selfDestructTurnedRed = events.some(({ type }) => type === "self_destruct_red");
    if (powerDropped) playPowerDrop();
    if (selfDestructTurnedRed) playAlarm();
    if (!powerDropped && !selfDestructTurnedRed) playClick();
    return;
  }

  const result = developColony(getColony(state), rng, state.gameMode.alienRace);
  const queen = result.effect === "check-nest" ? resolveQueenNest(state.lab) : undefined;
  const needsOccupancy = queen?.outcome === "check-occupancy";
  state.updateGame({
    ...getAutoDocChanges(state, needsOccupancy ? state.round : nextRound, autoDoc),
    round: {
      ...(needsOccupancy ? state.round : nextRound),
      lastStepSummary: result.drawnToken ? [result.drawnToken, result.effect] : [],
      ...((awaitsConfirmation || needsOccupancy) && {
        eventStepResult: {
          step,
          drawnToken: result.drawnToken ?? null,
          ...(queen && { queenOutcome: queen.outcome }),
        },
      }),
    },
    bag: result.nextState.bag,
    unleashedStalkers: result.nextState.unleashed,
    lab: queen?.nextLab ?? state.lab,
  });
  playClick();
  return result;
}

export const useGameStore = create<GameStore>()(persist((set, get) => ({
  ...defaultPreferences,
  ...initialState(),
  history: [],
  updateGame: (changes) => {
    const state = get();
    set(recordGameChange(state, changes));
    if (changes.gameStage && changes.gameStage !== state.gameStage) playClick();
  },
  setGameMode: (gameMode) => {
    const state = get();
    const current = state.gameMode;
    if (state.gameStage === "players-stage" ||
        (current.cooperative === gameMode.cooperative && current.alienRace === gameMode.alienRace &&
          current.boardSide === gameMode.boardSide)) return;

    set(recordGameChange(state, { gameMode: { ...gameMode } }));
  },
  upsertPlayer: (slotIndex, data) => {
    const state = get();
    const players = upsertPlayer(state.players, slotIndex, data);
    if (players !== state.players) state.updateGame({ players });
  },
  removePlayer: (slotIndex) => {
    const state = get();
    const players = removePlayer(state.players, slotIndex);
    if (players !== state.players) state.updateGame({ players });
  },
  setPlayerStatus: (playerId, status) => {
    const state = get();
    const index = state.players.findIndex((player) => player?.id === playerId);
    const player = state.players[index];
    if (!player || player.status === status || state.round.phase === "endgame" ||
        (state.gameMode.cooperative && player.status === "dead")) return;

    const players: [...PlayersSelection] = [...state.players];
    players[index] = { ...player, status };
    state.updateGame({ players });
  },
  takePlanFromNeutralPool: (playerId, rng) => {
    const state = get();
    if (state.gameStage !== "players-stage" || state.round.phase !== "player-phase" ||
      !state.players.some((player) => player?.id === playerId && player.status === "active")) return;

    const contingency = takePlanFromNeutralPool(state.contingency, playerId, rng);
    if (contingency === state.contingency) return;

    set(recordGameChange(state, {}, contingency));
    return (contingency.revealedNeutralPlans ?? contingency.playerPlans[playerId]).at(-1);
  },
  revealActivePlan: () => {
    const state = get();
    if (state.round.phase !== "endgame") return;

    const contingency = revealActivePlan(state.contingency);
    if (contingency !== state.contingency) set(recordGameChange(state, {}, contingency));
  },
  endGameManually: (reason) => {
    const state = get();
    if (state.gameStage !== "players-stage" || state.round.phase === "endgame") return;
    state.updateGame({ round: finishRound(state.round, reason) });
  },
  setContingencyResult: (playerId, survived) => {
    const state = get();
    const { endgame, round, contingency } = state;
    if (round.phase !== "endgame" || endgame.step !== 1 || !contingency.activePlanRevealed ||
        endgame.contingencyResults[playerId] === survived ||
        !getEndGameSummary(state).players.some((player) => player.playerId === playerId && player.survivedLocation)) return;

    set(recordGameChange(state, { endgame: {
      ...endgame,
      contingencyResults: { ...endgame.contingencyResults, [playerId]: survived },
    } }));
  },
  answerFinalScan: (playerId, question, answer) => {
    const state = get();
    const { endgame } = state;
    const answers = endgame.scanAnswers[playerId] ?? {};
    if (state.round.phase !== "endgame" || endgame.step !== 2 ||
        getFinalScanQuestion(answers) !== question || endgame.contingencyResults[playerId] !== true) return;

    set(recordGameChange(state, { endgame: {
      ...endgame,
      scanAnswers: { ...endgame.scanAnswers, [playerId]: { ...answers, [question]: answer } },
    } }));
  },
  setObjectiveCompleted: (playerId, completed) => {
    const state = get();
    const { endgame } = state;
    if (state.round.phase !== "endgame" || endgame.step !== 3 || endgame.completed ||
        (endgame.objectiveResults[playerId] ?? false) === completed ||
        !getEndGameSummary(state).players.some((player) => player.playerId === playerId && player.finalScanResult === "survived")) return;

    set(recordGameChange(state, { endgame: {
      ...endgame,
      objectiveResults: { ...endgame.objectiveResults, [playerId]: completed },
    } }));
  },
  advanceEndGameWizard: () => {
    const state = get();
    if (!getEndGameSummary(state).canAdvance) return;
    const { endgame } = state;
    const next = {
      1: { ...endgame, step: 2 },
      2: { ...endgame, step: 3 },
      3: { ...endgame, completed: true },
    } as const;
    set(recordGameChange(state, { endgame: next[endgame.step] }));
  },
  adjustEggsInNest: (delta) => {
    const state = get();
    const lab = adjustEggsInNest(state.lab, delta);
    if (lab !== state.lab) state.updateGame({ lab });
  },
  setNestDiscovered: (nestDiscovered) => {
    const state = get();
    if (nestDiscovered !== state.lab.nestDiscovered) state.updateGame({ lab: { ...state.lab, nestDiscovered } });
  },
  researchObject: (playerId, objectType) => {
    const state = get();
    const result = researchObject(state.lab, state.players, playerId, objectType);
    if (result.discardObject) state.updateGame({ lab: result.nextLab, players: result.nextPlayers });
    return result;
  },
  adjustPlayerKnowledge: (playerId, delta) => {
    const state = get();
    const players = adjustPlayerKnowledge(state.players, playerId, delta);
    if (players !== state.players) state.updateGame({ players });
  },
  activateArchivesKnowledge: (playerId) => {
    const state = get();
    const players = activateArchivesKnowledge(state.players, playerId);
    if (players !== state.players) state.updateGame({ players });
  },
  drawForEncounter: (rng) => {
    const state = get();
    const result = drawForEncounter(getColony(state), rng);
    updateColony(state, result.nextState);
    if (result.drawnToken) playEncounter();
    return { ...result, drawnToken: result.drawnToken && getTokenKind(result.drawnToken) };
  },
  triggerEncounter: (options, rng) => {
    const state = get();
    const result = resolveEncounter(getColony(state), options, rng, state.gameMode.alienRace);
    updateColony(state, result.nextState);
    if (result.type !== "empty") playEncounter();
    return result;
  },
  replenishAfterLastBlank: () => {
    const state = get();
    const colony = getColony(state);
    const nextColony = replenishAfterLastBlank(colony, undefined, state.gameMode.alienRace);
    if (nextColony === colony) return false;
    updateColony(state, nextColony);
    return true;
  },
  developColony: (rng) => {
    const state = get();
    const result = developColony(getColony(state), rng, state.gameMode.alienRace);
    updateColony(state, result.nextState);
    return result;
  },
  addTokenToBag: (token) => {
    const state = get();
    updateColony(state, addTokenToBag(getColony(state), token, undefined, state.gameMode.alienRace));
  },
  returnUnleashedToBag: (stalker) => {
    const state = get();
    updateColony(state, returnUnleashedToBag(getColony(state), stalker, undefined, state.gameMode.alienRace));
  },
  removeUnleashed: (stalker) => {
    const state = get();
    updateColony(state, removeUnleashed(getColony(state), stalker));
  },
  startEventPhase: () => {
    const state = get();
    const round = startEventPhase(state.round);
    if (round === state.round) return;
    state.updateGame({ round });
    playClick();
  },
  nextEventStep: (rng, autoDoc) => {
    const state = get();
    const { eventStepResult, ...round } = state.round;
    if (eventStepResult?.step === "colony-development" && eventStepResult.queenOutcome === "check-occupancy") return;
    const nextRound = advanceEventStep(round);
    if (nextRound === round) return;
    if (!eventStepResult && requiresResolution(state, round.eventStep)) {
      return applyEventStep(state, round.eventStep, nextRound, rng, autoDoc);
    }
    state.updateGame({
      round: { ...nextRound, lastStepSummary: [] },
      ...getAutoDocChanges(state, nextRound, autoDoc),
    });
    playClick();
  },
  resolveEventStep: (step, rng) => {
    const state = get();
    const { round } = state;
    if (round.phase !== "event-phase" || round.eventStep !== step || round.eventStepResult) return;
    applyEventStep(state, step, round, rng);
  },
  resolveQueenNest: (hasCharacters) => {
    const state = get();
    const { round } = state;
    const result = round.eventStepResult;
    if (round.phase !== "event-phase" || round.eventStep !== "colony-development" ||
      result?.step !== "colony-development" || result.queenOutcome !== "check-occupancy") return;

    const { outcome, nextLab } = resolveQueenNest(state.lab, hasCharacters);
    state.updateGame({
      lab: nextLab,
      round: { ...round, eventStepResult: { ...result, queenOutcome: outcome } },
    });
    if (outcome === "encounter") playEncounter();
    else playClick();
  },
  continueEventStep: (step, autoDoc) => {
    const state = get();
    const { round } = state;
    if (round.eventStep !== step || (!round.eventStepResult && requiresResolution(state, step))) return;
    state.nextEventStep(undefined, autoDoc);
  },
  enterCssPod: (podId, playerId) => {
    const state = get();
    if (state.round.phase !== "player-phase" ||
      !state.players.some((player) => player?.id === playerId && player.status === "active")) return;

    const css = enterCssPod(state.css, state.timers.timeSpace, podId, playerId);
    if (css !== state.css) state.updateGame({ css });
  },
  moveCssToken: (tokenId, delta) => {
    const state = get();
    if (state.round.phase !== "player-phase") return false;

    const css = moveCssToken(state.css, tokenId, delta, state.timers.timeSpace);
    if (css === state.css) return false;
    state.updateGame({ css });
    return true;
  },
  toggleZonePower: (zoneId) => {
    const state = get();
    state.updateGame({ power: toggleZonePower(state.power, zoneId) });
  },
  restoreBackupPower: (assignment) => {
    const state = get();
    state.updateGame({ power: restoreBackupPower(state.power, assignment) });
  },
  startSelfDestruct: () => {
    const state = get();
    const timers = startSelfDestruct(state.timers);
    if (timers === state.timers) return;
    updateTimers(state, timers);
    playAlarm();
  },
  abortSelfDestruct: () => {
    const state = get();
    updateTimers(state, abortSelfDestruct(state.timers));
  },
  activateAlarmProcedure: () => {
    const state = get();
    updateTimers(state, activateAlarmProcedure(state.timers));
    playAlarm();
  },
  openMainGate: () => {
    const state = get();
    updateTimers(state, openMainGate(state.timers));
  },
  setLanguage: (language) => set({ language }),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  setKeepScreenAwake: (keepScreenAwake) => set({ keepScreenAwake }),
  undo: () => {
    const state = get();
    const previous = state.history[state.history.length - 1];
    if (!previous) return;
    set({ ...previous, history: state.history.slice(0, -1) });
    playClick();
  },
  canUndo: () => get().history.length > 0,
  resetGame: () => set({ ...initialState(), history: [] }),
}), {
  name: "nemesis-lockdown-assistant:v1",
  version: 10,
  storage: createJSONStorage(() => window.localStorage, {
    // JSON encodes empty array slots as null, including in Undo snapshots.
    reviver: (key, value: unknown) => key === "players" && Array.isArray(value)
      ? value.map((player) => player ?? undefined)
      : value,
  }),
  migrate: (persisted, version) => {
    if (version === 9) {
      const state = persisted as GameBeforeModes;
      return {
        ...state,
        gameMode: DEFAULT_GAME_MODE,
        history: state.history.map((previous) => ({ ...previous, gameMode: DEFAULT_GAME_MODE })),
      };
    }
    if (version === 8) {
      const state = persisted as GameBeforeEndGameWizard;
      return {
        ...defaultPreferences,
        ...state,
        gameMode: DEFAULT_GAME_MODE,
        endgame: createInitialEndGameWizard(),
        history: state.history.map((previous) => ({
          ...previous, gameMode: DEFAULT_GAME_MODE, endgame: createInitialEndGameWizard(),
        })),
      };
    }
    const state = persisted as LegacyGame;
    const power = state.power ?? createInitialPowerState();
    const css = state.css ?? createInitialCssState();
    const setup = createInitialContingencyState([]);
    const dealt = createInitialContingencyState(state.players.flatMap((player) => player ? [player.id] : []));
    const migrate = (previous: LegacySnapshot) => migrateSnapshot(previous, {
      power,
      css,
      contingency: previous.gameStage === "players-stage" ? dealt : setup,
    });
    return {
      ...defaultPreferences,
      ...migrate(state),
      language: state.language,
      history: state.history.map(migrate),
    };
  },
}));

setSoundEnabled(useGameStore.getState().soundEnabled);
useGameStore.subscribe((state, previous) => {
  if (state.soundEnabled !== previous.soundEnabled) setSoundEnabled(state.soundEnabled);
});

// Adapter keeps the existing screens' field-based interface during migration.
export function useGlobalState<K extends keyof GameChanges | "language">(key: K): [GlobalState[K], (value: GlobalState[K]) => void] {
  const value = useGameStore((state) => state[key]);
  const updateGame = useGameStore((state) => state.updateGame);
  const setLanguage = useGameStore((state) => state.setLanguage);
  const setValue = (next: GlobalState[K]) => {
    if (key === "language") setLanguage(next as GlobalState["language"]);
    else updateGame({ [key]: next });
  };
  return [value, setValue];
}

