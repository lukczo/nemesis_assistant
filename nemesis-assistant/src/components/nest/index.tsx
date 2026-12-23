import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import adultArtwork from "../../assets/stalkers/adult.png";
import breederArtwork from "../../assets/stalkers/breeder.png";
import creeperArtwork from "../../assets/stalkers/creeper.png";
import larvaArtwork from "../../assets/stalkers/larva.png";
import queenArtwork from "../../assets/stalkers/queen.png";
import { getBagSummary } from "../../engine/bag";
import type { EncounterResult } from "../../engine/bag";
import { nightStalkersTypes } from "../../shared-types";
import type { NightStalker } from "../../shared-types";
import { useGameStore } from "../../store/game-store";
import cls from "./index.module.css";

type DrawResult = Pick<EncounterResult, "drawnToken" | "isLastBlank"> & {
  adultAdded?: boolean;
};

const artwork: Record<NightStalker, string> = {
  adult: adultArtwork,
  breeder: breederArtwork,
  creeper: creeperArtwork,
  larva: larvaArtwork,
  queen: queenArtwork,
};

const StalkerThumbnail = ({ stalker }: { stalker: NightStalker }) => (
  <img className={cls.stalkerThumbnail} src={artwork[stalker]} alt="" loading="lazy" />
);

export const Nest = () => {
  const { t } = useTranslation();
  const bag = useGameStore((state) => state.bag);
  const unleashed = useGameStore((state) => state.unleashedStalkers);
  const drawForEncounter = useGameStore((state) => state.drawForEncounter);
  const replenishAfterLastBlank = useGameStore((state) => state.replenishAfterLastBlank);
  const addTokenToBag = useGameStore((state) => state.addTokenToBag);
  const returnUnleashedToBag = useGameStore((state) => state.returnUnleashedToBag);
  const removeUnleashed = useGameStore((state) => state.removeUnleashed);
  const [lastDraw, setLastDraw] = useState<DrawResult>();
  const drawnToken = lastDraw?.drawnToken;
  const drawnStalker = drawnToken === "blank" ? undefined : drawnToken;
  const dialog = useRef<HTMLDialogElement>(null);
  const adultSupplyDialog = useRef<HTMLDialogElement>(null);
  const boardHeading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const { counts, nonBlankCount } = getBagSummary(bag);
  const bagCount = nonBlankCount + counts.blank;
  const { counts: onBoardCounts } = getBagSummary(unleashed);
  const onBoard = nightStalkersTypes.filter((stalker) => onBoardCounts[stalker] > 0);
  const bagLabel = t("colony.bag_count", { count: bagCount, blankCount: counts.blank });

  useEffect(() => useGameStore.subscribe((state, previous) => {
    if (state.history.length < previous.history.length) setLastDraw(undefined);
  }), []);

  const handleDraw = () => {
    const { drawnToken, isLastBlank } = drawForEncounter();
    setLastDraw({ drawnToken, isLastBlank });
    if (isLastBlank) adultSupplyDialog.current?.showModal();
  };

  const handleAddAdult = () => {
    if (replenishAfterLastBlank()) {
      setLastDraw({ drawnToken: "blank", isLastBlank: true, adultAdded: true });
    }
    adultSupplyDialog.current?.close();
  };

  const handleBoardAction = (stalker: NightStalker, action: (type: NightStalker) => void) => {
    if (onBoardCounts[stalker] === 1) boardHeading.current?.focus();
    action(stalker);
  };

  let drawMessage = "";
  if (lastDraw?.adultAdded) {
    drawMessage = t("colony.last_blank");
  } else if (lastDraw?.isLastBlank) {
    drawMessage = t("colony.last_blank_only");
  } else if (drawnToken === "blank") {
    drawMessage = t("colony.blank");
  } else if (bagCount === 0) {
    drawMessage = t("colony.empty_bag");
  }

  const stalkerCount = (stalker: NightStalker) =>
    t("colony.stalker_count", { stalker: t(`stalkers.${stalker}`), count: onBoardCounts[stalker] });

  return (
    <section className={cls.container} aria-label={t("stalkers.nest") ?? undefined}>
      <div className={cls.panel}>
        <div className={cls.colonyControls}>
          <p className={cls.bagCount}>{bagLabel}</p>
          <div className={cls.actions}>
            <button type="button" className={cls.primary} disabled={bagCount === 0} onClick={handleDraw}>
              {t("players_stage.draw_stalker")}
            </button>
            <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
              {t("colony.manage")}
            </button>
          </div>
        </div>
        <div className={cls.drawResult} role="status" aria-atomic="true">
          {drawnToken && <p className={cls.drawHeading}>{t("colony.drawn")}</p>}
          <div className={cls.stalkerArtwork}>
            {drawnStalker && <img src={artwork[drawnStalker]} alt="" />}
            {drawnToken === "blank" && <p className={cls.blankMessage}>{drawMessage}</p>}
          </div>
          {drawnStalker ? (
            <p className={cls.drawName}>{t(`stalkers.${drawnStalker}`)}</p>
          ) : drawnToken !== "blank" && drawMessage && (
            <p className={cls.drawMessage}>{drawMessage}</p>
          )}
        </div>
        <section className={cls.board}>
          <h3>{t("colony.on_board")}</h3>
          {onBoard.length === 0 ? (
            <p className={cls.empty}>{t("colony.empty_board")}</p>
          ) : (
            <ul className={cls.boardSummary}>
              {onBoard.map((stalker) => (
                <li key={stalker}>
                  <StalkerThumbnail stalker={stalker} />
                  {stalkerCount(stalker)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {createPortal(
        <dialog
          ref={adultSupplyDialog}
          className={cls.modal}
          aria-labelledby={`${id}-supply-title`}
          aria-describedby={`${id}-supply-question`}
          onClick={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onTouchEnd={(event) => event.stopPropagation()}
        >
          <header className={cls.modalHeader}>
            <h2 id={`${id}-supply-title`}>{t("colony.last_blank_title")}</h2>
          </header>
          <div className={cls.modalBody}>
            <p id={`${id}-supply-question`}>{t("colony.adult_supply_question")}</p>
            <div className={cls.actions}>
              <button type="button" onClick={() => adultSupplyDialog.current?.close()}>
                {t("colony.adult_unavailable")}
              </button>
              <button type="button" className={cls.primary} onClick={handleAddAdult}>
                {t("colony.adult_available")}
              </button>
            </div>
          </div>
        </dialog>,
        document.body,
      )}
      {createPortal(
        <dialog
          ref={dialog}
          className={cls.modal}
          aria-labelledby={`${id}-title`}
          onClick={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onTouchEnd={(event) => event.stopPropagation()}
        >
          <header className={cls.modalHeader}>
            <h2 id={`${id}-title`}>{t("colony.manage")}</h2>
            <button type="button" onClick={() => dialog.current?.close()}>{t("colony.close")}</button>
          </header>
          <div className={cls.modalBody}>
            <section>
              <h3>{t("colony.add_to_bag")}</h3>
              <p className={cls.bagCount} role="status">{bagLabel}</p>
              <div className={cls.addActions}>
                {nightStalkersTypes.map((stalker) => (
                  <button type="button" key={stalker} onClick={() => addTokenToBag(stalker)}>
                    <span className={cls.tileArtwork}><StalkerThumbnail stalker={stalker} /></span>
                    {t(`stalkers.${stalker}`)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 ref={boardHeading} tabIndex={-1}>{t("colony.on_board")}</h3>
              {onBoard.length === 0 ? (
                <p className={cls.empty}>{t("colony.empty_board")}</p>
              ) : (
                <ul className={cls.boardActions}>
                  {onBoard.map((stalker) => {
                    const labelId = `${id}-${stalker}`;
                    return (
                      <li key={stalker}>
                        <div className={cls.tileArtwork}><StalkerThumbnail stalker={stalker} /></div>
                        <div className={cls.boardEntry}>
                          <p id={labelId}>{stalkerCount(stalker)}</p>
                          <div className={cls.actions}>
                            <button
                              type="button"
                              aria-describedby={labelId}
                              onClick={() => handleBoardAction(stalker, returnUnleashedToBag)}
                            >
                              {t("colony.return_to_bag")}
                            </button>
                            <button
                              type="button"
                              aria-describedby={labelId}
                              onClick={() => handleBoardAction(stalker, removeUnleashed)}
                            >
                              {t("colony.killed")}
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </dialog>,
        document.body,
      )}
    </section>
  );
};
