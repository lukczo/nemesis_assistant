import { ComponentProps } from "react";
import { useGlobalState } from "../../store/game-store";
import { Displayer } from "../displayer";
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
    <div className={cls.container}>
      <div>
        <Displayer>
          {players.map((player) => {
            if (!player) return;

            const portrait = player.character
              ? CHARACTER_IMAGES[player.character]
              : undefined;
            const className = t("characters." + player.character);

            return (
              <Displayer className={cls.summary} key={player.id}>
                <div className={cls.portraitWrapper}>
                  {portrait ? (
                    <img
                      src={portrait}
                      alt={className}
                      className={cls.portrait}
                    />
                  ) : (
                    <div className={cls.portraitPlaceholder} aria-hidden="true">
                      {className.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className={cls.info}>
                  <Paragraph>
                    {t("characters.name")}: {player.name}
                  </Paragraph>
                  <Paragraph>
                    {t("characters.class")}: {className}
                  </Paragraph>
                  <Paragraph>
                    {t("characters.knowledge")}: {player.knowledge}
                  </Paragraph>
                </div>
              </Displayer>
            );
          })}
        </Displayer>
      </div>
    </div>
  );
};

type ParagraphProps = ComponentProps<"p">;

export const Paragraph = (p: ParagraphProps) => {
  return <p className={cls.paragraph}>{p.children}</p>;
};
