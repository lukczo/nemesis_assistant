import { Link } from "react-router-dom";
import { useId } from "react";
import { useGameStore } from "../../store/game-store";
import { useWakeLock } from "../../hooks/use-wake-lock";
import { playClick } from "../../utils/sound";
import cls from "./index.module.css";
import { Button } from "../button";
import { useTranslation } from "react-i18next";

export const Navigation = () => {
  const { t } = useTranslation();

  return (
    <div className={cls.container}>
      <Button>
        <Link to={"/home"}>{t("home")}</Link>
      </Button>
      <Button>
        <Link to={"/"}>{t("play")}</Link>
      </Button>
    </div>
  );
};

export const QuickSettings = () => {
  const { t } = useTranslation();
  const statusId = useId();
  const language = useGameStore((state) => state.language);
  const soundEnabled = useGameStore((state) => state.soundEnabled);
  const keepScreenAwake = useGameStore((state) => state.keepScreenAwake);
  const setLanguage = useGameStore((state) => state.setLanguage);
  const setSoundEnabled = useGameStore((state) => state.setSoundEnabled);
  const setKeepScreenAwake = useGameStore((state) => state.setKeepScreenAwake);
  const undo = useGameStore((state) => state.undo);
  const hasHistory = useGameStore((state) => state.history.length > 0);
  const wakeStatus = useWakeLock(keepScreenAwake);
  const nextLanguage = language === "english" ? "polish" : "english";
  const languageCode = nextLanguage === "english" ? "EN" : "PL";

  return (
    <header className={cls.quickSettings}>
      <button
        type="button"
        role="switch"
        aria-checked={soundEnabled}
        onClick={() => {
          setSoundEnabled(!soundEnabled);
          if (!soundEnabled) playClick();
        }}
      >
        <span className={cls.indicator} data-active={soundEnabled} aria-hidden="true" />
        {t("quickSettings.sound")}
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={keepScreenAwake}
        aria-label={t("quickSettings.keepScreenAwake") ?? undefined}
        aria-describedby={statusId}
        disabled={wakeStatus === "unsupported"}
        onClick={() => {
          setKeepScreenAwake(!keepScreenAwake);
          playClick();
        }}
      >
        <span className={cls.indicator} data-active={wakeStatus === "active"} aria-hidden="true" />
        {t("quickSettings.screen")}
        <span className={cls.status} id={statusId} aria-live="polite">{t(`quickSettings.wakeStatus.${wakeStatus}`)}</span>
      </button>
      <button
        type="button"
        aria-label={`${t("change_language")} (${languageCode})`}
        onClick={() => {
          setLanguage(nextLanguage);
          playClick();
        }}
      >
        {languageCode}
      </button>
      <button type="button" disabled={!hasHistory} onClick={undo}>{t("undo")}</button>
    </header>
  );
};
