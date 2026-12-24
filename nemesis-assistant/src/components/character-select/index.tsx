import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { CHARACTER_CONFIG, getAvailableCharacters } from "../../engine/players";
import type { CharacterClasses, Player } from "../../engine/players";
import { useGameStore } from "../../store/game-store";
import { CHARACTER_IMAGES } from "../character-artwork";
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
  const portrait = character ? CHARACTER_IMAGES[character] : undefined;
  const headingId = `player-slot-${slotIndex}`;

  return (
    <form
      className={clsx(cls.card, !player && cls.empty, character && cls[character])}
      aria-labelledby={headingId}
      onSubmit={(event) => event.preventDefault()}
    >
      <header className={cls.header}>
        <div className={cls.portrait} aria-hidden="true">
          {portrait ? <img src={portrait} alt="" /> : <span>{player ? slotIndex + 1 : "+"}</span>}
        </div>
        <h2 id={headingId}>
          {player ? t("add_players.slot", { number: slotIndex + 1 }) : t("add_players.add_player")}
        </h2>
      </header>
      <label className={cls.field}>
        {t("characters.name")}
        <input
          type="text"
          autoComplete="off"
          value={player?.name ?? ""}
          onChange={(event) => upsertPlayer(slotIndex, { name: event.currentTarget.value })}
        />
      </label>
      <label className={cls.field}>
        {t("characters.class")}
        <select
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
      </label>
      {config && (
        <dl className={cls.conditions}>
          <div>
            <dt>{t("add_players.starting_room")}</dt>
            <dd>{t(`add_players.starting_rooms.${config.startingRoom}`)}</dd>
          </div>
          <div>
            <dt>{t("add_players.starting_knowledge")}</dt>
            <dd>{config.startingKnowledge}</dd>
          </div>
        </dl>
      )}
      {player && (
        <button className={cls.remove} type="button" onClick={() => removePlayer(slotIndex)}>
          {t("add_players.remove_player")}
        </button>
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
