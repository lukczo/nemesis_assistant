import { useState } from "react";
import { useTranslation } from "react-i18next";
import { selectAlienAttackTarget } from "../../engine/encounter";
import type { Player, PlayersSelection } from "../../engine/players";
import cls from "./index.module.css";

export const AttackTarget = ({ players }: { players: PlayersSelection }) => {
  const { t } = useTranslation();
  const [firstPlayerId, setFirstPlayerId] = useState<number>();
  const [hands, setHands] = useState<Partial<Record<number, number>>>({});
  const seated = players.filter((player): player is Player => player !== undefined);
  const firstSeat = seated.findIndex((player) => player.id === firstPlayerId);
  const target = firstSeat < 0 ? undefined : selectAlienAttackTarget(seated.flatMap(({ id }, seat) => {
    const handSize = hands[id];
    if (handSize === undefined) return [];
    const turnOrder = (seat - firstSeat + seated.length) % seated.length;
    return [{ playerId: id, handSize, turnOrder }];
  }));
  const playerName = (id: number) => players.find((player) => player?.id === id)?.name || t("css.player", { number: id + 1 });

  if (!seated.length) return null;

  return (
    <details className={cls.targetHelper}>
      <summary>{t("eventPhase.attacks.helper")}</summary>
      <div className={cls.targetFields}>
        <p>{t("eventPhase.attacks.candidates")}</p>
        <label className={cls.targetField}>
          {t("eventPhase.attacks.firstPlayer")}
          <select
            value={firstPlayerId ?? ""}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setFirstPlayerId(value === "" ? undefined : Number(value));
            }}
          >
            <option value="">{t("eventPhase.attacks.chooseFirstPlayer")}</option>
            {seated.map(({ id }) => <option key={id} value={id}>{playerName(id)}</option>)}
          </select>
        </label>
        {seated.map(({ id }) => (
          <label key={id} className={cls.targetField}>
            {playerName(id)}
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder={t("eventPhase.attacks.outsideRoom") ?? undefined}
              value={hands[id] ?? ""}
              onChange={(event) => {
                const { valueAsNumber } = event.currentTarget;
                if (Number.isNaN(valueAsNumber) || (Number.isInteger(valueAsNumber) && valueAsNumber >= 0)) {
                  setHands((previous) => ({
                    ...previous,
                    [id]: Number.isNaN(valueAsNumber) ? undefined : valueAsNumber,
                  }));
                }
              }}
            />
          </label>
        ))}
        <div role="status">
          {target && (
            <p className={cls.result}>{t("eventPhase.attacks.selected", {
              player: playerName(target.playerId),
              cards: target.handSize,
              interpolation: { escapeValue: false },
            })}</p>
          )}
        </div>
      </div>
    </details>
  );
};
