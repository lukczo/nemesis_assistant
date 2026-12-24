export type GameModeConfig = {
  cooperative: boolean;
  alienRace: "nightstalkers" | "intruders";
  boardSide: "standard" | "mars-surface";
};

export const DEFAULT_GAME_MODE: Readonly<GameModeConfig> = Object.freeze({
  cooperative: false,
  alienRace: "nightstalkers",
  boardSide: "standard",
});

// Physical face counts: https://github.com/metapone/Nemesis-Lockdown-Data#1-d12-surface-die
export const MARS_SURFACE_DIE_FACES = [1, 2, 3, 4, 1, 2, 3, 4, "silence", "danger", "surface", "surface"] as const;

export function rollMarsSurfaceDie(rng: () => number = Math.random): number {
  return Math.floor(rng() * MARS_SURFACE_DIE_FACES.length) + 1;
}
