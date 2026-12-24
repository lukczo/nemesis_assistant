type CharacterConfig = {
  startingKnowledge: number;
  group: "survivor" | "employee";
  startingRoom: "isolation" | "storage";
};

export const CHARACTER_CONFIG = {
  survivor: { startingKnowledge: 3, group: "survivor", startingRoom: "isolation" },
  astrobiologist: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
  cleaner: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
  rabbit: { startingKnowledge: 3, group: "survivor", startingRoom: "isolation" },
  watchman: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
  hacker: { startingKnowledge: 0, group: "employee", startingRoom: "storage" },
} as const satisfies Record<string, CharacterConfig>;

export type CharacterClasses = keyof typeof CHARACTER_CONFIG;

export const PLAYER_STATUSES = ["active", "dead", "isolation", "bunker", "css"] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export type Player = {
  id: number;
  name?: string;
  character?: CharacterClasses;
  knowledge: number;
  knowledgeTokenActive: boolean;
  status: PlayerStatus;
};

export type PlayersSelection = readonly [
  Player | undefined,
  Player | undefined,
  Player | undefined,
  Player | undefined,
  Player | undefined,
];

export type PlayerSetupData = Pick<Player, "name" | "character">;

export type AutoDocConfirmation = {
  corpsePlayerIds: readonly number[];
  medbayOperational: boolean;
};

export function revivePlayersWithAutoDoc(
  players: PlayersSelection,
  cooperative: boolean,
  confirmation: AutoDocConfirmation,
): PlayersSelection {
  if (!cooperative || !confirmation.medbayOperational) return players;

  const revived: [...PlayersSelection] = [...players];
  players.forEach((player, index) => {
    if (player?.status === "dead" && confirmation.corpsePlayerIds.includes(player.id)) {
      revived[index] = { ...player, status: "active" };
    }
  });
  return revived.some((player, index) => player !== players[index]) ? revived : players;
}

type PlayerValidationError =
  | "player_count"
  | "name_required"
  | "character_required"
  | "duplicate_character";

const characterClasses = Object.keys(CHARACTER_CONFIG) as CharacterClasses[];

export function getAvailableCharacters(players: readonly (Player | undefined)[]): CharacterClasses[] {
  const taken = new Set(players.map((player) => player?.character));
  return characterClasses.filter((character) => !taken.has(character));
}

export function upsertPlayer(
  players: PlayersSelection,
  slotIndex: number,
  data: PlayerSetupData,
): PlayersSelection {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= players.length) return players;

  const current = players[slotIndex];
  const { name, character } = { ...current, ...data };
  if (current && name === current.name && character === current.character) return players;

  const changedCharacter = character !== current?.character;
  if (changedCharacter && character && !getAvailableCharacters(players).includes(character)) {
    return players;
  }

  const config = character ? CHARACTER_CONFIG[character] : undefined;
  const updated: [...PlayersSelection] = [...players];
  updated[slotIndex] = {
    id: slotIndex,
    name,
    character,
    knowledge: changedCharacter ? config?.startingKnowledge ?? 0 : current?.knowledge ?? 0,
    knowledgeTokenActive: current?.knowledgeTokenActive ?? false,
    status: current?.status ?? "active",
  };
  return updated;
}

export function removePlayer(players: PlayersSelection, slotIndex: number): PlayersSelection {
  if (!Number.isInteger(slotIndex) || !players[slotIndex]) return players;

  const updated: [...PlayersSelection] = [...players];
  updated[slotIndex] = undefined;
  return updated;
}

export function validatePlayersForStart(players: readonly (Player | undefined)[]): {
  valid: boolean;
  errors: PlayerValidationError[];
} {
  const selected = players.filter((player): player is Player => Boolean(player));
  const errors = new Set<PlayerValidationError>();
  const taken = new Set<CharacterClasses>();

  if (selected.length < 1 || selected.length > 5) errors.add("player_count");

  for (const { name, character } of selected) {
    if (!name?.trim()) errors.add("name_required");
    if (!character || !characterClasses.includes(character)) {
      errors.add("character_required");
      continue;
    }
    if (taken.has(character)) errors.add("duplicate_character");
    taken.add(character);
  }

  return { valid: errors.size === 0, errors: [...errors] };
}
