import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EndGameReason } from "../../engine/timers";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import cls from "./index.module.css";

const reasons = ["time_expired", "alarm_procedure", "base_destroyed"] as const satisfies readonly EndGameReason[];

export const ManualEndGame = () => {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [reason, setReason] = useState<EndGameReason | "">("");
  const endGame = useGameStore((state) => state.endGameManually);

  return (
    <>
      <Button type="button" onClick={() => {
        setReason("");
        dialog.current?.showModal();
      }}>{t("endgame.manual.open")}</Button>
      <dialog ref={dialog} className={cls.dialog} aria-labelledby={titleId}>
        <form className={cls.form} onSubmit={(event) => {
          event.preventDefault();
          if (!reason) return;
          dialog.current?.close();
          endGame(reason);
        }}>
          <h2 id={titleId}>{t("endgame.manual.open")}</h2>
          <p>{t("endgame.manual.confirmation")}</p>
          <label>
            {t("endgame.manual.reason")}
            <select required value={reason} onChange={(event) => setReason(event.currentTarget.value as EndGameReason | "")}>
              <option value="">{t("endgame.manual.chooseReason")}</option>
              {reasons.map((value) => <option key={value} value={value}>{t(`endgame.manual.reasons.${value}`)}</option>)}
            </select>
          </label>
          <div className={cls.actions}>
            <Button type="button" onClick={() => dialog.current?.close()}>{t("endgame.manual.cancel")}</Button>
            <Button type="submit" disabled={!reason}>{t("endgame.manual.confirm")}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
};
