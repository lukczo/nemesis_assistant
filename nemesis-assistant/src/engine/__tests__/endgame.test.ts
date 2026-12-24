import { describe, expect, it } from "vitest";
import {
  checkPrematureEndGame,
  computeFinalWinners,
  evaluateLocationSurvival,
  getFinalScanQuestion,
  resolveFinalScan,
} from "../endgame";
import type { Player } from "../players";
import { createInitialTimersState, startSelfDestruct } from "../timers";

const player = (id: number, status: Player["status"], character: Player["character"] = "hacker"): Player =>
  ({ id, status, character, knowledge: 0, knowledgeTokenActive: false });

describe("premature endgame", () => {
  const timers = createInitialTimersState();
  const escaped = [player(0, "isolation"), undefined, player(2, "bunker"), player(3, "css"), player(4, "dead")];

  it("ends at time expiry when there are no active players and self-destruct is inactive", () => {
    expect(checkPrematureEndGame(escaped, timers)).toEqual({ triggered: true, reason: "time_expired" });
  });

  it("destroys the base when there are no active players and self-destruct is running", () => {
    expect(checkPrematureEndGame(escaped, startSelfDestruct(timers))).toEqual({
      triggered: true, reason: "base_destroyed",
    });
  });

  it("continues while a player is active or when no player slots are occupied", () => {
    expect(checkPrematureEndGame([...escaped, player(5, "active")], timers)).toEqual({ triggered: false });
    expect(checkPrematureEndGame([undefined], timers)).toEqual({ triggered: false });
  });
});

describe("location survival", () => {
  const players = [player(0, "active"), player(1, "isolation"), player(2, "bunker"), player(3, "css"), player(4, "dead")];

  it.each(["time_expired", "alarm_procedure"] as const)("spares the Isolation Room after %s", (reason) => {
    expect(evaluateLocationSurvival(players, reason)).toEqual(players.slice(1, 4));
  });

  it("eliminates characters in the Isolation Room when the base is destroyed", () => {
    expect(evaluateLocationSurvival(players, "base_destroyed")).toEqual(players.slice(2, 4));
  });
});

describe("final scan", () => {
  it.each([
    { larva: true, infected: false, contamination: true, result: "died_step_b" },
    { larva: true, infected: false, contamination: false, result: "survived" },
    { larva: false, infected: false, contamination: true, result: "survived" },
    { larva: false, infected: true, contamination: false, result: "survived" },
    { larva: false, infected: true, contamination: true, result: "died_step_b" },
  ])("returns $result for larva=$larva, infected=$infected, any contamination in top four=$contamination",
    ({ larva, infected, contamination, result }) => {
      expect(resolveFinalScan({
        hasLarvaOnBoard: larva,
        hasInfectedContaminationCard: infected,
        drewAnyContaminationInTop4: contamination,
      })).toBe(result);
    });

  it("asks only the questions applicable to the player's answers", () => {
    expect(getFinalScanQuestion({})).toBe("hasLarvaOnBoard");
    expect(getFinalScanQuestion({ hasLarvaOnBoard: false })).toBe("hasInfectedContaminationCard");
    expect(getFinalScanQuestion({ hasLarvaOnBoard: true })).toBe("drewAnyContaminationInTop4");
    expect(getFinalScanQuestion({ hasLarvaOnBoard: false, hasInfectedContaminationCard: true }))
      .toBe("drewAnyContaminationInTop4");
    expect(getFinalScanQuestion({ hasLarvaOnBoard: false, hasInfectedContaminationCard: false })).toBeNull();
    expect(getFinalScanQuestion({ hasLarvaOnBoard: true, drewAnyContaminationInTop4: false })).toBeNull();
  });
});

describe("final winners", () => {
  const players = [player(0, "bunker", "rabbit"), undefined, player(2, "css"), player(3, "isolation", "survivor")];
  const survived = { survivedLocation: true, survivedContingency: true, finalScanResult: "survived" } as const;
  const winner = { ...survived, objectiveCompleted: true };

  it("reports all winners and excludes a Nemesis survivor killed in the scan", () => {
    const result = computeFinalWinners(players, {
      0: winner,
      2: winner,
      3: { ...winner, finalScanResult: "died_step_b" },
    });
    expect(result.players).toEqual([
      { playerId: 0, ...winner, isWinner: true },
      { playerId: 2, ...winner, isWinner: true },
      { playerId: 3, ...survived, finalScanResult: "died_step_b", objectiveCompleted: false, isWinner: false },
    ]);
    expect(result).toMatchObject({ soleSurvivorId: null, anyNemesisSurvivorAlive: true });
  });

  it("counts survivors before objectives and gates each stage on the preceding result", () => {
    const result = computeFinalWinners(players, {
      0: { ...winner, survivedLocation: false },
      2: survived,
      3: { ...winner, survivedContingency: false },
    });
    expect(result).toMatchObject({ soleSurvivorId: 2, anyNemesisSurvivorAlive: false });
    expect(result.players).toEqual([
      { playerId: 0, survivedLocation: false, survivedContingency: false, finalScanResult: null, objectiveCompleted: false, isWinner: false },
      { playerId: 2, ...survived, objectiveCompleted: false, isWinner: false },
      { playerId: 3, survivedLocation: true, survivedContingency: false, finalScanResult: null, objectiveCompleted: false, isWinner: false },
    ]);
  });

  it("has no survivors or winners before there are results", () => {
    const result = computeFinalWinners(players, {});
    expect(result).toMatchObject({ soleSurvivorId: null, anyNemesisSurvivorAlive: false });
    expect(result.players.every(({ isWinner }) => !isWinner)).toBe(true);
  });
});
