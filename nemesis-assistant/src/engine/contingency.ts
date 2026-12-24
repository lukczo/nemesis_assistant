// Each key identifies a physical token. The two Signal and Knowledge copies share effects.
// Match the printed Contingency Reference card here and in i18n "contingency.plans"
// if the token names, icons or wording need to match a specific printing 1:1.
export const CONTINGENCY_PLANS = {
  "save-all": "save-all",
  "kill-isolation": "kill-isolation",
  "kill-css": "kill-css",
  "signal-1": "signal",
  "signal-2": "signal",
  "knowledge-1": "knowledge",
  "knowledge-2": "knowledge",
} as const;

export type ContingencyPlanId = keyof typeof CONTINGENCY_PLANS;

export type ContingencyState = {
  activePlan: ContingencyPlanId;
  playerPlans: Record<number, ContingencyPlanId[]>;
  neutralPool: ContingencyPlanId[];
  revealedNeutralPlans?: ContingencyPlanId[];
  activePlanRevealed: boolean;
};

export function createInitialContingencyState(
  playerIds: number[],
  rng: () => number = Math.random,
  cooperative = false,
): ContingencyState {
  const shuffled = Object.keys(CONTINGENCY_PLANS) as ContingencyPlanId[];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  if (cooperative) {
    const [activePlan, ...neutralPool] = shuffled;
    return {
      activePlan,
      playerPlans: {},
      neutralPool,
      revealedNeutralPlans: neutralPool.slice(0, 1),
      activePlanRevealed: false,
    };
  }

  const tokensPerPlayer = playerIds.length === 2 ? 2 : 1;
  const playerPlans = Object.fromEntries(playerIds.map((playerId, index) => {
    const start = 1 + index * tokensPerPlayer;
    return [playerId, shuffled.slice(start, start + tokensPerPlayer)];
  }));
  return {
    activePlan: shuffled[0],
    playerPlans,
    neutralPool: shuffled.slice(1 + playerIds.length * tokensPerPlayer),
    activePlanRevealed: false,
  };
}

export function takePlanFromNeutralPool(
  state: ContingencyState,
  playerId: number,
  rng: () => number = Math.random,
): ContingencyState {
  const { playerPlans, neutralPool, revealedNeutralPlans } = state;
  if (revealedNeutralPlans) {
    const hiddenPlans = neutralPool.filter((plan) => !revealedNeutralPlans.includes(plan));
    if (!hiddenPlans.length) return state;
    const plan = hiddenPlans[Math.floor(rng() * hiddenPlans.length)];
    return { ...state, revealedNeutralPlans: [...revealedNeutralPlans, plan] };
  }
  if (neutralPool.length === 0 || !playerPlans[playerId]) return state;

  const index = Math.floor(rng() * neutralPool.length);
  return {
    ...state,
    playerPlans: { ...playerPlans, [playerId]: [...playerPlans[playerId], neutralPool[index]] },
    neutralPool: neutralPool.filter((_, position) => position !== index),
  };
}

export function returnPlayerPlansToNeutral(state: ContingencyState, playerId: number): ContingencyState {
  const plans = state.playerPlans[playerId];
  if (!plans?.length) return state;

  return {
    ...state,
    playerPlans: { ...state.playerPlans, [playerId]: [] },
    neutralPool: [...state.neutralPool, ...plans],
  };
}

export function revealActivePlan(state: ContingencyState): ContingencyState {
  return state.activePlanRevealed ? state : { ...state, activePlanRevealed: true };
}
