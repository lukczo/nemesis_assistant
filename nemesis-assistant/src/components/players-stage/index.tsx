import { Carousel } from "react-responsive-carousel";
import "react-responsive-carousel/lib/styles/carousel.min.css";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { MARS_SURFACE_DIE_FACES, rollMarsSurfaceDie } from "../../engine/game-mode";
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

const MarsSurfacePanel = () => {
  const { t } = useTranslation();
  const [roll, setRoll] = useState<number>();
  const face = roll === undefined ? undefined : MARS_SURFACE_DIE_FACES[roll - 1];

  return (
    <div className={cls.marsSurface}>
      <ul>
        <li>{t("marsSurface.crossroads")}</li>
        <li>{t("marsSurface.areas")}</li>
      </ul>
      <Button type="button" onClick={() => setRoll(rollMarsSurfaceDie())}>{t("marsSurface.roll")}</Button>
      <output>{face !== undefined && t("marsSurface.result", {
        face: typeof face === "number" ? face : t(`marsSurface.faces.${face}`),
      })}</output>
    </div>
  );
};

export const PlayersStage = () => {
  const { t } = useTranslation();
  const phase = useGameStore((state) => state.round.phase);
  const boardSide = useGameStore((state) => state.gameMode.boardSide);
  const startEventPhase = useGameStore((state) => state.startEventPhase);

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
              {[
                <section className={cls.tile} key="players">
                  <h2>{t("players_stage.players")}</h2>
                  <Dashboard />
                </section>,
                <section className={cls.tile} key="nest">
                  <h2>{t("rooms.nest.name")}</h2>
                  <Nest />
                </section>,
                <section className={cls.tile} key="laboratory">
                  <h2>{t("rooms.laboratory.name")}</h2>
                  <LabPanel />
                </section>,
                ...(boardSide === "mars-surface" ? [
                  <section className={cls.tile} key="mars-surface">
                    <h2>{t("marsSurface.title")}</h2>
                    <MarsSurfacePanel />
                  </section>,
                ] : []),
              ]}
            </Carousel>
          </div>
        )
      }
      bottom={
        <div className={cls.controls}>
          <Controls>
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
