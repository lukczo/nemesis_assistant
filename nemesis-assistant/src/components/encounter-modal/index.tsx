import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import type { EncounterResolution } from "../../engine/encounter";
import { POWER_ZONE_IDS } from "../../engine/power";
import type { PowerZoneId } from "../../engine/power";
import { useGameStore } from "../../store/game-store";
import { stalkerArtwork } from "../stalker-artwork";
import cls from "./index.module.css";

const handSizes = [0, 1, 2, 3, 4, 5, 6];

export const EncounterModal = ({ nest = false }: { nest?: boolean }) => {
  const { t } = useTranslation();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  const zones = useGameStore((state) => state.power.zones);
  const intruders = useGameStore((state) => state.gameMode.alienRace === "intruders");
  const triggerEncounter = useGameStore((state) => state.triggerEncounter);
  const hasTokens = useGameStore((state) => state.bag.length > 0);
  const [zone, setZone] = useState<PowerZoneId>("S-01");
  const [darknessOverride, setDarknessOverride] = useState<boolean>();
  const [handSize, setHandSize] = useState<number>();
  const [result, setResult] = useState<EncounterResolution>();
  const zoneIsDark = !zones[zone].isActive;
  const isDark = darknessOverride ?? zoneIsDark;
  const formatHand = (size: number) => size === 6 ? t("encounter.sixPlus") : size;

  useEffect(() => {
    if (result) outcome.current?.focus();
  }, [result]);

  const open = () => {
    setZone("S-01");
    setDarknessOverride(undefined);
    setHandSize(undefined);
    setResult(undefined);
    dialog.current?.showModal();
  };

  return (
    <>
      <button
        type="button"
        className={cls.open}
        aria-haspopup="dialog"
        disabled={!hasTokens}
        onClick={open}
      >
        {t(nest ? (intruders ? "encounter.drawIntruder" : "players_stage.draw_stalker") : "encounter.open")}
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className={cls.dialog}
          aria-labelledby={titleId}
          onClick={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onTouchEnd={(event) => event.stopPropagation()}
        >
          <header className={cls.header}>
            <h2 id={titleId}>{t("encounter.title")}</h2>
            <button type="button" onClick={() => dialog.current?.close()}>{t("colony.close")}</button>
          </header>
          {result ? (
            <div className={cls.content} ref={outcome} tabIndex={-1} role="status">
              {result.type === "stalker" && (
                <>
                  <div className={cls.stalker}>
                    {!intruders && <img src={stalkerArtwork[result.token.kind]} alt="" />}
                    <div>
                      <h3>{t(intruders && result.token.kind === "adult" ? "gameMode.adultIntruder" : `stalkers.${result.token.kind}`)}</h3>
                      <p>{t(intruders ? "encounter.placeIntruder" : "encounter.placeStalker")}</p>
                    </div>
                  </div>
                  {!intruders && <p>{t(result.isDark ? "encounter.lowerValue" : "encounter.upperValue")}</p>}
                  <p className={cls.comparison}>{t("encounter.comparison", {
                    cards: formatHand(result.handSize),
                    threshold: result.threshold,
                  })}</p>
                  <p className={clsx(cls.banner, result.surpriseAttack ? cls.attack : cls.safe)}>
                    {t(result.surpriseAttack ? "encounter.attack" : "encounter.safe")}
                  </p>
                  {result.surpriseAttack && <p>{t(intruders ? "encounter.intruderAttackCard" : "encounter.attackCard")}</p>}
                  {result.surpriseAttack && !intruders && result.isDark && <p>{t("eventPhase.attacks.darkness")}</p>}
                </>
              )}
              {result.type === "blank" && (
                <>
                  <h3>{t("eventPhase.colony.blank")}</h3>
                  <p>{t("encounter.blankNoise")}</p>
                  {result.addedAdultOnLastBlank && <p>{t(intruders ? "encounter.intruderAdultAdded" : "encounter.adultAdded")}</p>}
                </>
              )}
              {result.type === "empty" && <p>{t("colony.empty_bag")}</p>}
            </div>
          ) : (
            <form
              className={cls.content}
              onSubmit={(event) => {
                event.preventDefault();
                if (handSize !== undefined && hasTokens) {
                  setResult(triggerEncounter({ isDark: !intruders && isDark, handSize }));
                }
              }}
            >
              <p>{t("encounter.removeNoise")}</p>
              {!intruders && <>
                <label className={cls.field}>
                  {t("encounter.zone")}
                  <select
                    value={zone}
                    onChange={(event) => {
                      setZone(event.currentTarget.value as PowerZoneId);
                      setDarknessOverride(undefined);
                    }}
                  >
                    {POWER_ZONE_IDS.map((zoneId) => (
                      <option key={zoneId} value={zoneId}>
                        {t(`powerZones.${zoneId}.name`)} · {t(zones[zoneId].isActive ? "encounter.light" : "encounter.dark")}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={cls.lighting}>
                  <label className={cls.switch}>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={isDark}
                      onChange={(event) => setDarknessOverride(event.currentTarget.checked)}
                    />
                    {t("encounter.inDarkness")}
                  </label>
                  {darknessOverride !== undefined && (
                    <button type="button" onClick={() => setDarknessOverride(undefined)}>{t("encounter.useZone")}</button>
                  )}
                </div>
              </>}
              <fieldset className={cls.handField}>
                <legend>{t("encounter.handSize")}</legend>
                <div className={cls.handSizes}>
                  {handSizes.map((size) => (
                    <button
                      type="button"
                      key={size}
                      aria-pressed={handSize === size}
                      onClick={() => setHandSize(size)}
                    >
                      {formatHand(size)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <button type="submit" className={cls.primary} disabled={handSize === undefined || !hasTokens}>
                {t("encounter.resolve")}
              </button>
            </form>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
};
