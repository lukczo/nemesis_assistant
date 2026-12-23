import { useGlobalState } from "../../store/game-store";
import cls from "./index.module.css";
import { useTranslation } from "react-i18next";
import { CharacterClasses } from "../../engine/players";
import janitorImg from "../../assets/characters/Janitor.webp";
import sentinelImg from "../../assets/characters/Sentinel.webp";
import survivorImg from "../../assets/characters/Survivor.webp";
import xenobiologistImg from "../../assets/characters/Xenobiologist.webp";
import labRatImg from "../../assets/characters/Lab-Rat.webp";

const CHARACTER_IMAGES: Partial<Record<CharacterClasses, string>> = {
  cleaner: janitorImg,
  watchman: sentinelImg,
  survivor: survivorImg,
  astrobiologist: xenobiologistImg,
  rabbit: labRatImg,
};

export const Dashboard = () => {
  const [players] = useGlobalState("players");
  const { t } = useTranslation();

  return (
    <ul className={cls.container}>
      {players.map((player) => {
        if (!player) return null;

        const portrait = player.character
          ? CHARACTER_IMAGES[player.character]
          : undefined;
        const className = t("characters." + player.character);

        return (
          <li className={cls.summary} key={player.id}>
            <div className={cls.portraitWrapper}>
              {portrait ? (
                <img src={portrait} alt="" className={cls.portrait} />
              ) : (
                <span className={cls.portraitPlaceholder} aria-hidden="true">
                  {className.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className={cls.info}>
              <p>{t("characters.name")}: {player.name}</p>
              <p>{t("characters.class")}: {className}</p>
              <p>{t("characters.knowledge")}: {player.knowledge}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
};
