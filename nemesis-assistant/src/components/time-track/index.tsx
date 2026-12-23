import { useId, useState } from "react";
import type { ReactNode } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { TIME_TRACK_CONFIG } from "../../engine/power";
import { getAlarmProcedureSpace } from "../../engine/timers";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import cls from "./index.module.css";

const timeFields = Object.keys(TIME_TRACK_CONFIG).map(Number).sort((a, b) => b - a);

const TimerHelp = ({ title, label, children }: { title: ReactNode; label?: string; children: ReactNode }) => {
  const [expanded, setExpanded] = useState(false);
  const helpId = useId();

  return (
    <>
      <h3>
        <button
          type="button"
          className={cls.helpToggle}
          aria-label={label}
          aria-expanded={expanded}
          aria-controls={helpId}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{title}</span>
          <span className={cls.infoIcon} aria-hidden="true">i</span>
        </button>
      </h3>
      <p className={cls.helpText} id={helpId} hidden={!expanded}>{children}</p>
    </>
  );
};

export const TimeTrack = () => {
  const { t } = useTranslation();
  const id = useId();
  const { timeSpace, selfDestruct, alarmProcedureSpace, mainGateOpen, isolationOpen } =
    useGameStore((state) => state.timers);
  const round = useGameStore((state) => state.round.roundNumber);
  const backupPowerActive = useGameStore((state) => state.power.backupPowerActive);
  const startSelfDestruct = useGameStore((state) => state.startSelfDestruct);
  const abortSelfDestruct = useGameStore((state) => state.abortSelfDestruct);
  const activateAlarmProcedure = useGameStore((state) => state.activateAlarmProcedure);
  const alarmPreview = getAlarmProcedureSpace(timeSpace);
  const doorStatus = (isOpen: boolean) => t(isOpen ? "timeTrack.open" : "timeTrack.closed");

  return (
    <section className={cls.panel} aria-labelledby={`${id}-heading`}>
      <header className={cls.header}>
        <h2 id={`${id}-heading`}>{t("timeTrack.title")}</h2>
        <span className={cls.round}>{t("timeTrack.round", { round })}</span>
      </header>
      <div className={cls.timeInfo}>
        <strong>{t("timeTrack.field", { field: timeSpace })}</strong>
        <span className={clsx(cls.badge, backupPowerActive ? cls.blue : cls.red)}>
          {t(backupPowerActive ? "timeTrack.blue" : "timeTrack.red")}
        </span>
      </div>
      <ol className={cls.track} aria-labelledby={`${id}-heading`}>
        {timeFields.map((field) => (
          <li
            key={field}
            className={clsx(
              TIME_TRACK_CONFIG[field].isWhiteSpace && cls.white,
              field === timeSpace && (backupPowerActive ? cls.blue : cls.red),
            )}
            aria-current={field === timeSpace ? "step" : undefined}
          >
            {field}
            <span className={cls.markers} aria-hidden="true">
              {selfDestruct.status !== "inactive" && selfDestruct.space === field && (
                <span className={clsx(cls.marker, selfDestruct.status === "yellow" ? cls.yellow : cls.red)} />
              )}
              {alarmProcedureSpace === field && <span className={clsx(cls.marker, cls.alarm)} />}
            </span>
          </li>
        ))}
      </ol>
      <div className={cls.timers}>
        <section className={cls.timer}>
          <TimerHelp title={t("timeTrack.selfDestruct")} label={t("timeTrack.selfDestructHelpLabel") ?? undefined}>
            {t("timeTrack.selfDestructHelp")}
          </TimerHelp>
          <p className={selfDestruct.status === "inactive" ? undefined : cls[selfDestruct.status]}>
            {selfDestruct.status === "inactive"
              ? t("timeTrack.inactive")
              : t(`timeTrack.selfDestruct_${selfDestruct.status}`, { field: selfDestruct.space })}
          </p>
          {selfDestruct.status === "inactive" && (
            <Button type="button" onClick={startSelfDestruct}>{t("timeTrack.startSelfDestruct")}</Button>
          )}
          {selfDestruct.status === "yellow" && (
            <Button type="button" onClick={abortSelfDestruct}>{t("timeTrack.abortSelfDestruct")}</Button>
          )}
        </section>
        <section className={cls.timer}>
          <TimerHelp title={t("timeTrack.alarm")} label={t("timeTrack.alarmHelpLabel") ?? undefined}>
            {t("timeTrack.alarmHelp")}
          </TimerHelp>
          <p className={alarmProcedureSpace === null ? undefined : cls.alarm}>
            {alarmProcedureSpace === null
              ? t("timeTrack.alarmPreview", { field: alarmPreview })
              : t("timeTrack.alarmActive", { field: alarmProcedureSpace })}
          </p>
          {alarmProcedureSpace === null && (
            <Button type="button" onClick={activateAlarmProcedure}>{t("timeTrack.activateAlarm")}</Button>
          )}
        </section>
      </div>
      <div className={cls.doors} aria-live="polite">
        <p><span>{t("rooms.main-gate.name")}</span><strong className={mainGateOpen ? cls.open : undefined}>{doorStatus(mainGateOpen)}</strong></p>
        <p><span>{t("rooms.isolation.name")}</span><strong className={isolationOpen ? cls.open : undefined}>{doorStatus(isolationOpen)}</strong></p>
      </div>
    </section>
  );
};
