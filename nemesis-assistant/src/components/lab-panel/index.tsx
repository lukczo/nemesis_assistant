import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { getUnlockedWeaknessesForPlayer } from "../../engine/lab";
import type { ResearchObjectType } from "../../engine/lab";
import type { Player } from "../../engine/players";
import { useGameStore } from "../../store/game-store";
import cls from "./index.module.css";

export const LabPanel = () => {
  const { t } = useTranslation();
  const id = useId();
  const lab = useGameStore((state) => state.lab);
  const alienRace = useGameStore((state) => state.gameMode.alienRace);
  const players = useGameStore((state) => state.players);
  const adjustEggs = useGameStore((state) => state.adjustEggsInNest);
  const setNestDiscovered = useGameStore((state) => state.setNestDiscovered);
  const researchObject = useGameStore((state) => state.researchObject);
  const [researcherId, setResearcherId] = useState("");
  const [objectType, setObjectType] = useState<ResearchObjectType | "">("");
  const [researchResult, setResearchResult] = useState<boolean>();
  const activePlayers = players.filter((player): player is Player => player !== undefined);
  const researcher = activePlayers.find((player) => String(player.id) === researcherId);
  const playerName = (player: Player) => player.name || t("css.player", { number: player.id + 1 });
  const access = activePlayers.map((player) => ({
    player,
    unlocked: getUnlockedWeaknessesForPlayer(lab, player, alienRace),
  }));

  useEffect(() => useGameStore.subscribe((state, previous) => {
    if (state.history.length < previous.history.length) setResearchResult(undefined);
  }), []);

  return (
    <div className={cls.panel}>
      <section className={cls.nest} aria-labelledby={`${id}-eggs`}>
        <div className={cls.eggs}>
          <h3 id={`${id}-eggs`}>{t("lab.eggsInNest")}</h3>
          <div className={cls.counter}>
            <button type="button" disabled={lab.eggsInNest === 0} onClick={() => adjustEggs(-1)} aria-label={t("lab.removeEgg") ?? undefined}>
              −
            </button>
            <output aria-labelledby={`${id}-eggs`}>{lab.eggsInNest}</output>
            <button type="button" onClick={() => adjustEggs(1)} aria-label={t("lab.addEgg") ?? undefined}>
              +
            </button>
          </div>
        </div>
        <label className={cls.switch}>
          <input
            type="checkbox"
            role="switch"
            checked={lab.nestDiscovered}
            onChange={(event) => setNestDiscovered(event.currentTarget.checked)}
          />
          {t("lab.nestDiscovered")}
        </label>
      </section>
      <section className={cls.weaknesses} aria-labelledby={`${id}-weaknesses`}>
        <h3 id={`${id}-weaknesses`}>{t("lab.weaknesses")}</h3>
        <ul className={cls.cards}>
          {lab.weaknesses.map((slot) => {
            const names = access.filter(({ unlocked }) => unlocked.includes(slot)).map(({ player }) => playerName(player));
            return (
              <li key={slot.slotIndex} className={cls.card} data-discovered={slot.discovered}>
                <h4>{t(slot.labelKey)}</h4>
                <p className={cls.state}>{t(slot.discovered ? "lab.revealed" : "lab.hidden")}</p>
                {alienRace === "nightstalkers" && <p>{t("lab.requiredKnowledge", { level: slot.requiredKnowledge })}</p>}
                <p>{names.length ? t("lab.eligiblePlayers", {
                  players: names.join(", "),
                  interpolation: { escapeValue: false },
                }) : t("lab.noEligiblePlayers")}</p>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={cls.research} aria-labelledby={`${id}-research`}>
        <h3 id={`${id}-research`}>{t("lab.researchTitle")}</h3>
        <form
          className={cls.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (!researcher || !objectType) return;
            const result = researchObject(researcher.id, objectType);
            if (result.discardObject) {
              setResearchResult(result.newlyDiscoveredWeakness);
              setObjectType("");
            }
          }}
        >
          <label>
            {t("lab.researcher")}
            <select value={researcherId} onChange={(event) => setResearcherId(event.currentTarget.value)}>
              <option value="">{t("lab.chooseResearcher")}</option>
              {activePlayers.map((player) => <option key={player.id} value={player.id}>{playerName(player)}</option>)}
            </select>
          </label>
          <label>
            {t("lab.researchObject")}
            <select
              value={objectType}
              onChange={(event) => setObjectType(event.currentTarget.value as ResearchObjectType | "")}
            >
              <option value="">{t("lab.chooseObject")}</option>
              {lab.weaknesses.map(({ objectType }) => (
                <option key={objectType} value={objectType}>{t(`lab.objects.${objectType}`)}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={cls.primary} disabled={!researcher || !objectType}>{t("lab.researchAction")}</button>
        </form>
        {objectType === "egg" && <p className={cls.note}>{t("lab.eggPickupHint")}</p>}
        <div role="status" aria-atomic="true">
          {researchResult !== undefined && (
            <p className={cls.result}>{t(researchResult ? "lab.researchedAndRevealed" : "lab.researched")} {t("lab.discardObject")}</p>
          )}
        </div>
      </section>
    </div>
  );
};
