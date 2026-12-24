import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { getFinalScanQuestion } from "../../engine/endgame";
import type { Player } from "../../engine/players";
import { getEndGameSummary, useGameStore } from "../../store/game-store";
import { Button } from "../button";
import { ActiveContingency } from "../contingency-modal";
import cls from "./index.module.css";

type Summary = ReturnType<typeof getEndGameSummary>;
type SummaryPlayer = Summary["players"][number];
type WizardPlayer = { player: Player; name: string; result: SummaryPlayer };

const ContingencyStep = ({ players }: { players: WizardPlayer[] }) => {
  const { t } = useTranslation();
  const revealed = useGameStore((state) => state.contingency.activePlanRevealed);
  const results = useGameStore((state) => state.endgame.contingencyResults);
  const setResult = useGameStore((state) => state.setContingencyResult);
  const candidates = players.filter(({ result }) => result.survivedLocation);

  return (
    <>
      <ActiveContingency />
      {revealed && (candidates.length === 0 ? <p>{t("endgame.noLocationSurvivors")}</p> : (
        <div className={cls.grid}>
          {candidates.map(({ player, name }) => (
            <fieldset key={player.id} className={cls.card}>
              <legend>{name}</legend>
              <p>{t(`contingency.statuses.${player.status}`)} · {t("endgame.knowledge", { level: player.knowledge })}</p>
              <div className={cls.options}>
                {[true, false].map((survived) => (
                  <label key={String(survived)} className={cls.option}>
                    <input
                      type="radio"
                      name={`contingency-${player.id}`}
                      checked={results[player.id] === survived}
                      onChange={() => setResult(player.id, survived)}
                    />
                    {t(survived ? "endgame.survivedPlan" : "endgame.eliminated")}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      ))}
    </>
  );
};

const FinalScanStep = ({ players }: { players: WizardPlayer[] }) => {
  const { t } = useTranslation();
  const answers = useGameStore((state) => state.endgame.scanAnswers);
  const answer = useGameStore((state) => state.answerFinalScan);
  const candidates = players.filter(({ result }) => result.survivedContingency);

  if (candidates.length === 0) return <p>{t("endgame.noContingencySurvivors")}</p>;

  return (
    <div className={cls.grid}>
      {candidates.map(({ player, name, result }) => {
        const question = getFinalScanQuestion(answers[player.id] ?? {});
        return (
          <section key={player.id} className={cls.card}>
            <h3>{name}</h3>
            <div className={cls.prompt} aria-live="polite">
              {question ? (
                <>
                  <p>{t(`endgame.scan.${question}.question`)}</p>
                  {question !== "hasLarvaOnBoard" && <p>{t(`endgame.scan.${question}.instruction`)}</p>}
                </>
              ) : (
                <strong className={cls.verdict}>{t(`endgame.scan.results.${result.finalScanResult}`)}</strong>
              )}
            </div>
            {question && (
              <div className={cls.actions}
                role="group"
                aria-label={t("endgame.scan.answerFor", { player: name }) ?? undefined}>
                <Button type="button" onClick={() => answer(player.id, question, true)}>{t("endgame.yes")}</Button>
                <Button type="button" onClick={() => answer(player.id, question, false)}>{t("endgame.no")}</Button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

const ObjectivesStep = ({ players, summary }: { players: WizardPlayer[]; summary: Summary }) => {
  const { t } = useTranslation();
  const weaknesses = useGameStore((state) => state.lab.weaknesses);
  const setObjectiveCompleted = useGameStore((state) => state.setObjectiveCompleted);
  const survivors = players.filter(({ result }) => result.finalScanResult === "survived");
  const discovered = weaknesses.filter(({ discovered }) => discovered);

  if (survivors.length === 0) return <p>{t("endgame.noScanSurvivors")}</p>;

  return (
    <>
      <div className={cls.notes}>
        <p>{t(summary.anyNemesisSurvivorAlive ? "endgame.nemesisSurvivorsAlive" : "endgame.noNemesisSurvivors")}</p>
        <h3>{t("endgame.discoveredWeaknesses")}</h3>
        {discovered.length ? (
          <ul className={cls.weaknesses}>
            {discovered.map(({ labelKey }) => <li key={labelKey}>{t(labelKey)}</li>)}
          </ul>
        ) : <p>{t("endgame.noDiscoveredWeaknesses")}</p>}
        <p>{t("endgame.objectiveHint")}</p>
      </div>
      <div className={cls.grid}>
        {survivors.map(({ player, name, result }) => (
          <fieldset key={player.id} className={cls.card}>
            <legend>{name}</legend>
            <p>{t("endgame.knowledge", { level: player.knowledge })}</p>
            <p>{t(player.knowledgeTokenActive ? "lab.knowledgeTokenActive" : "endgame.knowledgeTokenInactive")}</p>
            {summary.soleSurvivorId === player.id && <strong>{t("endgame.soleSurvivor")}</strong>}
            <label className={cls.option}>
              <input
                type="checkbox"
                checked={result.objectiveCompleted}
                onChange={(event) => setObjectiveCompleted(player.id, event.currentTarget.checked)}
              />
              {t("endgame.objectiveCompleted")}
            </label>
          </fieldset>
        ))}
      </div>
    </>
  );
};

function outcome({ survivedLocation, survivedContingency, finalScanResult, isWinner }: SummaryPlayer) {
  if (!survivedLocation) return "location";
  if (!survivedContingency) return "contingency";
  if (finalScanResult === "died_step_b") return "scan";
  return isWinner ? "winner" : "objective";
}

const FinalSummary = ({ players }: { players: WizardPlayer[] }) => {
  const { t } = useTranslation();
  const winners = players.filter(({ result }) => result.isWinner);
  const resetGame = useGameStore((state) => state.resetGame);

  return (
    <>
      {winners.length ? (
        <div className={cls.notes}>
          <h3>{t("endgame.winners")}</h3>
          <ul className={cls.weaknesses}>{winners.map(({ player, name }) => <li key={player.id}>{name}</li>)}</ul>
        </div>
      ) : <p>{t("endgame.noWinners")}</p>}
      <ul className={cls.grid}>
        {players.map(({ player, name, result }) => (
          <li key={player.id} className={cls.card}>
            <strong>{name}</strong>
            <p>{t(`endgame.outcomes.${outcome(result)}`)}</p>
          </li>
        ))}
      </ul>
      <div className={cls.actions}>
        <Button type="button" onClick={() => {
          if (window.confirm(t("new_game_confirm") ?? "")) resetGame();
        }}>{t("new_game")}</Button>
      </div>
    </>
  );
};

export const EndGameWizard = () => {
  const { t } = useTranslation();
  const players = useGameStore((state) => state.players);
  const round = useGameStore((state) => state.round);
  const endgame = useGameStore((state) => state.endgame);
  const contingency = useGameStore((state) => state.contingency);
  const advance = useGameStore((state) => state.advanceEndGameWizard);
  const { step, completed } = endgame;
  const summary = getEndGameSummary({ players, round, endgame, contingency });
  const wizardPlayers = players.flatMap((player) => {
    const result = player && summary.players.find(({ playerId }) => player.id === playerId);
    if (!player || !result) return [];
    const number = player.id + 1;
    const name = player.name || (t("css.player", { number }) ?? String(number));
    return [{ player, result, name }];
  });
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [step, completed]);

  return (
    <section className={cls.wizard} aria-labelledby="endgame-heading">
      {round.endGameReason && <p className={cls.reason}>{t(`eventPhase.endGame.reasons.${round.endGameReason}`)}</p>}
      <h2 id="endgame-heading" ref={heading} tabIndex={-1}>
        {completed ? t("endgame.summary") : t("endgame.stepTitle", { step, title: t(`endgame.steps.${step}`) })}
      </h2>
      {completed ? <FinalSummary players={wizardPlayers} /> : (
        <>
          {step === 1 && <ContingencyStep players={wizardPlayers} />}
          {step === 2 && <FinalScanStep players={wizardPlayers} />}
          {step === 3 && <ObjectivesStep players={wizardPlayers} summary={summary} />}
          <div className={cls.actions}>
            <Button type="button" disabled={!summary.canAdvance} onClick={advance}>
              {t(step === 3 ? "endgame.showSummary" : "next")}
            </Button>
          </div>
        </>
      )}
    </section>
  );
};
