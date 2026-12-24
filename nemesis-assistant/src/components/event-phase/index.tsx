import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { getPendingCssToken } from "../../engine/css";
import { EVENT_PHASE_ORDER } from "../../engine/round";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import { PowerPanel } from "../power-panel";
import { AttackTarget } from "./attack-target";
import cls from "./index.module.css";

export const EventPhase = () => {
  const { t } = useTranslation();
  const { roundNumber, eventStep: step, eventStepResult: result } = useGameStore((state) => state.round);
  const timeSpace = useGameStore((state) => state.timers.timeSpace);
  const pendingCss = useGameStore((state) => Boolean(getPendingCssToken(state.css, state.timers.timeSpace)));
  const players = useGameStore((state) => state.players);
  const { cooperative, alienRace } = useGameStore((state) => state.gameMode);
  const resolveEventStep = useGameStore((state) => state.resolveEventStep);
  const resolveQueenNest = useGameStore((state) => state.resolveQueenNest);
  const continueEventStep = useGameStore((state) => state.continueEventStep);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [step, result]);

  if (!step) return null;

  const stepIndex = EVENT_PHASE_ORDER.indexOf(step);
  const stepTitle = alienRace === "intruders" && (step === "alien-attacks" || step === "colony-development")
    ? t(`eventPhase.intruders.${step}`) : t(`eventPhase.steps.${step}`);
  const cssResult = result?.step === "css-launch" ? result : null;
  const timeResult = result?.step === "time-track" ? result : null;
  const colonyResult = result?.step === "colony-development" ? result : null;
  const deadPlayers = cooperative ? players.flatMap((player) => player?.status === "dead" ? [player] : []) : [];
  const playerName = (id: number) => players.find((player) => player?.id === id)?.name || t("css.player", { number: id + 1 });

  return (
    <div className={cls.wizard}>
      <section className={cls.panel} aria-labelledby="event-step-heading">
        <div className={cls.header}>
          <span>{t("timeTrack.round", { round: roundNumber })}</span>
          <span>{t("eventPhase.progress", { step: stepIndex + 1, total: EVENT_PHASE_ORDER.length })}</span>
        </div>
        <ol className={cls.steps} aria-label={t("eventPhase.title") ?? undefined}>
          {EVENT_PHASE_ORDER.map((id, index) => (
            <li
              key={id}
              aria-current={id === step ? "step" : undefined}
              aria-label={t(`eventPhase.steps.${id}`) ?? undefined}
              className={index < stepIndex ? cls.completed : undefined}
            >
              {index + 1}
            </li>
          ))}
        </ol>
        <h2 id="event-step-heading" ref={heading} tabIndex={-1}>{stepTitle}</h2>
        {step === "css-launch" && (
          cssResult ? (
            <div className={cls.result} role="status">
              <p>{t(`css.effects.${cssResult.triggeredToken.effect}`)}</p>
              {cssResult.evacuatedIds.length + cssResult.returnedWithHeavyWounds.length > 0 ? (
                <ul className={cls.checklist}>
                  {cssResult.evacuatedIds.map((id) => (
                    <li key={id}>{t("css.evacuated", {
                      player: playerName(id),
                      interpolation: { escapeValue: false },
                    })}</li>
                  ))}
                  {cssResult.returnedWithHeavyWounds.map(({ playerId, podId }) => (
                    <li key={playerId}>{t("css.returnedWounded", {
                      player: playerName(playerId),
                      pod: podId,
                      interpolation: { escapeValue: false },
                    })}</li>
                  ))}
                </ul>
              ) : <p>{t("css.noOccupants")}</p>}
            </div>
          ) : <p>{t(pendingCss ? "css.tokenPresent" : "css.noToken", { field: timeSpace })}</p>
        )}
        {step === "time-track" && (
          timeResult ? (
            <div className={cls.result} role="status">
              <p>{t("eventPhase.timeAdvanced", { field: timeSpace })}</p>
              <ul className={cls.checklist}>
                {timeResult.events.map((event) => {
                  if (event.type === "power_drop") {
                    return <li key={event.type}>{t("eventPhase.powerDrop", { zone: t(`powerZones.${event.droppedZone}.name`), token: event.droppedTokenId })}</li>;
                  }
                  if (event.type === "self_destruct_red") {
                    return <li key={event.type}>{t("eventPhase.selfDestructRed")}</li>;
                  }
                  return null;
                })}
                {timeResult.isolationOpened && <li>{t("eventPhase.isolationOpened")}</li>}
                {timeResult.events.length === 0 && !timeResult.isolationOpened && <li>{t("eventPhase.noTimeEffects")}</li>}
              </ul>
            </div>
          ) : <p>{t("timeTrack.field", { field: timeSpace })}</p>
        )}
        {step === "alien-attacks" && (
          <>
            <ul className={cls.checklist}>
              <li>{t("eventPhase.attacks.target")}</li>
              <li>{t(alienRace === "intruders" ? "eventPhase.attacks.intruderCard" : "eventPhase.attacks.card")}</li>
              {alienRace === "nightstalkers" && <li>{t("eventPhase.attacks.darkness")}</li>}
            </ul>
            <AttackTarget players={players} />
          </>
        )}
        {step === "fire-damage" && <p>{t("eventPhase.fireReminder")}</p>}
        {step === "event-card" && (
          <ol className={cls.instructions}>
            <li>{t("eventPhase.card.movement")}</li>
            <li>{t("eventPhase.card.effect")}</li>
          </ol>
        )}
        {step === "colony-development" && (
          colonyResult ? (
            <div className={cls.result} role="status">
              {colonyResult.drawnToken ? (
                <>
                  <p>{t("eventPhase.colony.drawn", {
                    token: t(colonyResult.drawnToken === "blank" ? "eventPhase.colony.blank" :
                      colonyResult.drawnToken === "adult" && alienRace === "intruders"
                        ? "gameMode.adultIntruder" : `stalkers.${colonyResult.drawnToken}`),
                  })}</p>
                  <p>{t(colonyResult.queenOutcome
                    ? `eventPhase.colony.queen.${colonyResult.queenOutcome}`
                    : alienRace === "intruders" && (colonyResult.drawnToken === "larva" || colonyResult.drawnToken === "blank")
                      ? `eventPhase.intruders.${colonyResult.drawnToken}`
                      : `eventPhase.colony.effects.${colonyResult.drawnToken}`)}</p>
                </>
              ) : <p>{t("colony.empty_bag")}</p>}
            </div>
          ) : <p>{t("eventPhase.colony.reminder")}</p>
        )}
        <div className={cls.actions}>
          {step === "css-launch" && pendingCss && !cssResult ? (
            <Button type="button" onClick={() => resolveEventStep(step)}>{t("css.reveal")}</Button>
          ) : step === "time-track" && !timeResult ? (
            <Button type="button" onClick={() => resolveEventStep(step)}>{t("eventPhase.moveTime")}</Button>
          ) : step === "colony-development" && !colonyResult ? (
            <Button type="button" onClick={() => resolveEventStep(step)}>{t("eventPhase.colony.draw")}</Button>
          ) : colonyResult?.queenOutcome === "check-occupancy" ? (
            <>
              <Button type="button" onClick={() => resolveQueenNest(false)}>{t("eventPhase.colony.queen.empty")}</Button>
              <Button type="button" onClick={() => resolveQueenNest(true)}>{t("eventPhase.colony.queen.occupied")}</Button>
            </>
          ) : step === "colony-development" && deadPlayers.length > 0 ? (
            <form className={cls.autoDoc} onSubmit={(event) => {
              event.preventDefault();
              const confirmed = new FormData(event.currentTarget).getAll("corpse");
              continueEventStep(step, {
                medbayOperational: confirmed.length > 0,
                corpsePlayerIds: confirmed.map(Number),
              });
            }}>
              <fieldset>
                <legend>{t("autoDoc.title")}</legend>
                <p>{t("autoDoc.conditions")}</p>
                {deadPlayers.map(({ id }) => (
                  <label key={id}>
                    <input type="checkbox" name="corpse" value={id} />
                    {playerName(id)}
                  </label>
                ))}
                <p>{t("autoDoc.healing")}</p>
              </fieldset>
              <Button type="submit">{t("eventPhase.startRound", { round: roundNumber + 1 })}</Button>
            </form>
          ) : (
            <Button type="button" onClick={() => continueEventStep(step)}>
              {step === "colony-development"
                ? t("eventPhase.startRound", { round: roundNumber + 1 })
                : t("next")}
            </Button>
          )}
        </div>
      </section>
      {step === "event-card" && <PowerPanel />}
    </div>
  );
};
