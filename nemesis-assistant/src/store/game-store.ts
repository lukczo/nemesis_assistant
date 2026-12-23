import { create } from "zustand";
import { persist } from "zustand/middleware";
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
import { resolveEncounter } from "../engine/encounter";
import type { EncounterOptions, EncounterResolution } from "../engine/encounter";
import {
  activateArchivesKnowledge,
  adjustEggsInNest,
  adjustPlayerKnowledge,
  createInitialLabState,
  researchObject,
  resolveQueenNest,
} from "../engine/lab";
import type { LabState, QueenNestOutcome, ResearchObjectType } from "../engine/lab";
import { removePlayer, upsertPlayer } from "../engine/players";
import type { Player, PlayerSetupData, PlayerStatus, PlayersSelection } from "../engine/players";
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
import type { TimersState, TimeTrackEvent } from "../engine/timers";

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

export type GlobalState = {
  language: "polish" | "english";
  gameStage: GameStage;
  players: PlayersSelection;
  bag: BagToken[];
  unleashedStalkers: NightStalker[];
  power: PowerState;
  timers: TimersState;
  css: CssState;
  contingency: ContingencyState;
  lab: LabState;
  round: GameRound;
};

const createInitialGameProgress = (playerIds: number[]) => ({
  bag: createInitialBag(playerIds.length),
  unleashedStalkers: [],
  power: createInitialPowerState(),
  timers: createInitialTimersState(),
  css: createInitialCssState(),
  contingency: createInitialContingencyState(playerIds),
  lab: createInitialLabState(),
  round: createInitialRoundState(),
});

const initialState = (): GlobalState => ({
  language: "polish",
  gameStage: "start",
  players: [undefined, undefined, undefined, undefined, undefined],
  ...createInitialGameProgress([]),
});

export type GameSnapshot = Omit<GlobalState, "language">;
type PersistedGame = GlobalState & {
  history: GameSnapshot[];
};
type ProgressFields = Pick<GameSnapshot, "power" | "timers" | "css" | "lab" | "round">;
type LegacyPlayer = Omit<Player, "knowledgeTokenActive" | "status"> &
  Partial<Pick<Player, "knowledgeTokenActive" | "status">>;
type LegacySnapshot = Pick<GameSnapshot, "gameStage"> & Partial<ProgressFields> & {
  players: readonly (LegacyPlayer | null)[];
  bag: (BagToken | BagTokenKind | null)[];
  unleashedStalkers: (NightStalker | null)[];
};
type LegacyGame = LegacySnapshot & Pick<PersistedGame, "language"> & {
  history: LegacySnapshot[];
};
type GameStore = PersistedGame & {
  updateGame: (changes: Partial<Omit<GameSnapshot, "contingency">>) => void;
  upsertPlayer: (slotIndex: number, data: PlayerSetupData) => void;
  removePlayer: (slotIndex: number) => void;
  setPlayerStatus: (playerId: number, status: PlayerStatus) => void;
  takePlanFromNeutralPool: (playerId: number, rng?: () => number) => ContingencyPlanId | undefined;
  revealActivePlan: () => void;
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
  nextEventStep: (rng?: () => number) => ColonyDevelopmentResult | undefined;
  resolveEventStep: (step: AutomatedEventStep, rng?: () => number) => void;
  resolveQueenNest: (hasCharacters: boolean) => void;
  continueEventStep: (step: EventPhaseStep) => void;
  enterCssPod: (podId: CssPodId, playerId: number) => void;
  moveCssToken: (tokenId: string, delta: -1 | 1) => boolean;
  toggleZonePower: (zoneId: PowerZoneId) => void;
  restoreBackupPower: (assignment: Parameters<typeof restoreBackupPower>[1]) => void;
  startSelfDestruct: () => void;
  abortSelfDestruct: () => void;
  activateAlarmProcedure: () => void;
  openMainGate: () => void;
  setLanguage: (language: GlobalState["language"]) => void;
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
    players,
    bag: [...state.bag],
    unleashedStalkers: [...state.unleashedStalkers],
    power: state.power,
    timers: state.timers,
    css: state.css,
    contingency: state.contingency,
    lab: state.lab,
    round: state.round,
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
    players,
    bag: addSurpriseValues(state.bag),
    unleashedStalkers: state.unleashedStalkers.filter((token): token is NightStalker => token !== null),
    power: state.power ?? defaults.power,
    timers: state.timers ?? createInitialTimersState(),
    css: state.css ?? defaults.css,
    contingency: defaults.contingency,
    lab: state.lab ?? createInitialLabState(),
    round: state.round ?? createInitialRoundState(),
  });
}

function recordGameChange(
  state: GameStore,
  changes: Partial<Omit<GameSnapshot, "contingency">>,
  contingency = state.contingency,
): Partial<GameStore> {
  const history = [...state.history, snapshot(state)].slice(-30);
  if (state.gameStage === "add-players" && changes.gameStage === "players-stage") {
    const playerIds = (changes.players ?? state.players).flatMap((player) => player ? [player.id] : []);
    return { ...changes, history, ...createInitialGameProgress(playerIds) };
  }

  changes.players?.forEach((player) => {
    if (player?.status === "dead") contingency = returnPlayerPlansToNeutral(contingency, player.id);
  });
  return { ...changes, history, contingency };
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

function applyEventStep(
  state: GameStore,
  step: AutomatedEventStep,
  nextRound: RoundState,
  rng?: () => number,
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
    return;
  }

  if (step === "time-track") {
    const { nextTimers, nextPower, events } = advanceTimeTrack(state.timers, state.power);
    const endGame = events.find((event) => event.type === "end_game");
    const round = endGame?.type === "end_game" ? triggerEndGame(state.round, endGame.endGameReason) : nextRound;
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
    return;
  }

  const result = developColony(getColony(state), rng);
  const queen = result.effect === "check-nest" ? resolveQueenNest(state.lab) : undefined;
  const needsOccupancy = queen?.outcome === "check-occupancy";
  state.updateGame({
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
  return result;
}

export const useGameStore = create<GameStore>()(persist((set, get) => ({
  ...initialState(),
  history: [],
  updateGame: (changes) => set((state) => recordGameChange(state, changes)),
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
    if (!player || player.status === status) return;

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
    const plans = contingency.playerPlans[playerId];
    return plans[plans.length - 1];
  },
  revealActivePlan: () => {
    const state = get();
    if (state.round.phase !== "endgame") return;

    const contingency = revealActivePlan(state.contingency);
    if (contingency !== state.contingency) set(recordGameChange(state, {}, contingency));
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
    return { ...result, drawnToken: result.drawnToken && getTokenKind(result.drawnToken) };
  },
  triggerEncounter: (options, rng) => {
    const state = get();
    const result = resolveEncounter(getColony(state), options, rng);
    updateColony(state, result.nextState);
    return result;
  },
  replenishAfterLastBlank: () => {
    const state = get();
    const colony = getColony(state);
    const nextColony = replenishAfterLastBlank(colony);
    if (nextColony === colony) return false;
    updateColony(state, nextColony);
    return true;
  },
  developColony: (rng) => {
    const state = get();
    const result = developColony(getColony(state), rng);
    updateColony(state, result.nextState);
    return result;
  },
  addTokenToBag: (token) => {
    const state = get();
    updateColony(state, addTokenToBag(getColony(state), token));
  },
  returnUnleashedToBag: (stalker) => {
    const state = get();
    updateColony(state, returnUnleashedToBag(getColony(state), stalker));
  },
  removeUnleashed: (stalker) => {
    const state = get();
    updateColony(state, removeUnleashed(getColony(state), stalker));
  },
  startEventPhase: () => {
    const state = get();
    const round = startEventPhase(state.round);
    if (round !== state.round) state.updateGame({ round });
  },
  nextEventStep: (rng) => {
    const state = get();
    const { eventStepResult, ...round } = state.round;
    if (eventStepResult?.step === "colony-development" && eventStepResult.queenOutcome === "check-occupancy") return;
    const nextRound = advanceEventStep(round);
    if (nextRound === round) return;
    if (!eventStepResult && requiresResolution(state, round.eventStep)) {
      return applyEventStep(state, round.eventStep, nextRound, rng);
    }
    state.updateGame({ round: { ...nextRound, lastStepSummary: [] } });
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
  },
  continueEventStep: (step) => {
    const state = get();
    const { round } = state;
    if (round.eventStep !== step || (!round.eventStepResult && requiresResolution(state, step))) return;
    state.nextEventStep();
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
    updateTimers(state, startSelfDestruct(state.timers));
  },
  abortSelfDestruct: () => {
    const state = get();
    updateTimers(state, abortSelfDestruct(state.timers));
  },
  activateAlarmProcedure: () => {
    const state = get();
    updateTimers(state, activateAlarmProcedure(state.timers));
  },
  openMainGate: () => {
    const state = get();
    updateTimers(state, openMainGate(state.timers));
  },
  setLanguage: (language) => set({ language }),
  undo: () => set((state) => {
    const previous = state.history[state.history.length - 1];
    return previous ? { ...previous, history: state.history.slice(0, -1) } : state;
  }),
  canUndo: () => get().history.length > 0,
  resetGame: () => set((state) => ({ ...initialState(), language: state.language, history: [] })),
}), {
  name: "nemesis-lockdown-assistant:v1",
  version: 8,
  migrate: (persisted) => {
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
      ...migrate(state),
      language: state.language,
      history: state.history.map(migrate),
    };
  },
}));

// Adapter keeps the existing screens' field-based interface during migration.
export function useGlobalState<K extends Exclude<keyof GlobalState, "contingency">>(key: K): [GlobalState[K], (value: GlobalState[K]) => void] {
  const value = useGameStore((state) => state[key]);
  const updateGame = useGameStore((state) => state.updateGame);
  const setLanguage = useGameStore((state) => state.setLanguage);
  const setValue = (next: GlobalState[K]) => {
    if (key === "language") setLanguage(next as GlobalState["language"]);
    else updateGame({ [key]: next });
  };
  return [value, setValue];
}

