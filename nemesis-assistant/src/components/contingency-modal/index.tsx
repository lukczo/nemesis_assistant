import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import { CONTINGENCY_PLANS } from "../../engine/contingency";
import type { ContingencyPlanId } from "../../engine/contingency";
import { PLAYER_STATUSES } from "../../engine/players";
import type { Player, PlayerStatus } from "../../engine/players";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import cls from "./index.module.css";

type Preview = {
  recipient: string;
  plans: ContingencyPlanId[];
  revealed: boolean;
};

const PlanDetails = ({ plan }: { plan: ContingencyPlanId }) => {
  const { t } = useTranslation();
  const key = `contingency.plans.${CONTINGENCY_PLANS[plan]}`;
  return (
    <>
      <strong>{t(`${key}.name`)}</strong>
      <p>{t(`${key}.description`)}</p>
    </>
  );
};

export const ActiveContingency = () => {
  const { t } = useTranslation();
  const { activePlan, activePlanRevealed } = useGameStore((state) => state.contingency);
  const revealActivePlan = useGameStore((state) => state.revealActivePlan);

  return (
    <div className={cls.activePlan}>
      {activePlanRevealed ? (
        <div role="status"><PlanDetails plan={activePlan} /></div>
      ) : <Button type="button" onClick={revealActivePlan}>{t("contingency.revealActive")}</Button>}
    </div>
  );
};

export const ContingencyModal = () => {
  const { t } = useTranslation();
  const playerSlots = useGameStore((state) => state.players);
  const { playerPlans, neutralPool, revealedNeutralPlans } = useGameStore((state) => state.contingency);
  const cooperative = useGameStore((state) => state.gameMode.cooperative);
  const phase = useGameStore((state) => state.round.phase);
  const setPlayerStatus = useGameStore((state) => state.setPlayerStatus);
  const takePlan = useGameStore((state) => state.takePlanFromNeutralPool);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [playerId, setPlayerId] = useState("");
  const [neutralPosition, setNeutralPosition] = useState("");
  const [preview, setPreview] = useState<Preview>();

  const players = playerSlots.filter((player): player is Player => Boolean(player));
  const selectedPlayer = players.find((player) => player.status !== "dead" &&
    (String(player.id) === playerId || players.length === 1));
  const ownPlans = selectedPlayer ? playerPlans[selectedPlayer.id] ?? [] : [];
  const neutralPlan = neutralPosition === "" ? undefined : neutralPool[Number(neutralPosition)];
  const canUseRoomActions = phase === "player-phase" && selectedPlayer?.status === "active";
  const nameOf = ({ id, name }: Player) => name || (t("css.player", { number: id + 1 }) ?? String(id + 1));
  const beginPreview = (recipient: Player, plans: ContingencyPlanId[]) => {
    setPreview({ recipient: nameOf(recipient), plans, revealed: false });
  };
  const reset = () => {
    setPreview(undefined);
    setPlayerId("");
    setNeutralPosition("");
  };
  const close = () => {
    reset();
    dialog.current?.close();
  };

  useEffect(() => {
    if (!preview) return;
    heading.current?.focus();
    const hideOnBackground = () => {
      if (document.visibilityState === "hidden") {
        setPreview(undefined);
        dialog.current?.close();
      }
    };
    document.addEventListener("visibilitychange", hideOnBackground);
    return () => document.removeEventListener("visibilitychange", hideOnBackground);
  }, [preview]);

  return (
    <>
      <Button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {t("contingency.title")}
      </Button>
      {createPortal(
        <dialog
          ref={dialog}
          className={clsx(cls.dialog, preview && cls.private)}
          aria-labelledby={titleId}
          onClose={reset}
          onCancel={reset}
        >
          <div className={cls.content}>
            <h2 id={titleId} ref={heading} tabIndex={-1}>
              {t(preview ? (preview.revealed ? "contingency.privateTitle" : "contingency.handoffTitle") : "contingency.title")}
            </h2>
            {preview ? (
              <>
                {preview.revealed ? (
                  <ul className={cls.plans}>
                    {preview.plans.map((plan) => (
                      <li key={plan}><PlanDetails plan={plan} /></li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <p>{t("contingency.handoff", { player: preview.recipient })}</p>
                    <button type="button" className={cls.reveal} onClick={() => setPreview({ ...preview, revealed: true })}>
                      {t("contingency.tapToReveal")}
                    </button>
                  </>
                )}
                <button type="button" className={cls.close} onClick={close}>{t("contingency.hideAndClose")}</button>
              </>
            ) : (
              <>
                <div className={cls.locked}>
                  <strong>{t("contingency.activePlan")}</strong>
                  <p>{t("contingency.secretUntilEnd")}</p>
                </div>
                <div>
                  <label className={cls.field}>
                    {t("contingency.viewer")}
                    <select value={selectedPlayer?.id ?? ""} onChange={(event) => setPlayerId(event.currentTarget.value)}>
                      <option value="">{t("lab.chooseResearcher")}</option>
                      {players.filter(({ status }) => status !== "dead").map((player) => (
                        <option key={player.id} value={player.id}>{nameOf(player)}</option>
                      ))}
                    </select>
                  </label>
                  {!cooperative && <button type="button" disabled={!selectedPlayer || !ownPlans.length} onClick={() => {
                    if (selectedPlayer) beginPreview(selectedPlayer, ownPlans);
                  }}>{t("contingency.peekOwn")}</button>}
                </div>
                <ul className={cls.players}>
                  {players.map((player) => {
                    const plans = playerPlans[player.id] ?? [];
                    const otherPlayer = selectedPlayer && selectedPlayer.id !== player.id;
                    return (
                      <li key={player.id}>
                        <div>
                          <strong>{nameOf(player)}</strong>
                          {!cooperative && <p>{t("contingency.tokenCount", { count: plans.length })}</p>}
                        </div>
                        <label className={cls.field}>
                          {t("contingency.statusLabel", { player: nameOf(player) })}
                          <select
                            value={player.status}
                            disabled={cooperative && player.status === "dead"}
                            onChange={(event) => setPlayerStatus(player.id, event.currentTarget.value as PlayerStatus)}
                          >
                            {PLAYER_STATUSES.map((status) => (
                              <option key={status} value={status}>{t(`contingency.statuses.${status}`)}</option>
                            ))}
                          </select>
                        </label>
                        {!cooperative && canUseRoomActions && otherPlayer && (
                          <button type="button" disabled={!plans.length} onClick={() => beginPreview(selectedPlayer, plans)}>
                            {t("contingency.peekPlayer", { player: nameOf(player) })}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className={cls.neutral}>
                  <h3>{t("contingency.neutralPool")}</h3>
                  <p>{t("contingency.tokenCount", { count: neutralPool.length })}</p>
                  {cooperative && (
                    <div aria-live="polite">
                      <h4>{t("contingency.publicPlans")}</h4>
                      <ul className={cls.plans}>
                        {revealedNeutralPlans?.map((plan) => <li key={plan}><PlanDetails plan={plan} /></li>)}
                      </ul>
                    </div>
                  )}
                  {!cooperative && <>
                    <label className={cls.field}>
                      {t("contingency.neutralSlot")}
                      <select
                        disabled={!canUseRoomActions || !neutralPool.length}
                        value={neutralPlan ? neutralPosition : ""}
                        onChange={(event) => setNeutralPosition(event.currentTarget.value)}
                      >
                        <option value="">{t("contingency.chooseSlot")}</option>
                        {neutralPool.map((_, index) => (
                          <option key={index} value={index}>{t("contingency.slot", { number: index + 1 })}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" disabled={!canUseRoomActions || !neutralPlan}
                      onClick={() => {
                        if (selectedPlayer && neutralPlan) beginPreview(selectedPlayer, [neutralPlan]);
                      }}>
                      {t("contingency.peekNeutral")}
                    </button>
                  </>}
                  <button type="button" disabled={!canUseRoomActions || neutralPool.length === (revealedNeutralPlans?.length ?? 0)} onClick={() => {
                    if (!selectedPlayer) return;
                    const plan = takePlan(selectedPlayer.id);
                    if (plan && !cooperative) beginPreview(selectedPlayer, [plan]);
                  }}>{t(cooperative ? "contingency.revealNeutral" : "contingency.takeNeutral")}</button>
                </div>
                <button type="button" className={cls.close} onClick={close}>{t("colony.close")}</button>
              </>
            )}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
};
