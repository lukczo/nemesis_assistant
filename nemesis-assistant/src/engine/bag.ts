import type { NightStalker } from "../shared-types";

export type BagToken = NightStalker | "blank";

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
  drawnToken: BagToken | undefined;
  effect: "none" | "roll-noise" | "check-nest";
};

export function createInitialBag(playerCount: number): BagToken[] {
  return [
    "blank",
    "larva", "larva", "larva", "larva",
    "creeper",
    "queen",
    ...Array.from({ length: 3 + playerCount }, (): BagToken => "adult"),
  ];
}

function withoutTokenAt<T>(tokens: T[], index: number): T[] {
  return [...tokens.slice(0, index), ...tokens.slice(index + 1)];
}

export function drawForEncounter(state: ColonyState, rng = Math.random): EncounterResult {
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
      unleashed: [...state.unleashed, drawnToken],
    },
    drawnToken,
    isLastBlank: false,
  };
}

export function replenishAfterLastBlank(state: ColonyState): ColonyState {
  return state.bag.length === 1 && state.bag[0] === "blank"
    ? addTokenToBag(state, "adult")
    : state;
}

export function developColony(state: ColonyState, rng = Math.random): ColonyDevelopmentResult {
  if (state.bag.length === 0) {
    return { nextState: state, drawnToken: undefined, effect: "none" };
  }

  const index = Math.floor(rng() * state.bag.length);
  const drawnToken = state.bag[index];

  switch (drawnToken) {
    case "larva":
    case "creeper": {
      const addedToken = drawnToken === "larva" ? "adult" : "breeder";
      const bag: BagToken[] = [...withoutTokenAt(state.bag, index), addedToken];
      return { nextState: { ...state, bag }, drawnToken, effect: "none" };
    }
    case "blank":
      return { nextState: addTokenToBag(state, "adult"), drawnToken, effect: "none" };
    case "adult":
    case "breeder":
      return { nextState: state, drawnToken, effect: "roll-noise" };
    case "queen":
      return { nextState: state, drawnToken, effect: "check-nest" };
  }
}

export function addTokenToBag(state: ColonyState, token: BagToken): ColonyState {
  return { ...state, bag: [...state.bag, token] };
}

export function returnUnleashedToBag(state: ColonyState, stalker: NightStalker): ColonyState {
  const nextState = removeUnleashed(state, stalker);
  return nextState === state ? state : addTokenToBag(nextState, stalker);
}

export function removeUnleashed(state: ColonyState, stalker: NightStalker): ColonyState {
  const index = state.unleashed.indexOf(stalker);
  if (index === -1) return state;
  return { ...state, unleashed: withoutTokenAt(state.unleashed, index) };
}

export function getBagSummary(bag: BagToken[]): {
  counts: Record<BagToken, number>;
  nonBlankCount: number;
} {
  const counts = { blank: 0, larva: 0, creeper: 0, adult: 0, breeder: 0, queen: 0 };
  for (const token of bag) counts[token]++;
  return { counts, nonBlankCount: bag.length - counts.blank };
}
