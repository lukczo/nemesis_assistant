import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { canEnterCssPod, canMoveCssToken, CSS_POD_IDS, isCssPlayerEligible } from "../../engine/css";
import { useGameStore } from "../../store/game-store";
import { Button } from "../button";
import { HelpDisclosure } from "../help-disclosure";
import cls from "./index.module.css";

export const CssPanel = () => {
  const { t } = useTranslation();
  const css = useGameStore((state) => state.css);
  const timeSpace = useGameStore((state) => state.timers.timeSpace);
  const players = useGameStore((state) => state.players);
  const enterCssPod = useGameStore((state) => state.enterCssPod);
  const moveCssToken = useGameStore((state) => state.moveCssToken);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [tokenId, setTokenId] = useState("");
  const [destination, setDestination] = useState("");
  const [showEffect, setShowEffect] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: number; to: number } | null>(null);

  const hasTokenOnCurrentSpace = css.tokens.some(({ space }) => space === timeSpace);
  const eligiblePlayers = players.filter((player) => player?.status === "active" && isCssPlayerEligible(css, player.id));
  const selectedPlayer = eligiblePlayers.find((player) => player?.id === playerId);
  const hiddenTokens = css.tokens.filter(({ revealed }) => !revealed).sort((a, b) => b.space - a.space);
  const selectedToken = hiddenTokens.find(({ id }) => id === tokenId);
  const availableMoves = selectedToken
    ? ([-1, 1] as const)
      .filter((delta) => canMoveCssToken(css, selectedToken.id, delta, timeSpace))
      .map((delta) => ({ delta, space: selectedToken.space + delta }))
    : [];
  const selectedMove = availableMoves.find(({ space }) => String(space) === destination);
  const playerName = (id: number) => players.find((player) => player?.id === id)?.name || t("css.player", { number: id + 1 });
  const resetSelection = () => {
    setPlayerId(null);
    setTokenId("");
    setDestination("");
    setShowEffect(false);
    setLastMove(null);
  };

  return (
    <>
      <Button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {t("css.title")}
      </Button>
      <dialog ref={dialog} className={cls.modal} aria-labelledby={titleId} onClose={resetSelection}>
        <h2 id={titleId}>{t("css.panelTitle")}</h2>
        <div className={cls.status} role="status">
          <strong>{t("timeTrack.field", { field: timeSpace })}</strong>
          <p>{t(hasTokenOnCurrentSpace ? "css.boardingOpen" : "css.boardingClosed")}</p>
        </div>
        {eligiblePlayers.length > 0 ? (
          <label className={cls.field}>
            {t("css.playerLabel")}
            <select
              value={selectedPlayer?.id ?? ""}
              disabled={!hasTokenOnCurrentSpace}
              onChange={(event) => setPlayerId(event.target.value === "" ? null : Number(event.target.value))}
            >
              <option value="">{t("css.choosePlayer")}</option>
              {eligiblePlayers.map((player) => player && (
                <option key={player.id} value={player.id}>{playerName(player.id)}</option>
              ))}
            </select>
          </label>
        ) : <p>{t("css.noEligiblePlayers")}</p>}
        <ul className={cls.pods}>
          {CSS_POD_IDS.map((podId) => {
            const occupant = css.pods[podId];
            const podName = t("css.pod", { pod: podId });
            return (
              <li key={podId}>
                <div>
                  <strong>{podName}</strong>
                  <p>{occupant === null ? t("css.emptyPod") : playerName(occupant)}</p>
                </div>
                {occupant === null && (
                  <Button
                    type="button"
                    aria-label={t("css.enterNamedPod", { pod: podId }) ?? undefined}
                    disabled={!selectedPlayer || !canEnterCssPod(css, timeSpace, podId)}
                    onClick={() => {
                      if (!selectedPlayer) return;
                      enterCssPod(podId, selectedPlayer.id);
                      setPlayerId(null);
                    }}
                  >
                    {t("css.enterPod")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {hasTokenOnCurrentSpace && eligiblePlayers.length > 0 && <p>{t("css.boardingHint")}</p>}

        <section className={cls.control}>
          <HelpDisclosure title={t("rooms.css-control.name")} label={t("css.helpLabel") ?? undefined}>
            <p>{t("css.helpBoarding")}</p>
            <p>{t("css.helpControl")}</p>
            <p>{t("css.helpLaunch")}</p>
          </HelpDisclosure>
          {hiddenTokens.length > 0 ? (
            <>
              <label className={cls.field}>
                {t("css.tokenLabel")}
                <select value={selectedToken?.id ?? ""} onChange={(event) => {
                  setTokenId(event.target.value);
                  setDestination("");
                  setShowEffect(false);
                  setLastMove(null);
                }}>
                  <option value="">{t("css.chooseToken")}</option>
                  {hiddenTokens.map((token) => (
                    <option key={token.id} value={token.id}>{t("timeTrack.field", { field: token.space })}</option>
                  ))}
                </select>
              </label>
              <div className={cls.actions}>
                <Button type="button" disabled={!selectedToken} onClick={() => setShowEffect(!showEffect)}>
                  {t(showEffect ? "css.hide" : "css.show")}
                </Button>
              </div>
              {showEffect && selectedToken && (
                <p className={cls.effect} role="status">{t("css.preview", {
                  field: selectedToken.space,
                  effect: t(`css.effects.${selectedToken.effect}`),
                })}</p>
              )}
              <div className={cls.move}>
                <label className={cls.field}>
                  {t("css.destinationLabel")}
                  <select
                    value={selectedMove ? destination : ""}
                    disabled={availableMoves.length === 0}
                    onChange={(event) => {
                      setDestination(event.target.value);
                      setLastMove(null);
                    }}
                  >
                    <option value="">{t(selectedToken && availableMoves.length === 0 ? "css.noDestinations" : "css.chooseDestination")}</option>
                    {availableMoves.map(({ space }) => (
                      <option key={space} value={space}>{t("timeTrack.field", { field: space })}</option>
                    ))}
                  </select>
                </label>
                <Button type="button" disabled={!selectedMove} onClick={() => {
                  if (!selectedToken || !selectedMove || !moveCssToken(tokenId, selectedMove.delta)) return;
                  setLastMove({ from: selectedToken.space, to: selectedMove.space });
                  setDestination("");
                  setShowEffect(false);
                }}>
                  {t("css.confirmMove")}
                </Button>
              </div>
              {lastMove && <p className={cls.status} role="status">{t("css.moveConfirmed", lastMove)}</p>}
            </>
          ) : <p>{t("css.noHiddenTokens")}</p>}
        </section>
        <div className={cls.close}>
          <Button type="button" onClick={() => dialog.current?.close()}>{t("colony.close")}</Button>
        </div>
      </dialog>
    </>
  );
};
