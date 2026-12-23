import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { CHARACTER_CONFIG, getAvailableCharacters } from "../../engine/players";
import type { CharacterClasses, Player } from "../../engine/players";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import cls from "./index.module.css";

type CharacterSelectProps = {
  slotIndex: number;
  player?: Player;
  availableCharacters: CharacterClasses[];
};

function CharacterSelect({ slotIndex, player, availableCharacters }: CharacterSelectProps) {
  const { t } = useTranslation();
  const upsertPlayer = useGameStore((state) => state.upsertPlayer);
  const removePlayer = useGameStore((state) => state.removePlayer);
  const character = player?.character;
  const config = character ? CHARACTER_CONFIG[character] : undefined;
  const options = character ? [character, ...availableCharacters] : availableCharacters;
  const nameLabel = t("enter_player_name") ?? undefined;

  return (
    <form
      className={clsx(cls["character-tile"], character && cls[character])}
      onSubmit={(event) => event.preventDefault()}
    >
      <label>
        <input
          className={cls.input}
          type="text"
          aria-label={nameLabel}
          placeholder={nameLabel}
          value={player?.name ?? ""}
          onChange={(event) => upsertPlayer(slotIndex, { name: event.currentTarget.value })}
        />
        <span className={cls.separator} />
      </label>
      <select
        className={cls.select}
        aria-label={t("characters.class") ?? undefined}
        value={character ?? ""}
        onChange={(event) => upsertPlayer(slotIndex, {
          character: event.currentTarget.value as CharacterClasses,
        })}
      >
        <option value="" disabled>{t("add_players.choose_character")}</option>
        {options.map((option) => (
          <option key={option} value={option}>{t(`characters.${option}`)}</option>
        ))}
      </select>
      {config && (
        <p>
          {t("add_players.starting_conditions", {
            room: t(`add_players.starting_rooms.${config.startingRoom}`),
            knowledge: config.startingKnowledge,
          })}
        </p>
      )}
      {player && (
        <Button type="button" onClick={() => removePlayer(slotIndex)}>
          {t("add_players.remove_player")}
        </Button>
      )}
    </form>
  );
}

export function CharacterSelection() {
  const players = useGameStore((state) => state.players);
  const availableCharacters = getAvailableCharacters(players);
  const firstEmptySlot = players.findIndex((player) => !player);

  return (
    <div className={cls.container}>
      {players.map((player, index) => (player || index === firstEmptySlot) && (
        <CharacterSelect
          key={index}
          slotIndex={index}
          player={player}
          availableCharacters={availableCharacters}
        />
      ))}
    </div>
  );
}
