import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getBackupPowerPlan, POWER_TOKEN_IDS, POWER_ZONE_IDS } from "../../engine/power";
import type { PowerAssignment, PowerToken, PowerZoneId } from "../../engine/power";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import cls from "./index.module.css";

type Editor =
  | { kind: "zone"; zone: PowerZoneId }
  | { kind: "assignment"; assignment: PowerAssignment }
  | { kind: "restored"; resetsTokens: boolean; flippedTimeToken: boolean };

export const PowerPanel = () => {
  const { t } = useTranslation();
  const power = useGameStore((state) => state.power);
  const toggleZonePower = useGameStore((state) => state.toggleZonePower);
  const restoreBackupPower = useGameStore((state) => state.restoreBackupPower);
  const [editor, setEditor] = useState<Editor | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  useEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal();
    if (editor?.kind === "restored") resultHeading.current?.focus();
  }, [editor]);

  const zoneName = (zone: PowerZoneId) => t(`powerZones.${zone}.name`);

  const closeEditor = () => {
    dialog.current?.close();
    setEditor(null);
  };

  const startAssignment = () => {
    const assignment = Object.fromEntries(
      POWER_ZONE_IDS.map((zone) => [zone, power.zones[zone].id]),
    ) as PowerAssignment;
    setEditor({ kind: "assignment", assignment });
  };

  const moveToken = (zone: PowerZoneId, tokenId: PowerToken["id"]) => {
    setEditor((current) => {
      if (current?.kind !== "assignment") return current;
      const { assignment } = current;
      const otherZone = POWER_ZONE_IDS.find((candidate) => assignment[candidate] === tokenId);
      if (!otherZone || zone === otherZone) return current;
      return { kind: "assignment", assignment: { ...assignment, [otherZone]: assignment[zone], [zone]: tokenId } };
    });
  };

  const confirmAssignment = (assignment: PowerAssignment) => {
    const { resetsTokens } = getBackupPowerPlan(power);
    restoreBackupPower(assignment);
    setEditor({ kind: "restored", resetsTokens, flippedTimeToken: !power.backupPowerActive });
  };

  return (
    <section className={cls.panel} aria-labelledby={`${id}-heading`}>
      <header className={cls.header}>
        <h2 id={`${id}-heading`}>{t("powerPanel.title")}</h2>
        <Button type="button" aria-haspopup="dialog" onClick={startAssignment}>{t("powerPanel.restore")}</Button>
      </header>
      <ul className={cls.zones}>
        {POWER_ZONE_IDS.map((zone) => {
          const { id: tokenId, isActive } = power.zones[zone];
          return (
            <li key={zone}>
              <button
                type="button"
                className={isActive ? cls.powered : cls.dark}
                aria-label={t("powerPanel.zoneStatus", {
                  zone: zoneName(zone), id: tokenId, status: t(isActive ? "powerPanel.powered" : "powerPanel.dark"),
                }) ?? undefined}
                aria-haspopup="dialog"
                onClick={() => setEditor({ kind: "zone", zone })}
              >
                <span className={cls.token}>{tokenId}</span>
                <span className={cls.zoneInfo}>
                  <strong>{zoneName(zone)}</strong>
                  <span>{t(isActive ? "powerPanel.powered" : "powerPanel.dark")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <dialog
        ref={dialog}
        className={cls.modal}
        aria-labelledby={`${id}-dialog`}
        onCancel={(event) => {
          event.preventDefault();
          closeEditor();
        }}
      >
        {editor?.kind === "zone" && (
          <>
            <h2 id={`${id}-dialog`}>{zoneName(editor.zone)}</h2>
            <p>{t(power.zones[editor.zone].isActive ? "powerPanel.turnOffQuestion" : "powerPanel.turnOnQuestion")}</p>
            <div className={cls.actions}>
              <Button type="button" onClick={closeEditor}>{t("powerPanel.cancel")}</Button>
              <Button type="button" onClick={() => {
                toggleZonePower(editor.zone);
                closeEditor();
              }}>
                {t(power.zones[editor.zone].isActive ? "powerPanel.turnOff" : "powerPanel.turnOn")}
              </Button>
            </div>
          </>
        )}
        {editor?.kind === "assignment" && (
          <>
            <h2 id={`${id}-dialog`}>{t("rooms.backup-power.name")}</h2>
            <p>{t("powerPanel.assignmentHint")}</p>
            <div className={cls.assignment}>
              {POWER_ZONE_IDS.map((zone) => (
                <label key={zone}>
                  {zoneName(zone)}
                  <select value={editor.assignment[zone]} onChange={(event) => {
                    const tokenId = POWER_TOKEN_IDS.find((id) => id.toString() === event.target.value);
                    if (tokenId) moveToken(zone, tokenId);
                  }}>
                    {POWER_TOKEN_IDS.map((tokenId) => (
                      <option key={tokenId} value={tokenId}>{t("powerPanel.token", { id: tokenId })}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className={cls.actions}>
              <Button type="button" onClick={closeEditor}>{t("powerPanel.cancel")}</Button>
              <Button type="button" onClick={() => confirmAssignment(editor.assignment)}>{t("powerPanel.restore")}</Button>
            </div>
          </>
        )}
        {editor?.kind === "restored" && (
          <>
            <h2 id={`${id}-dialog`} ref={resultHeading} tabIndex={-1}>{t("powerPanel.restored")}</h2>
            <p>{t(editor.resetsTokens ? "powerPanel.tokensReset" : "powerPanel.tokensKept")}</p>
            <p>{t(editor.flippedTimeToken ? "powerPanel.timeFlipped" : "powerPanel.timeAlreadyBlue")}</p>
            <div className={cls.actions}>
              <Button type="button" onClick={closeEditor}>{t("colony.close")}</Button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
};
