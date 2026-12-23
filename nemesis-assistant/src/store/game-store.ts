import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GameStage, NightStalker } from "../shared-types";
import {
  addTokenToBag,
  createInitialBag,
  developColony,
  drawForEncounter,
  removeUnleashed,
  replenishAfterLastBlank,
  returnUnleashedToBag,
} from "../engine/bag";
import type { BagToken, ColonyState, ColonyDevelopmentResult, EncounterResult } from "../engine/bag";
import { removePlayer, upsertPlayer } from "../engine/players";
import type { PlayerSetupData, PlayersSelection } from "../engine/players";

export type GlobalState = {
  language: "polish" | "english";
  gameStage: GameStage;
  players: PlayersSelection;
  bag: BagToken[];
  unleashedStalkers: NightStalker[];
};

const initialState = (): GlobalState => ({
  language: "polish",
  gameStage: "start",
  players: [undefined, undefined, undefined, undefined, undefined],
  bag: createInitialBag(0),
  unleashedStalkers: [],
});

export type GameSnapshot = Omit<GlobalState, "language">;
type PersistedGame = GlobalState & {
  history: GameSnapshot[];
};
type LegacySnapshot = Omit<GameSnapshot, "bag" | "unleashedStalkers"> & {
  bag: (BagToken | null)[];
  unleashedStalkers: (NightStalker | null)[];
};
type LegacyGame = LegacySnapshot & Pick<PersistedGame, "language"> & {
  history: LegacySnapshot[];
};
type GameStore = PersistedGame & {
  updateGame: (changes: Partial<GameSnapshot>) => void;
  upsertPlayer: (slotIndex: number, data: PlayerSetupData) => void;
  removePlayer: (slotIndex: number) => void;
  drawForEncounter: (rng?: () => number) => EncounterResult;
  replenishAfterLastBlank: () => boolean;
  developColony: (rng?: () => number) => ColonyDevelopmentResult;
  addTokenToBag: (token: BagToken) => void;
  returnUnleashedToBag: (stalker: NightStalker) => void;
  removeUnleashed: (stalker: NightStalker) => void;
  setLanguage: (language: GlobalState["language"]) => void;
  undo: () => void;
  canUndo: () => boolean;
  resetGame: () => void;
};

function snapshot(state: GameSnapshot): GameSnapshot {
  const players: [...PlayersSelection] = [...state.players];
  players.forEach((player, index) => {
    players[index] = player
      ? { ...player, knowledgeTokenActive: player.knowledgeTokenActive ?? false }
      : undefined;
  });
  return {
    gameStage: state.gameStage,
    players,
    bag: [...state.bag],
    unleashedStalkers: [...state.unleashedStalkers],
  };
}

function migrateSnapshot(state: LegacySnapshot): GameSnapshot {
  return snapshot({
    ...state,
    bag: state.bag.map((token) => token ?? "blank"),
    unleashedStalkers: state.unleashedStalkers.filter((token): token is NightStalker => token !== null),
  });
}

function getColony(state: GameSnapshot): ColonyState {
  return { bag: state.bag, unleashed: state.unleashedStalkers };
}

function updateColony(state: GameStore, { bag, unleashed }: ColonyState): void {
  if (bag !== state.bag || unleashed !== state.unleashedStalkers) {
    state.updateGame({ bag, unleashedStalkers: unleashed });
  }
}

export const useGameStore = create<GameStore>()(persist((set, get) => ({
  ...initialState(),
  history: [],
  updateGame: (changes) => set((state) => {
    const next = { ...changes, history: [...state.history, snapshot(state)].slice(-30) };
    if (state.gameStage === "add-players" && next.gameStage === "players-stage") {
      const activePlayersCount = (next.players ?? state.players).filter(Boolean).length;
      next.bag = createInitialBag(activePlayersCount);
    }
    return next;
  }),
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
  drawForEncounter: (rng) => {
    const state = get();
    const result = drawForEncounter(getColony(state), rng);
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
  setLanguage: (language) => set({ language }),
  undo: () => set((state) => {
    const previous = state.history[state.history.length - 1];
    return previous ? { ...previous, history: state.history.slice(0, -1) } : state;
  }),
  canUndo: () => get().history.length > 0,
  resetGame: () => set((state) => ({ ...initialState(), language: state.language, history: [] })),
}), {
  name: "nemesis-lockdown-assistant:v1",
  version: 3,
  migrate: (persisted) => {
    const state = persisted as LegacyGame;
    return {
      ...migrateSnapshot(state),
      language: state.language,
      history: state.history.map(migrateSnapshot),
    };
  },
}));

// Adapter keeps the existing screens' field-based interface during migration.
export function useGlobalState<K extends keyof GlobalState>(key: K): [GlobalState[K], (value: GlobalState[K]) => void] {
  const value = useGameStore((state) => state[key]);
  const updateGame = useGameStore((state) => state.updateGame);
  const setLanguage = useGameStore((state) => state.setLanguage);
  const setValue = (next: GlobalState[K]) => {
    if (key === "language") setLanguage(next as GlobalState["language"]);
    else updateGame({ [key]: next });
  };
  return [value, setValue];
}

