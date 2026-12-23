export type { CharacterClasses, Player, PlayersSelection } from "./engine/players";

export type GameStage =
  | "start"
  | "setup01"
  | "setup02"
  | "add-players"
  | "players-stage";

export const nightStalkersTypes = [
  "larva",
  "creeper",
  "adult",
  "breeder",
  "queen",
] as const;

export type NightStalker = (typeof nightStalkersTypes)[number];

export type NightStalkerPool = (NightStalker | null)[];
