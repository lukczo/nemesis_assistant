import { useTranslation } from "react-i18next";
import { MainLayout } from "../../main-layout";
import { CircleButton } from "../../circle-button";
import { useGameStore, useGlobalState } from "../../../store/game-store";
import { List } from "../../list";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CharacterSelection } from "../../character-select";
import { PlayersStage } from "../../players-stage";
import { validatePlayersForStart } from "../../../engine/players";
import cls from "./index.module.css";

const StartPage = () => {
  const [, setGameStage] = useGlobalState("gameStage");

  const { t } = useTranslation();
  return (
    <MainLayout
      main={
        <CircleButton onClick={() => setGameStage("setup01")}>
          {t("play")}
        </CircleButton>
      }
    />
  );
};

const setupSteps = [
  { label: "setupFlow.board", title: "setup_map.title" },
  { label: "setupFlow.preparation", title: "setup_players.title" },
  { label: "setupFlow.players", title: "add_players.title" },
] as const;

type SetupLayoutProps = {
  step: 0 | 1 | 2;
  backLabel: string;
  nextLabel: string;
  onBack: () => void;
  onNext: () => void;
  canContinue: boolean;
  status?: ReactNode;
  statusId?: string;
  children: ReactNode;
};

function SetupLayout({
  step, backLabel, nextLabel, onBack, onNext, canContinue, status, statusId, children,
}: SetupLayoutProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <MainLayout
      compact
      className={cls.setup}
      top={
        <header className={cls.header}>
          <ol className={cls.steps} aria-label={t("setupFlow.title") ?? undefined} role="list">
            {setupSteps.map(({ label }, index) => (
              <li
                key={label}
                aria-current={index === step ? "step" : undefined}
                data-complete={index < step}
              >
                <span className={cls.stepNumber} aria-hidden="true">
                  {index < step ? "✓" : index + 1}
                </span>
                {t(label)}
              </li>
            ))}
          </ol>
          <h1 ref={heading} tabIndex={-1}>{t(setupSteps[step].title)}</h1>
        </header>
      }
      main={<div className={cls.content}>{children}</div>}
      bottom={
        <div className={cls.footer}>
          {status}
          <div className={cls.actions}>
            <button type="button" className={cls.back} onClick={onBack}>
              <span aria-hidden="true">←</span> {backLabel}
            </button>
            <button
              type="button"
              className={cls.next}
              disabled={!canContinue}
              aria-describedby={statusId}
              onClick={onNext}
            >
              {nextLabel} <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      }
    />
  );
}

type ChecklistState = {
  checkedItems: string[];
  onCheck: (items: string[]) => void;
};

const Setup01 = (checklist: ChecklistState) => {
  const [, setGameStage] = useGlobalState("gameStage");
  const gameMode = useGameStore((state) => state.gameMode);
  const setGameMode = useGameStore((state) => state.setGameMode);
  const { t } = useTranslation();
  const items = [
    gameMode.boardSide === "mars-surface" ? "marsSurface.setupBoard" : "setup_map.step1",
    "setup_map.step2",
    "setup_map.step3",
    "setup_map.step4",
    "setup_map.step5",
    "setup_map.step6",
  ];

  return (
    <SetupLayout
      step={0}
      backLabel={t("home")}
      nextLabel={t("setupFlow.preparePlayers")}
      onBack={() => setGameStage("start")}
      onNext={() => setGameStage("setup02")}
      canContinue={items.every((item) => checklist.checkedItems.includes(item))}
      statusId="board-checklist-progress"
    >
      <div className={cls.boardSetup}>
        <section className={cls.variants}>
          <h2 id="game-variants-title">{t("gameMode.title")}</h2>
          <fieldset className={cls.gameMode} aria-labelledby="game-variants-title">
            <label className={cls.cooperative}>
              <input
                type="checkbox"
                checked={gameMode.cooperative}
                onChange={(event) => setGameMode({ ...gameMode, cooperative: event.currentTarget.checked })}
              />
              {t("gameMode.cooperative")}
            </label>
            <label className={cls.option}>
              {t("gameMode.alienRace")}
              <select value={gameMode.alienRace} onChange={(event) => {
                const alienRace = event.currentTarget.value === "intruders" ? "intruders" : "nightstalkers";
                setGameMode({ ...gameMode, alienRace });
              }}>
                <option value="nightstalkers">{t("gameMode.nightstalkers")}</option>
                <option value="intruders">{t("gameMode.intruders")}</option>
              </select>
            </label>
            <label className={cls.option}>
              {t("gameMode.boardSide")}
              <select value={gameMode.boardSide} onChange={(event) => {
                const boardSide = event.currentTarget.value === "mars-surface" ? "mars-surface" : "standard";
                setGameMode({ ...gameMode, boardSide });
              }}>
                <option value="standard">{t("gameMode.standard")}</option>
                <option value="mars-surface">{t("marsSurface.title")}</option>
              </select>
            </label>
          </fieldset>
        </section>
        <List
          progressId="board-checklist-progress"
          checkedItems={checklist.checkedItems}
          onCheck={checklist.onCheck}
          items={items}
        />
      </div>
    </SetupLayout>
  );
};

const Setup02 = (checklist: ChecklistState) => {
  const [, setGameStage] = useGlobalState("gameStage");
  const { cooperative, alienRace } = useGameStore((state) => state.gameMode);
  const { t } = useTranslation();
  const items = [
    cooperative ? "gameMode.coopObjectives" : "setup_players.step1",
    ...(cooperative
      ? ["gameMode.coopContingencies"]
      : ["setup_players.step2", "setup_players.step3"]),
    ...(alienRace === "intruders" ? ["gameMode.intruderWeaknessSetup"] : []),
    "setup_players.step4",
  ];

  return (
    <SetupLayout
      step={1}
      backLabel={t("back")}
      nextLabel={t("setupFlow.enterPlayers")}
      onBack={() => setGameStage("setup01")}
      onNext={() => setGameStage("add-players")}
      canContinue={items.every((item) => checklist.checkedItems.includes(item))}
      statusId="preparation-checklist-progress"
    >
      <div className={cls.preparation}>
        <List
          progressId="preparation-checklist-progress"
          checkedItems={checklist.checkedItems}
          onCheck={checklist.onCheck}
          items={items}
        />
      </div>
    </SetupLayout>
  );
};

const AddPlayers = () => {
  const [, setGameStage] = useGlobalState("gameStage");
  const [players] = useGlobalState("players");
  const { t } = useTranslation();
  const { valid, errors } = validatePlayersForStart(players);

  return (
    <SetupLayout
      step={2}
      backLabel={t("back")}
      nextLabel={t("setupFlow.startGame")}
      onBack={() => setGameStage("setup02")}
      onNext={() => setGameStage("players-stage")}
      canContinue={valid}
      statusId={valid ? undefined : "player-validation"}
      status={
        <div id="player-validation" className={cls.validation} aria-live="polite">
          {errors.length > 0 && (
            <ul>
              {errors.map((error) => <li key={error}>{t(`add_players.validation.${error}`)}</li>)}
            </ul>
          )}
        </div>
      }
    >
      <CharacterSelection />
    </SetupLayout>
  );
};

function SetupFlow({ stage }: { stage: "setup01" | "setup02" | "add-players" }) {
  const { boardSide, cooperative, alienRace } = useGameStore((state) => state.gameMode);
  const [boardChecklist, setBoardChecklist] = useState<string[]>([]);
  const [preparationChecklist, setPreparationChecklist] = useState<string[]>([]);

  useLayoutEffect(() => setBoardChecklist([]), [boardSide]);
  useLayoutEffect(() => setPreparationChecklist([]), [cooperative, alienRace]);

  switch (stage) {
    case "setup01":
      return <Setup01 checkedItems={boardChecklist} onCheck={setBoardChecklist} />;
    case "setup02":
      return <Setup02 checkedItems={preparationChecklist} onCheck={setPreparationChecklist} />;
    case "add-players":
      return <AddPlayers />;
  }
}

export const PlayPage = () => {
  const [gameStage] = useGlobalState("gameStage");

  switch (gameStage) {
    case "start":
      return <StartPage />;
    case "setup01":
    case "setup02":
    case "add-players":
      return <SetupFlow stage={gameStage} />;
    case "players-stage":
      return <PlayersStage />;
    default:
      return <StartPage />;
  }
};
