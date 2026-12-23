import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GameStage, NightStalkerPool } from "../shared-types";
import { removePlayer, upsertPlayer } from "../engine/players";
import type { PlayerSetupData, PlayersSelection } from "../engine/players";
import { NIGHT_STALKERS_BREEDS } from "../global-constants";

export type GlobalState = {
  language: "polish" | "english";
  gameStage: GameStage;
  players: PlayersSelection;
  bag: NightStalkerPool;
  unleashedStalkers: NightStalkerPool;
};

const initialState = (): GlobalState => ({
  language: "polish",
  gameStage: "start",
  players: [undefined, undefined, undefined, undefined, undefined],
  bag: [
    NIGHT_STALKERS_BREEDS.larva,
    NIGHT_STALKERS_BREEDS.larva,
    NIGHT_STALKERS_BREEDS.larva,
    NIGHT_STALKERS_BREEDS.larva,
    NIGHT_STALKERS_BREEDS.creeper,
    NIGHT_STALKERS_BREEDS.adult,
    NIGHT_STALKERS_BREEDS.adult,
    NIGHT_STALKERS_BREEDS.adult,
    NIGHT_STALKERS_BREEDS.queen,
    null,
  ],
  unleashedStalkers: [],
});

export type GameSnapshot = Omit<GlobalState, "language">;
type PersistedGame = GlobalState & {
  history: GameSnapshot[];
};
type GameStore = PersistedGame & {
  updateGame: (changes: Partial<GameSnapshot>) => void;
  upsertPlayer: (slotIndex: number, data: PlayerSetupData) => void;
  removePlayer: (slotIndex: number) => void;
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

export const useGameStore = create<GameStore>()(persist((set, get) => ({
  ...initialState(),
  history: [],
  updateGame: (changes) => set((state) => ({
    ...changes,
    history: [...state.history, snapshot(state)].slice(-30),
  })),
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
  setLanguage: (language) => set({ language }),
  undo: () => set((state) => {
    const previous = state.history[state.history.length - 1];
    return previous ? { ...previous, history: state.history.slice(0, -1) } : state;
  }),
  canUndo: () => get().history.length > 0,
  resetGame: () => set((state) => ({ ...initialState(), language: state.language, history: [] })),
}), {
  name: "nemesis-lockdown-assistant:v1",
  version: 2,
  migrate: (persisted) => {
    const state = persisted as PersistedGame;
    return {
      ...snapshot(state),
      language: state.language,
      history: state.history.map(snapshot),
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

