import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { getBagSummary } from "../../engine/bag";
import { nightStalkersTypes } from "../../shared-types";
import type { NightStalker } from "../../shared-types";
import { useGameStore } from "../../store/game-store";
import { EncounterModal } from "../encounter-modal";
import { stalkerArtwork } from "../stalker-artwork";
import cls from "./index.module.css";

const StalkerThumbnail = ({ stalker }: { stalker: NightStalker }) => (
  <img className={cls.stalkerThumbnail} src={stalkerArtwork[stalker]} alt="" loading="lazy" />
);

export const Nest = () => {
  const { t } = useTranslation();
  const bag = useGameStore((state) => state.bag);
  const intruders = useGameStore((state) => state.gameMode.alienRace === "intruders");
  const unleashed = useGameStore((state) => state.unleashedStalkers);
  const addTokenToBag = useGameStore((state) => state.addTokenToBag);
  const returnUnleashedToBag = useGameStore((state) => state.returnUnleashedToBag);
  const removeUnleashed = useGameStore((state) => state.removeUnleashed);
  const dialog = useRef<HTMLDialogElement>(null);
  const boardHeading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const { counts, nonBlankCount } = getBagSummary(bag);
  const bagCount = nonBlankCount + counts.blank;
  const { counts: onBoardCounts } = getBagSummary(unleashed);
  const onBoard = nightStalkersTypes.filter((stalker) => onBoardCounts[stalker] > 0);
  const bagLabel = t("colony.bag_count", { count: bagCount, blankCount: counts.blank });

  const handleBoardAction = (stalker: NightStalker, action: (type: NightStalker) => void) => {
    if (onBoardCounts[stalker] === 1) boardHeading.current?.focus();
    action(stalker);
  };

  const alienName = (kind: NightStalker) => t(intruders && kind === "adult" ? "gameMode.adultIntruder" : `stalkers.${kind}`);
  const stalkerCount = (stalker: NightStalker) =>
    t("colony.stalker_count", { stalker: alienName(stalker), count: onBoardCounts[stalker] });

  return (
    <section className={cls.container} aria-label={t("stalkers.nest") ?? undefined}>
      <div className={cls.panel}>
        <div className={cls.colonyControls}>
          <p className={cls.bagCount}>{bagLabel}</p>
          <div className={cls.actions}>
            <EncounterModal nest />
            <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
              {t("colony.manage")}
            </button>
          </div>
        </div>
        <section className={cls.board}>
          <h3>{t("colony.on_board")}</h3>
          {onBoard.length === 0 ? (
            <p className={cls.empty}>{t(intruders ? "colony.emptyIntruderBoard" : "colony.empty_board")}</p>
          ) : (
            <ul className={cls.boardSummary}>
              {onBoard.map((stalker) => (
                <li key={stalker}>
                  {!intruders && <StalkerThumbnail stalker={stalker} />}
                  {stalkerCount(stalker)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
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
              <div className={cls.addActions} data-intruders={intruders}>
                {nightStalkersTypes.map((stalker) => (
                  <button type="button" key={stalker} onClick={() => addTokenToBag(stalker)}>
                    {!intruders && <span className={cls.tileArtwork}><StalkerThumbnail stalker={stalker} /></span>}
                    {alienName(stalker)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 ref={boardHeading} tabIndex={-1}>{t("colony.on_board")}</h3>
              {onBoard.length === 0 ? (
                <p className={cls.empty}>{t(intruders ? "colony.emptyIntruderBoard" : "colony.empty_board")}</p>
              ) : (
                <ul className={cls.boardActions} data-intruders={intruders}>
                  {onBoard.map((stalker) => {
                    const labelId = `${id}-${stalker}`;
                    return (
                      <li key={stalker}>
                        {!intruders && <div className={cls.tileArtwork}><StalkerThumbnail stalker={stalker} /></div>}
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
