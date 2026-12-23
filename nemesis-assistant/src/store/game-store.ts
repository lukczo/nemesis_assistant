import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  CharacterClasses,
  GameStage,
  NightStalkerPool,
  PlayersSelection,
} from "../shared-types";
import { NIGHT_STALKERS_BREEDS } from "../global-constants";

export type GlobalState = {
  language: "polish" | "english";
  gameStage: GameStage;
  players: PlayersSelection;
  availableCharacters: CharacterClasses[];
  bag: NightStalkerPool;
  unleashedStalkers: NightStalkerPool;
};

const initialState = (): GlobalState => ({
  language: "polish",
  gameStage: "start",
  players: [undefined, undefined, undefined, undefined, undefined],
  availableCharacters: [
    "survivor",
    "astrobiologist",
    "cleaner",
    "rabbit",
    "watchman",
  ],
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
type GameStore = GlobalState & {
  history: GameSnapshot[];
  updateGame: (changes: Partial<GameSnapshot>) => void;
  setLanguage: (language: GlobalState["language"]) => void;
  undo: () => void;
  canUndo: () => boolean;
  resetGame: () => void;
};

const snapshot = (state: GlobalState): GameSnapshot => ({
  gameStage: state.gameStage,
  players: state.players.map((player) => player ? { ...player } : undefined) as GlobalState["players"],
  availableCharacters: [...state.availableCharacters],
  bag: [...state.bag],
  unleashedStalkers: [...state.unleashedStalkers],
});

export const useGameStore = create<GameStore>()(persist((set, get) => ({
  ...initialState(),
  history: [],
  updateGame: (changes) => set((state) => ({
    ...changes,
    history: [...state.history, snapshot(state)].slice(-30),
  })),
  setLanguage: (language) => set({ language }),
  undo: () => set((state) => {
    const previous = state.history[state.history.length - 1];
    return previous ? { ...previous, history: state.history.slice(0, -1) } : state;
  }),
  canUndo: () => get().history.length > 0,
  resetGame: () => set((state) => ({ ...initialState(), language: state.language, history: [] })),
}), { name: "nemesis-lockdown-assistant:v1", version: 1 }));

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

