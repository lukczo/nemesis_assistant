import type { NightStalker } from "../shared-types";
import { DEFAULT_GAME_MODE } from "./game-mode";
import type { GameModeConfig } from "./game-mode";

export type BagTokenKind = NightStalker | "blank";
export type StalkerToken = Readonly<{
  kind: NightStalker;
  surpriseLight: number;
  surpriseDark: number;
}>;
type IntruderToken = Readonly<{ kind: NightStalker; surprise: number }>;
export type AlienToken = StalkerToken | IntruderToken;
export type BagToken = AlienToken | "blank";

// Provisional [light, dark] values. Verify the pairs and their distribution
// against the physical Nemesis: Lockdown tokens.
export const SURPRISE_VALUES = {
  larva: [[1, 2], [1, 3], [2, 3], [1, 2]],
  creeper: [[2, 3], [2, 4], [3, 4]],
  adult: [[2, 3], [3, 4], [3, 5], [4, 5], [4, 6]],
  breeder: [[4, 5], [4, 6]],
  queen: [[5, 6]],
} as const satisfies Record<NightStalker, readonly (readonly [number, number])[]>;

// Physical token counts: https://github.com/metapone/Nemesis-Data#27-intruder-tokens
const INTRUDER_SURPRISE_VALUES = {
  larva: [1, 1, 1, 1, 1, 1, 1, 1],
  creeper: [1, 1, 1],
  adult: [2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4],
  breeder: [3, 4],
  queen: [4],
} as const satisfies Record<NightStalker, readonly number[]>;

const ADULT_TOKEN_COUNT = 12; // Lockdown rulebook p. 4.

export type ColonyState = {
  bag: BagToken[];
  unleashed: NightStalker[];
};

export type EncounterResult = {
  nextState: ColonyState;
  drawnToken: BagToken | undefined;
  isLastBlank: boolean;
};

export type ColonyDevelopmentResult = {
  nextState: ColonyState;
  drawnToken: BagTokenKind | undefined;
  effect: "none" | "roll-noise" | "check-nest";
};

export function getTokenKind(token: BagToken): BagTokenKind {
  return token === "blank" ? token : token.kind;
}

function stalkerToken(kind: NightStalker, variant: number): StalkerToken {
  const values = SURPRISE_VALUES[kind];
  const [surpriseLight, surpriseDark] = values[variant % values.length];
  return { kind, surpriseLight, surpriseDark };
}

export function addSurpriseValues(bag: readonly (BagTokenKind | BagToken | null)[]): BagToken[] {
  const seen = { larva: 0, creeper: 0, adult: 0, breeder: 0, queen: 0 };
  return bag.map((token) => {
    if (token === null || token === "blank") return "blank";
    if (typeof token !== "string") {
      seen[token.kind]++;
      return token;
    }
    return stalkerToken(token, seen[token]++);
  });
}

export function createInitialBag(
  playerCount: number,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
  rng: () => number = Math.random,
): BagToken[] {
  const kinds: BagTokenKind[] = [
    "blank",
    "larva", "larva", "larva", "larva",
    "creeper",
    "queen",
    ...Array.from({ length: 3 + playerCount }, () => "adult" as const),
  ];
  if (alienRace === "nightstalkers") return addSurpriseValues(kinds);

  const supply = {
    larva: [...INTRUDER_SURPRISE_VALUES.larva],
    creeper: [...INTRUDER_SURPRISE_VALUES.creeper],
    adult: [...INTRUDER_SURPRISE_VALUES.adult],
    breeder: [...INTRUDER_SURPRISE_VALUES.breeder],
    queen: [...INTRUDER_SURPRISE_VALUES.queen],
  };
  return kinds.map((kind) => {
    if (kind === "blank") return kind;
    const values: number[] = supply[kind];
    const [surprise] = values.splice(Math.floor(rng() * values.length), 1);
    return { kind, surprise };
  });
}

function withoutTokenAt<T>(tokens: T[], index: number): T[] {
  return [...tokens.slice(0, index), ...tokens.slice(index + 1)];
}

export function drawForEncounter(state: ColonyState, rng: () => number = Math.random): EncounterResult {
  if (state.bag.length === 0) {
    return { nextState: state, drawnToken: undefined, isLastBlank: false };
  }

  const index = Math.floor(rng() * state.bag.length);
  const drawnToken = state.bag[index];
  if (drawnToken === "blank") {
    return { nextState: state, drawnToken, isLastBlank: state.bag.length === 1 };
  }

  return {
    nextState: {
      bag: withoutTokenAt(state.bag, index),
      unleashed: [...state.unleashed, drawnToken.kind],
    },
    drawnToken,
    isLastBlank: false,
  };
}

export function replenishAfterLastBlank(
  state: ColonyState,
  rng: () => number = Math.random,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): ColonyState {
  if (state.bag.length !== 1 || state.bag[0] !== "blank") return state;
  if (state.unleashed.filter((kind) => kind === "adult").length >= ADULT_TOKEN_COUNT) return state;
  return addTokenToBag(state, "adult", rng, alienRace);
}

export function developColony(
  state: ColonyState,
  rng: () => number = Math.random,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): ColonyDevelopmentResult {
  if (state.bag.length === 0) {
    return { nextState: state, drawnToken: undefined, effect: "none" };
  }

  const index = Math.floor(rng() * state.bag.length);
  const drawnToken = getTokenKind(state.bag[index]);

  switch (drawnToken) {
    case "larva":
    case "creeper": {
      const addedKind = drawnToken === "larva" ? "adult" : "breeder";
      const nextState = addTokenToBag({ ...state, bag: withoutTokenAt(state.bag, index) }, addedKind, rng, alienRace);
      return { nextState, drawnToken, effect: "none" };
    }
    case "blank":
      return { nextState: addTokenToBag(state, "adult", rng, alienRace), drawnToken, effect: "none" };
    case "adult":
    case "breeder":
      return { nextState: state, drawnToken, effect: "roll-noise" };
    case "queen":
      return { nextState: state, drawnToken, effect: "check-nest" };
  }
}

export function addTokenToBag(
  state: ColonyState,
  kind: BagTokenKind,
  rng: () => number = Math.random,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): ColonyState {
  if (kind === "blank") return { ...state, bag: [...state.bag, kind] };
  if (alienRace === "intruders") {
    const values = INTRUDER_SURPRISE_VALUES[kind];
    const surprise = values[Math.floor(rng() * values.length)];
    return { ...state, bag: [...state.bag, { kind, surprise }] };
  }
  const token = stalkerToken(kind, Math.floor(rng() * SURPRISE_VALUES[kind].length));
  return { ...state, bag: [...state.bag, token] };
}

export function returnUnleashedToBag(
  state: ColonyState,
  stalker: NightStalker,
  rng: () => number = Math.random,
  alienRace: GameModeConfig["alienRace"] = DEFAULT_GAME_MODE.alienRace,
): ColonyState {
  const nextState = removeUnleashed(state, stalker);
  return nextState === state ? state : addTokenToBag(nextState, stalker, rng, alienRace);
}

export function removeUnleashed(state: ColonyState, stalker: NightStalker): ColonyState {
  const index = state.unleashed.indexOf(stalker);
  if (index === -1) return state;
  return { ...state, unleashed: withoutTokenAt(state.unleashed, index) };
}

export function getBagSummary(bag: readonly (BagToken | BagTokenKind)[]): {
  counts: Record<BagTokenKind, number>;
  nonBlankCount: number;
} {
  const counts = { blank: 0, larva: 0, creeper: 0, adult: 0, breeder: 0, queen: 0 };
  for (const token of bag) counts[typeof token === "string" ? token : token.kind]++;
  return { counts, nonBlankCount: bag.length - counts.blank };
}
