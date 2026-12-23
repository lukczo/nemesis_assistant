export const CSS_POD_IDS = ["A", "B", "C"] as const;
export type CssPodId = (typeof CSS_POD_IDS)[number];
export type CssTokenEffect = "launch_a" | "launch_b" | "launch_c" | "launch_all" | "no_launch";
export type CssToken = { id: string; effect: CssTokenEffect; space: number; revealed: boolean };
export type CssState = {
  tokens: CssToken[];
  pods: Record<CssPodId, number | null>;
  evacuatedPlayerIds: number[];
};

// Basic board, rulebook p. 7, setup marker 8. Match each CSS slot to the printed
// time space beside it, from 10 toward 1. Shuffle all seven tokens for six slots.
export const CSS_CONFIG = {
  spaces: [10, 8, 6, 4, 2, 1],
  tokenPool: ["launch_a", "launch_b", "launch_c", "launch_all", "no_launch", "no_launch", "no_launch"],
} as const satisfies { spaces: readonly number[]; tokenPool: readonly CssTokenEffect[] };

const LAUNCH_EFFECTS = { A: "launch_a", B: "launch_b", C: "launch_c" } as const;
const EMPTY_PODS = { A: null, B: null, C: null };

type CssLaunchResult = {
  nextState: CssState;
  triggeredToken: CssToken | null;
  evacuatedIds: number[];
  returnedWithHeavyWoundIds: number[];
};

export function createInitialCssState(rng: () => number = Math.random): CssState {
  const shuffled = CSS_CONFIG.tokenPool.map((effect, index) => ({ id: `css-${index + 1}`, effect }));
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return {
    tokens: CSS_CONFIG.spaces.map((space, index) => ({ ...shuffled[index], space, revealed: false })),
    pods: { ...EMPTY_PODS },
    evacuatedPlayerIds: [],
  };
}

export function canEnterCssPod(css: CssState, timeSpace: number, podId: CssPodId): boolean {
  return css.pods[podId] === null && css.tokens.some(({ space }) => space === timeSpace);
}

export function isCssPlayerEligible(css: CssState, playerId: number): boolean {
  return !Object.values(css.pods).includes(playerId) && !css.evacuatedPlayerIds.includes(playerId);
}

export function enterCssPod(css: CssState, timeSpace: number, podId: CssPodId, playerId: number): CssState {
  if (!canEnterCssPod(css, timeSpace, podId) || !isCssPlayerEligible(css, playerId)) return css;

  return { ...css, pods: { ...css.pods, [podId]: playerId } };
}

export function getPendingCssToken(css: CssState, timeSpace: number): CssToken | undefined {
  return css.tokens.find(({ space, revealed }) => space === timeSpace && !revealed);
}

export function resolveCssLaunch(css: CssState, timeSpace: number): CssLaunchResult {
  const token = getPendingCssToken(css, timeSpace);
  const evacuatedIds: number[] = [];
  const returnedWithHeavyWoundIds: number[] = [];
  if (!token) return { nextState: css, triggeredToken: null, evacuatedIds, returnedWithHeavyWoundIds };

  for (const podId of CSS_POD_IDS) {
    const playerId = css.pods[podId];
    if (playerId === null) continue;

    if (token.effect === "launch_all" || token.effect === LAUNCH_EFFECTS[podId]) {
      evacuatedIds.push(playerId);
    } else {
      returnedWithHeavyWoundIds.push(playerId);
    }
  }

  const triggeredToken = { ...token, revealed: true };
  return {
    nextState: {
      tokens: css.tokens.map((candidate) => candidate === token ? triggeredToken : candidate),
      pods: { ...EMPTY_PODS },
      evacuatedPlayerIds: [...css.evacuatedPlayerIds, ...evacuatedIds],
    },
    triggeredToken,
    evacuatedIds,
    returnedWithHeavyWoundIds,
  };
}

export function canMoveCssToken(css: CssState, tokenId: string, delta: -1 | 1, currentTimeSpace: number): boolean {
  const token = css.tokens.find(({ id }) => id === tokenId);
  if (!token || token.space === currentTimeSpace) return false;

  const targetSpace = token.space + delta;
  return targetSpace >= 1 && targetSpace <= 15 && !css.tokens.some(({ space }) => space === targetSpace);
}

export function moveCssToken(css: CssState, tokenId: string, delta: -1 | 1, currentTimeSpace: number): CssState {
  if (!canMoveCssToken(css, tokenId, delta, currentTimeSpace)) return css;

  return {
    ...css,
    tokens: css.tokens.map((token) => token.id === tokenId ? { ...token, space: token.space + delta } : token),
  };
}
