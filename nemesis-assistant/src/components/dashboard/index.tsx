import { useGameStore } from "../../store/game-store";
import cls from "./index.module.css";
import { useTranslation } from "react-i18next";
import { CHARACTER_IMAGES } from "../character-artwork";

export const Dashboard = () => {
  const players = useGameStore((state) => state.players);
  const adjustKnowledge = useGameStore((state) => state.adjustPlayerKnowledge);
  const activateArchives = useGameStore((state) => state.activateArchivesKnowledge);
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
            </div>
            <div className={cls.knowledge}>
              <div className={cls.counter}>
                <output aria-label={t("characters.knowledge") ?? undefined}>
                  {t("characters.knowledge")} <strong>{player.knowledge}</strong>
                </output>
                <button
                  type="button"
                  disabled={player.knowledge === 0}
                  aria-label={t("lab.removeKnowledge") ?? undefined}
                  onClick={() => adjustKnowledge(player.id, -1)}
                >
                  −1
                </button>
                <button type="button" aria-label={t("lab.addKnowledge") ?? undefined} onClick={() => adjustKnowledge(player.id, 1)}>
                  +1
                </button>
              </div>
              <div className={cls.archive}>
                <button
                  type="button"
                  disabled={player.knowledgeTokenActive}
                  onClick={() => activateArchives(player.id)}
                >
                  {t("lab.archivesAction")}
                </button>
                <span role="status">{player.knowledgeTokenActive && t("lab.knowledgeTokenActive")}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};
