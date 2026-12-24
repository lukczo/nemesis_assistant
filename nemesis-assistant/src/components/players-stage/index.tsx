import { Carousel } from "react-responsive-carousel";
import "react-responsive-carousel/lib/styles/carousel.min.css";
import { useTranslation } from "react-i18next";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import { Controls } from "../controls";
import { ContingencyModal } from "../contingency-modal";
import { CssPanel } from "../css-panel";
import { Dashboard } from "../dashboard";
import { EncounterModal } from "../encounter-modal";
import { EndGameWizard } from "../endgame-wizard";
import { ManualEndGame } from "../endgame-wizard/manual-endgame";
import { EventPhase } from "../event-phase";
import { LabPanel } from "../lab-panel";
import { MainLayout } from "../main-layout";
import { Nest } from "../nest";
import { PowerPanel } from "../power-panel";
import { TimeTrack } from "../time-track";
import cls from "./index.module.css";

export const PlayersStage = () => {
  const { t } = useTranslation();
  const phase = useGameStore((state) => state.round.phase);
  const startEventPhase = useGameStore((state) => state.startEventPhase);
  const undo = useGameStore((state) => state.undo);
  const hasHistory = useGameStore((state) => state.history.length > 0);

  const title = {
    "player-phase": "players_stage.title",
    "event-phase": "eventPhase.title",
    endgame: "eventPhase.endGame.title",
  }[phase];

  return (
    <MainLayout
      compact
      top={<h1 className={cls.title}>{t(title)}</h1>}
      main={
        phase === "event-phase" ? (
          <EventPhase />
        ) : phase === "endgame" ? (
          <EndGameWizard />
        ) : (
          <div className={cls.board}>
            <div className={cls.panels}>
              <TimeTrack />
              <PowerPanel />
            </div>
            <Carousel
              className={cls.carousel}
              showStatus={false}
              showIndicators={false}
              showThumbs={false}
              labels={{
                leftArrow: t("back"),
                rightArrow: t("next"),
                item: t("players_stage.carouselItem"),
              }}
            >
              <section className={cls.tile}>
                <h2>{t("players_stage.players")}</h2>
                <Dashboard />
              </section>
              <section className={cls.tile}>
                <h2>{t("rooms.nest.name")}</h2>
                <Nest />
              </section>
              <section className={cls.tile}>
                <h2>{t("rooms.laboratory.name")}</h2>
                <LabPanel />
              </section>
            </Carousel>
          </div>
        )
      }
      bottom={
        <div className={cls.controls}>
          <Controls>
            <Button type="button" disabled={!hasHistory} onClick={undo}>{t("undo")}</Button>
            {phase !== "endgame" && <ContingencyModal key={phase} />}
            {phase !== "endgame" && <ManualEndGame />}
            {phase === "player-phase" && <EncounterModal />}
            {phase === "player-phase" && <CssPanel />}
            {phase === "player-phase" && <Button type="button" onClick={startEventPhase}>{t("finish_round")}</Button>}
          </Controls>
        </div>
      }
    />
  );
};
