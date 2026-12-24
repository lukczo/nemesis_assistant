import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addSurpriseValues, getTokenKind } from "../../engine/bag";
import { createInitialCssState } from "../../engine/css";
import { DEFAULT_GAME_MODE } from "../../engine/game-mode";
import { createInitialLabState } from "../../engine/lab";
import { createInitialPowerState } from "../../engine/power";
import { createInitialRoundState, triggerEndGame } from "../../engine/round";
import { createInitialTimersState } from "../../engine/timers";

const data = new Map<string, string>();
let useGameStore: typeof import("../game-store").useGameStore;
let getEndGameSummary: typeof import("../game-store").getEndGameSummary;

beforeAll(async () => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  vi.stubGlobal("window", { localStorage });
  ({ getEndGameSummary, useGameStore } = await import("../game-store"));
});

describe("game store", () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
    useGameStore.getState().setLanguage("polish");
    useGameStore.getState().setSoundEnabled(true);
    useGameStore.getState().setKeepScreenAwake(true);
    data.clear();
  });

  it("saves the previous game state and persists it", () => {
    const before = useGameStore.getState().bag.slice();
    useGameStore.getState().updateGame({ bag: [] });
    expect(useGameStore.getState().history[0].bag).toEqual(before);
    const saved = JSON.parse(data.get("nemesis-lockdown-assistant:v1") ?? "null");
    expect(saved.version).toBe(10);
    expect(saved.state.history[0].bag).toEqual(before);
  });

  it("migrates a version 9 game and its Undo snapshots without redealing any game state", async () => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(0, { name: "Ada", character: "hacker" });
    game.updateGame({ gameStage: "players-stage" });
    const key = "nemesis-lockdown-assistant:v1";
    const saved = JSON.parse(data.get(key) ?? "null");
    saved.version = 9;
    delete saved.state.gameMode;
    saved.state.history.forEach((previous: { gameMode?: unknown }) => { delete previous.gameMode; });
    data.set(key, JSON.stringify(saved));
    await useGameStore.persist.rehydrate();

    const state = useGameStore.getState();
    expect(state.gameMode).toEqual(DEFAULT_GAME_MODE);
    expect(state.history.every(({ gameMode }) => gameMode === DEFAULT_GAME_MODE)).toBe(true);
    expect(state.contingency).toEqual(saved.state.contingency);
    expect(state.lab).toEqual(saved.state.lab);
    expect(state.endgame).toEqual(saved.state.endgame);
    state.undo();
    expect(useGameStore.getState().gameMode).toEqual(DEFAULT_GAME_MODE);
  });

  it("applies the selected modes at game start and persists them through reload and Undo", async () => {
    const game = useGameStore.getState();
    const gameMode = { cooperative: true, alienRace: "intruders", boardSide: "mars-surface" } as const;
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(1, { name: "Ada", character: "hacker" });
    game.setGameMode(gameMode);
    game.updateGame({ gameStage: "players-stage" });
    game.setGameMode(DEFAULT_GAME_MODE);
    const state = useGameStore.getState();
    expect(state.gameMode).toEqual(gameMode);
    expect(state.contingency.playerPlans).toEqual({});
    expect(state.contingency.activePlanRevealed).toBe(false);
    expect(state.contingency.revealedNeutralPlans).toHaveLength(1);
    expect(state.lab.weaknesses.every(({ discovered }) => !discovered)).toBe(true);
    expect(state.bag.every((token) => token === "blank" || "surprise" in token)).toBe(true);
    const plan = state.takePlanFromNeutralPool(1, () => 0);
    expect(useGameStore.getState().contingency.revealedNeutralPlans).toEqual([
      ...(state.contingency.revealedNeutralPlans ?? []), plan,
    ]);

    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().gameMode).toEqual(gameMode);
    game.undo();
    expect(useGameStore.getState().contingency).toEqual(state.contingency);
    game.undo();
    expect(useGameStore.getState().gameMode).toEqual(gameMode);
    game.undo();
    expect(useGameStore.getState().gameMode).toEqual(DEFAULT_GAME_MODE);
    game.setGameMode(gameMode);
    game.resetGame();
    expect(useGameStore.getState().gameMode).toEqual(DEFAULT_GAME_MODE);
  });

  it.each([false, true])("applies AutoDoc atomically at the new round only with cooperative=%s", (cooperative) => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(0, { name: "Ada", character: "hacker" });
    game.upsertPlayer(4, { name: "Ola", character: "rabbit" });
    game.setGameMode({ ...DEFAULT_GAME_MODE, cooperative });
    game.updateGame({ gameStage: "players-stage", bag: [] });
    game.setPlayerStatus(4, "dead");
    game.updateGame({ bag: [] });

    const confirmation = { corpsePlayerIds: [4], medbayOperational: true };
    game.startEventPhase();
    while (useGameStore.getState().round.eventStep !== "colony-development") {
      game.nextEventStep(() => 0, confirmation);
    }
    game.resolveEventStep("colony-development", () => 0);
    expect(useGameStore.getState().players[4]?.status).toBe("dead");
    game.continueEventStep("colony-development", confirmation);
    expect(useGameStore.getState().round).toMatchObject({ phase: "player-phase", roundNumber: 2 });
    expect(useGameStore.getState().players[4]?.status).toBe(cooperative ? "active" : "dead");
    game.undo();
    expect(useGameStore.getState().round).toMatchObject({ phase: "event-phase", eventStep: "colony-development" });
    expect(useGameStore.getState().players[4]?.status).toBe("dead");
  });

  it("restores a saved game and its undo history", async () => {
    useGameStore.getState().updateGame({ gameStage: "players-stage", bag: [] });
    const saved = data.get("nemesis-lockdown-assistant:v1") ?? "";
    useGameStore.getState().resetGame();
    data.set("nemesis-lockdown-assistant:v1", saved);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().gameStage).toBe("players-stage");
    expect(useGameStore.getState().bag).toEqual([]);
    useGameStore.getState().undo();
    expect(useGameStore.getState().gameStage).toBe("start");
    expect(useGameStore.getState().bag).toHaveLength(10);
  });

  it("restores empty player slots in a saved game and after Undo", async () => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(1, { name: "Ada", character: "hacker" });
    game.upsertPlayer(3, { name: "Ola", character: "rabbit" });
    game.updateGame({ gameStage: "players-stage" });
    const { players } = useGameStore.getState();
    game.adjustPlayerKnowledge(3, 1);

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState().players).toStrictEqual([
      undefined, players[1], undefined, { ...players[3], knowledge: 4 }, undefined,
    ]);
    game.undo();
    expect(useGameStore.getState().players).toStrictEqual(players);
  });

  it("adds the knowledge token flag to existing saved players and undo snapshots", async () => {
    const player = { id: 2, name: "Ada", character: "rabbit", knowledge: 5 };
    const snapshot = {
      gameStage: "add-players",
      players: [null, null, player, null, null],
      availableCharacters: ["watchman"],
      bag: ["adult", null],
      unleashedStalkers: [],
    };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 1,
      state: {
        ...snapshot,
        gameStage: "players-stage",
        language: "english",
        history: [snapshot],
      },
    }));

    await useGameStore.persist.rehydrate();
    const updatedPlayer = { ...player, knowledgeTokenActive: false, status: "active" };
    expect(useGameStore.getState().players).toEqual([undefined, undefined, updatedPlayer, undefined, undefined]);
    expect(useGameStore.getState().bag).toEqual(addSurpriseValues(["adult", "blank"]));
    useGameStore.getState().undo();
    expect(useGameStore.getState().gameStage).toBe("add-players");
    expect(useGameStore.getState().players[2]).toEqual(updatedPlayer);
  });

  it("migrates the current bag and every undo snapshot from version 2", async () => {
    const { gameStage, players } = useGameStore.getState();
    const snapshot = { gameStage, players, bag: [null, "adult"], unleashedStalkers: ["queen"] };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 2,
      state: {
        ...snapshot,
        bag: ["creeper", null],
        unleashedStalkers: ["queen", "adult"],
        language: "english",
        history: [snapshot, { ...snapshot, bag: [null] }],
      },
    }));

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState().bag).toEqual(addSurpriseValues(["creeper", "blank"]));
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen", "adult"]);
    expect(useGameStore.getState().history.map(({ bag }) => bag)).toEqual([
      addSurpriseValues(["blank", "adult"]),
      ["blank"],
    ]);
    useGameStore.getState().undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen"]);
    expect(useGameStore.getState().language).toBe("english");
  });

  it("adds the initial round, time track and one power assignment to version 3 saves and their history", async () => {
    const snapshot = {
      gameStage: "players-stage",
      players: [null, null, null, null, null],
      bag: ["queen", "blank"],
      unleashedStalkers: ["adult"],
    };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 3,
      state: { ...snapshot, language: "english", history: [{ ...snapshot, bag: ["blank"] }] },
    }));

    await useGameStore.persist.rehydrate();

    const { power, bag, timers, round, undo } = useGameStore.getState();
    expect(bag).toEqual(addSurpriseValues(["queen", "blank"]));
    expect(timers).toEqual(createInitialTimersState());
    expect(round).toEqual(createInitialRoundState());
    expect(Object.values(power.zones).filter((token) => token.isActive)).toHaveLength(2);
    undo();
    expect(useGameStore.getState()).toMatchObject({ power, timers, round, bag: ["blank"] });
  });

  it("deals a single CSS schedule across a version 4 save and all its undo snapshots", async () => {
    const { gameStage, players, bag, unleashedStalkers, power, timers, round } = useGameStore.getState();
    const snapshot = { gameStage, players, bag: bag.map(getTokenKind), unleashedStalkers, power, timers, round };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 4,
      state: {
        ...snapshot,
        gameStage: "players-stage",
        timers: { ...timers, timeSpace: 8 },
        language: "polish",
        history: [snapshot, { ...snapshot, timers: { ...timers, timeSpace: 9 } }],
      },
    }));

    await useGameStore.persist.rehydrate();

    const { css, history, undo } = useGameStore.getState();
    expect(css.tokens).toHaveLength(6);
    expect(css.tokens.every(({ revealed }) => !revealed)).toBe(true);
    expect(css).toMatchObject({ pods: { A: null, B: null, C: null }, evacuatedPlayerIds: [] });
    expect(history.map((previous) => previous.css)).toEqual([css, css]);
    undo();
    expect(useGameStore.getState()).toMatchObject({ css, timers: { timeSpace: 9 } });
  });

  it("adds encounter values to version 5 bags and preserves them through Undo and reload", async () => {
    const { gameStage, players, unleashedStalkers, power, timers, css, round } = useGameStore.getState();
    const snapshot = { gameStage, players, unleashedStalkers, power, timers, css, round };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 5,
      state: {
        ...snapshot,
        language: "polish",
        bag: ["blank", "adult"],
        history: [{ ...snapshot, bag: ["blank", "adult", "adult"] }],
      },
    }));

    await useGameStore.persist.rehydrate();

    const { bag, history, undo } = useGameStore.getState();
    expect(bag).toMatchObject(["blank", { kind: "adult", surpriseLight: 2, surpriseDark: 3 }]);
    expect(history[0].bag).toMatchObject(["blank", bag[1], { kind: "adult", surpriseLight: 3, surpriseDark: 4 }]);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().bag).toEqual(bag);
    undo();
    expect(useGameStore.getState().bag).toEqual(history[0].bag);
  });

  it("initializes the lab in version 6 saves and every Undo snapshot", async () => {
    const { gameStage, unleashedStalkers, power, timers, css, round } = useGameStore.getState();
    const player = { id: 2, name: "Ada", character: "rabbit", knowledge: 5, knowledgeTokenActive: true };
    const snapshot = {
      gameStage, unleashedStalkers, power, timers, css, round,
      players: [null, null, player, null, null],
      bag: ["blank", { kind: "adult", surpriseLight: 3, surpriseDark: 5 }],
    };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 6,
      state: {
        ...snapshot,
        language: "english",
        history: [{ ...snapshot, players: [null, null, { ...player, knowledge: 3 }, null, null] }],
      },
    }));

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState()).toMatchObject({ lab: createInitialLabState(), bag: snapshot.bag });
    expect(useGameStore.getState().players[2]).toEqual({ ...player, status: "active" });
    useGameStore.getState().undo();
    expect(useGameStore.getState().lab).toEqual(createInitialLabState());
    expect(useGameStore.getState().players[2]?.knowledge).toBe(3);
  });

  it("initializes the game for the occupied slots and undoes the setup transition", () => {
    const { upsertPlayer, updateGame, undo } = useGameStore.getState();
    const setupBag = useGameStore.getState().bag;
    updateGame({ gameStage: "add-players" });
    upsertPlayer(1, { name: "Ada", character: "hacker" });
    upsertPlayer(4, { name: "Ola", character: "cleaner" });
    const setupTimers = { ...createInitialTimersState(), timeSpace: 13 };
    const setupRound = { ...createInitialRoundState(), roundNumber: 3 };
    const setupPower = { ...createInitialPowerState(() => 0.99), backupPowerActive: true };
    const setupCss = { ...createInitialCssState(() => 0.99), tokens: [] };
    const setupLab = { ...createInitialLabState(), eggsInNest: 2, nestDiscovered: true };
    updateGame({ power: setupPower, timers: setupTimers, round: setupRound, css: setupCss, lab: setupLab });

    updateGame({ gameStage: "players-stage" });

    expect(useGameStore.getState().gameStage).toBe("players-stage");
    expect(useGameStore.getState().bag).toHaveLength(12);
    expect(useGameStore.getState().lab).toEqual(createInitialLabState());
    expect(useGameStore.getState().bag.map(getTokenKind).filter((token) => token === "adult")).toHaveLength(5);
    expect(useGameStore.getState().power.backupPowerActive).toBe(false);
    expect(useGameStore.getState().timers).toEqual(createInitialTimersState());
    expect(useGameStore.getState().round).toEqual(createInitialRoundState());
    expect(useGameStore.getState().css.tokens).toHaveLength(6);
    expect(useGameStore.getState().contingency.playerPlans[1]).toHaveLength(2);
    expect(useGameStore.getState().contingency.playerPlans[4]).toHaveLength(2);
    undo();
    expect(useGameStore.getState().gameStage).toBe("add-players");
    expect(useGameStore.getState().bag).toEqual(setupBag);
    expect(useGameStore.getState()).toMatchObject({ power: setupPower, timers: setupTimers, round: setupRound, css: setupCss, lab: setupLab });
    expect(useGameStore.getState().contingency.playerPlans).toEqual({});
  });

  it("deals the same contingency tokens across a migrated game and its in-game Undo snapshots", async () => {
    const { bag, css, lab, power, round, timers, unleashedStalkers } = useGameStore.getState();
    const player = { id: 2, name: "Ada", character: "hacker", knowledge: 0, knowledgeTokenActive: false };
    const setup = {
      gameStage: "add-players",
      players: [null, null, player, null, null],
      bag, css, lab, power, round, timers, unleashedStalkers,
    };
    const playing = { ...setup, gameStage: "players-stage" };
    data.set("nemesis-lockdown-assistant:v1", JSON.stringify({
      version: 7,
      state: {
        ...playing,
        css: { ...css, evacuatedPlayerIds: [2] },
        language: "polish",
        history: [setup, playing],
      },
    }));

    await useGameStore.persist.rehydrate();

    const { contingency, players, history, undo } = useGameStore.getState();
    expect(contingency.playerPlans[2]).toHaveLength(1);
    expect(contingency.activePlanRevealed).toBe(false);
    expect(players[2]?.status).toBe("css");
    expect(history[0].contingency.playerPlans).toEqual({});
    expect(history[1].contingency).toEqual(contingency);
    undo();
    expect(useGameStore.getState().players[2]?.status).toBe("active");
    expect(useGameStore.getState().contingency).toEqual(contingency);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().contingency).toEqual(contingency);
  });

  it("persists draws and returns tokens on death in a single undoable change", async () => {
    const { updateGame, upsertPlayer, setPlayerStatus, takePlanFromNeutralPool, undo } = useGameStore.getState();
    updateGame({ gameStage: "add-players" });
    upsertPlayer(3, { name: "Ada", character: "hacker" });
    updateGame({ gameStage: "players-stage" });
    const { contingency: initial } = useGameStore.getState();
    const drawnPlan = takePlanFromNeutralPool(3, () => 0);
    const { contingency: drawn, history } = useGameStore.getState();
    expect(drawnPlan).toBe(initial.neutralPool[0]);
    expect(drawn.playerPlans[3]).toHaveLength(2);

    setPlayerStatus(3, "dead");
    setPlayerStatus(3, "dead");
    expect(takePlanFromNeutralPool(3)).toBeUndefined();
    const dead = useGameStore.getState();
    expect(dead.players[3]?.status).toBe("dead");
    expect(dead.round).toMatchObject({ phase: "endgame", endGameReason: "time_expired" });
    expect(dead.timers.timeSpace).toBe(0);
    expect(dead.contingency).toEqual({
      ...drawn,
      playerPlans: { 3: [] },
      neutralPool: [...drawn.neutralPool, ...drawn.playerPlans[3]],
    });
    expect(dead.history).toHaveLength(history.length + 1);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().contingency).toEqual(dead.contingency);
    undo();
    expect(useGameStore.getState().players[3]?.status).toBe("active");
    expect(useGameStore.getState().contingency).toEqual(drawn);
    expect(useGameStore.getState().round.phase).toBe("player-phase");
    undo();
    expect(useGameStore.getState().contingency).toEqual(initial);
  });

  it("only reveals the active contingency during endgame and can undo the reveal", () => {
    const { contingency, revealActivePlan, updateGame, round, undo } = useGameStore.getState();
    revealActivePlan();
    expect(useGameStore.getState().history).toHaveLength(0);

    const changes = {
      round,
      contingency: { ...contingency, activePlan: contingency.neutralPool[0], activePlanRevealed: true },
    };
    updateGame(changes);
    expect(useGameStore.getState().contingency).toBe(contingency);

    updateGame({ round: triggerEndGame(round, "time_expired") });
    revealActivePlan();
    revealActivePlan();
    expect(useGameStore.getState().contingency).toEqual({ ...contingency, activePlanRevealed: true });
    expect(useGameStore.getState().history).toHaveLength(3);
    undo();
    expect(useGameStore.getState().contingency).toEqual(contingency);
  });

  it("moves time to the self-destruct token when the last active player takes shelter and undoes both changes", () => {
    const { updateGame, upsertPlayer, setPlayerStatus, startSelfDestruct, undo } = useGameStore.getState();
    updateGame({ gameStage: "add-players" });
    upsertPlayer(1, { name: "Ada", character: "hacker" });
    upsertPlayer(4, { name: "Ola", character: "survivor" });
    updateGame({ gameStage: "players-stage" });
    setPlayerStatus(1, "bunker");
    startSelfDestruct();
    const before = useGameStore.getState();
    expect(before.round.phase).toBe("player-phase");

    setPlayerStatus(4, "isolation");
    const ended = useGameStore.getState();
    expect(ended.round).toMatchObject({ phase: "endgame", endGameReason: "base_destroyed" });
    expect(ended.timers).toMatchObject({ timeSpace: 12, selfDestruct: { status: "yellow", space: 12 } });
    expect(getEndGameSummary(ended).players.map(({ survivedLocation }) => survivedLocation)).toEqual([true, false]);
    undo();
    expect(useGameStore.getState()).toMatchObject({ players: before.players, round: before.round, timers: before.timers });
  });

  it("advances a manual endgame only after required answers and restores the wizard after a reload and undo", async () => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(0, { name: "Ada", character: "rabbit" });
    game.upsertPlayer(2, { name: "Ola", character: "hacker" });
    game.upsertPlayer(4, { name: "Maja", character: "watchman" });
    game.updateGame({ gameStage: "players-stage" });
    game.setPlayerStatus(0, "isolation");
    game.setPlayerStatus(2, "bunker");
    game.startEventPhase();

    game.endGameManually("alarm_procedure");
    expect(useGameStore.getState().round).toMatchObject({ phase: "endgame", endGameReason: "alarm_procedure" });
    game.undo();
    expect(useGameStore.getState().round.phase).toBe("event-phase");
    game.endGameManually("alarm_procedure");
    game.setContingencyResult(0, true);
    expect(useGameStore.getState().endgame.contingencyResults).toEqual({});
    game.revealActivePlan();
    game.setContingencyResult(0, true);
    game.setContingencyResult(4, true);
    game.advanceEndGameWizard();
    expect(useGameStore.getState().endgame).toMatchObject({ step: 1, contingencyResults: { 0: true } });
    expect(useGameStore.getState().endgame.contingencyResults[4]).toBeUndefined();
    game.setContingencyResult(2, true);
    game.advanceEndGameWizard();

    game.answerFinalScan(0, "hasLarvaOnBoard", true);
    game.answerFinalScan(0, "hasInfectedContaminationCard", false);
    game.answerFinalScan(0, "drewAnyContaminationInTop4", true);
    game.answerFinalScan(2, "hasLarvaOnBoard", false);
    game.advanceEndGameWizard();
    expect(useGameStore.getState().endgame.step).toBe(2);
    game.answerFinalScan(2, "hasInfectedContaminationCard", false);
    game.advanceEndGameWizard();
    game.setObjectiveCompleted(0, true);
    game.setObjectiveCompleted(2, true);
    game.advanceEndGameWizard();

    const completed = useGameStore.getState();
    const saved = data.get("nemesis-lockdown-assistant:v1") ?? "";
    game.resetGame();
    data.set("nemesis-lockdown-assistant:v1", saved);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().endgame).toEqual(completed.endgame);
    expect(completed.endgame).toMatchObject({ step: 3, completed: true, objectiveResults: { 2: true } });
    expect(completed.endgame.objectiveResults[0]).toBeUndefined();
    expect(getEndGameSummary(useGameStore.getState())).toMatchObject({
      soleSurvivorId: 2,
      anyNemesisSurvivorAlive: false,
      players: [
        { playerId: 0, finalScanResult: "died_step_b", isWinner: false },
        { playerId: 2, finalScanResult: "survived", isWinner: true },
        { playerId: 4, survivedLocation: false, isWinner: false },
      ],
    });
    game.undo();
    expect(useGameStore.getState().endgame).toMatchObject({ step: 3, completed: false });
  });

  it("opens the wizard in a version 8 endgame and preserves its revealed contingency and undo history", async () => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(0, { name: "Ada", character: "hacker" });
    game.updateGame({ gameStage: "players-stage" });
    game.setPlayerStatus(0, "isolation");
    game.revealActivePlan();
    const expected = useGameStore.getState().contingency;
    const key = "nemesis-lockdown-assistant:v1";
    const saved = JSON.parse(data.get(key) ?? "");
    saved.version = 8;
    data.set(key, JSON.stringify(saved, (key, value) => key === "endgame" ? undefined : value));

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState()).toMatchObject({
      contingency: expected,
      round: { phase: "endgame" },
      endgame: { step: 1, completed: false },
    });
    expect(useGameStore.getState().players.slice(1)).toStrictEqual(Array(4).fill(undefined));
    game.undo();
    expect(useGameStore.getState().contingency).toEqual({ ...expected, activePlanRevealed: false });
    game.undo();
    expect(useGameStore.getState()).toMatchObject({ round: { phase: "player-phase" }, endgame: { step: 1 } });
    expect(useGameStore.getState().players.slice(1)).toStrictEqual(Array(4).fill(undefined));
  });

  it("enters endgame when the final active player evacuates in the CSS launch step", () => {
    const game = useGameStore.getState();
    game.updateGame({ gameStage: "add-players" });
    game.upsertPlayer(0, { name: "Ada", character: "hacker" });
    game.updateGame({ gameStage: "players-stage" });
    game.updateGame({ css: createInitialCssState(() => 0.99), timers: { ...createInitialTimersState(), timeSpace: 10 } });
    game.enterCssPod("A", 0);
    game.startEventPhase();
    const before = useGameStore.getState();

    game.resolveEventStep("css-launch");

    expect(useGameStore.getState()).toMatchObject({
      players: [{ id: 0, status: "css" }, undefined, undefined, undefined, undefined],
      round: { phase: "endgame", eventStep: null, endGameReason: "time_expired" },
      css: { evacuatedPlayerIds: [0] },
    });
    expect(useGameStore.getState().round.eventStepResult).toBeUndefined();
    game.undo();
    expect(useGameStore.getState()).toMatchObject({ css: before.css, players: before.players, round: before.round });
  });

  it("undoes CSS control and boarding, and skips rejected CSS actions in undo history", () => {
    const { updateGame, upsertPlayer, enterCssPod, moveCssToken, undo } = useGameStore.getState();
    const css = createInitialCssState(() => 0.99);
    const { id } = css.tokens[0];
    updateGame({ css, timers: { ...createInitialTimersState(), timeSpace: 9 } });
    upsertPlayer(0, { name: "Ada", character: "hacker" });
    const before = useGameStore.getState();

    enterCssPod("A", 0);
    expect(moveCssToken(id, 1)).toBe(true);
    enterCssPod("A", 0);
    expect(useGameStore.getState().history).toHaveLength(before.history.length + 1);
    undo();
    expect(useGameStore.getState().css).toEqual(css);

    expect(moveCssToken(id, -1)).toBe(true);
    enterCssPod("A", 0);
    enterCssPod("B", 0);
    enterCssPod("B", 7);
    expect(moveCssToken(id, -1)).toBe(false);
    expect(useGameStore.getState().history).toHaveLength(before.history.length + 2);
    expect(useGameStore.getState().css.pods.A).toBe(0);
    undo();
    expect(useGameStore.getState().css.pods.A).toBeNull();
    expect(useGameStore.getState().css.tokens[0].space).toBe(9);
    undo();
    expect(useGameStore.getState().css).toEqual(css);
  });

  it("resolves CSS before advancing time and persists the named pod outcomes and undo", async () => {
    const { updateGame, upsertPlayer, enterCssPod, startEventPhase, continueEventStep, resolveEventStep, undo } =
      useGameStore.getState();
    updateGame({ css: createInitialCssState(() => 0.99), timers: { ...createInitialTimersState(), timeSpace: 10 } });
    upsertPlayer(0, { name: "Ada", character: "hacker" });
    upsertPlayer(3, { name: "Ola", character: "watchman" });
    enterCssPod("A", 0);
    enterCssPod("C", 3);
    startEventPhase();
    const before = useGameStore.getState();

    continueEventStep("css-launch");
    expect(useGameStore.getState().round).toBe(before.round);
    resolveEventStep("css-launch");
    resolveEventStep("css-launch");
    const resolved = useGameStore.getState();
    expect(resolved.timers.timeSpace).toBe(10);
    expect(resolved.history).toHaveLength(before.history.length + 1);
    expect(resolved.css).toMatchObject({ evacuatedPlayerIds: [0], pods: { A: null, B: null, C: null } });
    expect(resolved.players[0]?.status).toBe("css");
    expect(resolved.players[3]?.status).toBe("active");
    expect(resolved.round.eventStepResult).toEqual({
      step: "css-launch",
      triggeredToken: { ...before.css.tokens[0], revealed: true },
      evacuatedIds: [0],
      returnedWithHeavyWounds: [{ playerId: 3, podId: "C" }],
    });

    const saved = data.get("nemesis-lockdown-assistant:v1") ?? "";
    useGameStore.getState().resetGame();
    data.set("nemesis-lockdown-assistant:v1", saved);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState()).toMatchObject({ css: resolved.css, round: resolved.round });
    continueEventStep("css-launch");
    expect(useGameStore.getState().round.eventStep).toBe("time-track");
    expect(useGameStore.getState().round.eventStepResult).toBeUndefined();
    undo();
    expect(useGameStore.getState().round).toEqual(resolved.round);
    undo();
    expect(useGameStore.getState()).toMatchObject({ css: before.css, round: before.round });
    expect(useGameStore.getState().players[0]?.status).toBe("active");
  });

  it("runs the event phase and records colony development with the round transition", () => {
    const { updateGame, startEventPhase, nextEventStep, undo } = useGameStore.getState();
    updateGame({ bag: addSurpriseValues(["larva", "queen"]) });

    startEventPhase();
    const steps = ["css-launch", "time-track", "alien-attacks", "fire-damage", "event-card", "colony-development"];
    for (const step of steps.slice(0, -1)) {
      expect(useGameStore.getState().round).toMatchObject({ phase: "event-phase", eventStep: step });
      nextEventStep();
    }
    const beforeDevelopment = useGameStore.getState();
    expect(beforeDevelopment.round.eventStep).toBe("colony-development");
    expect(beforeDevelopment.timers.timeSpace).toBe(14);
    expect(beforeDevelopment.bag.map(getTokenKind)).toEqual(["larva", "queen"]);

    expect(nextEventStep(() => 0)?.drawnToken).toBe("larva");
    expect(useGameStore.getState().round).toMatchObject({ roundNumber: 2, phase: "player-phase", eventStep: null });
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["queen", "adult"]);
    expect(useGameStore.getState().history).toHaveLength(beforeDevelopment.history.length + 1);
    undo();
    expect(useGameStore.getState()).toMatchObject({ round: beforeDevelopment.round, bag: beforeDevelopment.bag });
  });

  it("persists the time advance and power drop together and undoes both in one step after rehydration", async () => {
    const { updateGame, startEventPhase, nextEventStep, undo } = useGameStore.getState();
    const power = createInitialPowerState(() => 0.99);
    updateGame({ power });
    startEventPhase();
    nextEventStep();
    const beforeAdvance = useGameStore.getState();
    expect(beforeAdvance.round.eventStep).toBe("time-track");

    nextEventStep();
    expect(useGameStore.getState().timers.timeSpace).toBe(14);
    expect(useGameStore.getState().power.zones["S-02"]).toEqual({ id: 2, isActive: false });
    expect(useGameStore.getState().round).toMatchObject({ eventStep: "alien-attacks", lastStepSummary: ["power_drop"] });
    expect(useGameStore.getState().history).toHaveLength(beforeAdvance.history.length + 1);

    const saved = data.get("nemesis-lockdown-assistant:v1") ?? "";
    useGameStore.getState().resetGame();
    data.set("nemesis-lockdown-assistant:v1", saved);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().timers.timeSpace).toBe(14);
    expect(useGameStore.getState().power.zones["S-02"].isActive).toBe(false);

    undo();
    expect(useGameStore.getState()).toMatchObject({ power, timers: beforeAdvance.timers, round: beforeAdvance.round });
  });

  it("keeps the resolved time and colony steps visible until confirmation without applying them twice", async () => {
    const { updateGame, startEventPhase, continueEventStep, resolveEventStep, undo } = useGameStore.getState();
    updateGame({ power: createInitialPowerState(() => 0.99), bag: addSurpriseValues(["larva"]) });
    startEventPhase();
    continueEventStep("css-launch");
    continueEventStep("time-track");
    expect(useGameStore.getState().round.eventStep).toBe("time-track");

    resolveEventStep("time-track");
    resolveEventStep("time-track");
    expect(useGameStore.getState().timers.timeSpace).toBe(14);
    expect(useGameStore.getState().round.eventStepResult).toEqual({
      step: "time-track",
      events: [{ type: "power_drop", droppedZone: "S-02", droppedTokenId: 2 }],
      isolationOpened: false,
    });
    continueEventStep("time-track");
    continueEventStep("time-track");
    expect(useGameStore.getState().round.eventStep).toBe("alien-attacks");
    expect(useGameStore.getState().round.eventStepResult).toBeUndefined();
    continueEventStep("alien-attacks");
    continueEventStep("fire-damage");
    continueEventStep("event-card");

    resolveEventStep("colony-development", () => 0);
    resolveEventStep("colony-development", () => 0);
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["adult"]);
    expect(useGameStore.getState().round).toMatchObject({
      eventStep: "colony-development",
      roundNumber: 1,
      eventStepResult: { step: "colony-development", drawnToken: "larva" },
    });
    const saved = data.get("nemesis-lockdown-assistant:v1") ?? "";
    useGameStore.getState().resetGame();
    data.set("nemesis-lockdown-assistant:v1", saved);
    await useGameStore.persist.rehydrate();
    continueEventStep("colony-development");
    expect(useGameStore.getState().round).toMatchObject({ phase: "player-phase", roundNumber: 2 });
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["adult"]);
    undo();
    expect(useGameStore.getState().round.eventStepResult).toEqual({
      step: "colony-development", drawnToken: "larva",
    });
    undo();
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["larva"]);
    expect(useGameStore.getState().round.eventStepResult).toBeUndefined();
  });

  it("records an empty colony step so the next round can start", () => {
    const { updateGame, continueEventStep, resolveEventStep } = useGameStore.getState();
    updateGame({
      round: { ...createInitialRoundState(), phase: "event-phase", eventStep: "colony-development" },
      bag: [],
    });
    resolveEventStep("colony-development");
    expect(useGameStore.getState().round.eventStepResult).toEqual({
      step: "colony-development", drawnToken: null,
    });
    continueEventStep("colony-development");
    expect(useGameStore.getState().round.roundNumber).toBe(2);
  });

  it("ends the game immediately when the time token leaves the alarm space", () => {
    const { updateGame, startEventPhase, nextEventStep, undo } = useGameStore.getState();
    const timers = { ...createInitialTimersState(), timeSpace: 7, alarmProcedureSpace: 7, isolationOpen: true };
    updateGame({ timers });
    startEventPhase();
    nextEventStep();

    nextEventStep();
    const { history, round, timers: endedTimers } = useGameStore.getState();
    expect(endedTimers.timeSpace).toBe(6);
    expect(round).toMatchObject({ phase: "endgame", eventStep: null, endGameReason: "alarm_procedure" });
    nextEventStep();
    startEventPhase();
    expect(useGameStore.getState().history).toBe(history);

    undo();
    expect(useGameStore.getState().timers).toEqual(timers);
    expect(useGameStore.getState().round).toMatchObject({ phase: "event-phase", eventStep: "time-track" });
  });

  it("undoes zone power and backup power changes independently", () => {
    const { updateGame, toggleZonePower, restoreBackupPower, undo } = useGameStore.getState();
    const initialPower = createInitialPowerState(() => 0.99);
    updateGame({ power: initialPower });

    toggleZonePower("S-01");
    const toggledPower = useGameStore.getState().power;
    expect(toggledPower.zones["S-01"].isActive).toBe(false);
    restoreBackupPower({ "S-01": 4, "S-02": 2, "S-03": 1, elevator: 3 });
    expect(useGameStore.getState().power).toMatchObject({
      backupPowerActive: true,
      zones: { "S-03": { id: 1, isActive: true } },
    });

    undo();
    expect(useGameStore.getState().power).toEqual(toggledPower);
    undo();
    expect(useGameStore.getState().power).toEqual(initialPower);
  });

  it("undoes self-destruct, alarm and main gate actions independently", () => {
    const { startSelfDestruct, abortSelfDestruct, activateAlarmProcedure, openMainGate, undo } =
      useGameStore.getState();
    startSelfDestruct();
    expect(useGameStore.getState().timers.selfDestruct).toEqual({ status: "yellow", space: 12 });
    abortSelfDestruct();
    expect(useGameStore.getState().timers.selfDestruct.status).toBe("inactive");
    activateAlarmProcedure();
    expect(useGameStore.getState().timers).toMatchObject({ alarmProcedureSpace: 7, isolationOpen: true });
    openMainGate();
    expect(useGameStore.getState().timers.mainGateOpen).toBe(true);
    expect(useGameStore.getState().history).toHaveLength(4);

    undo();
    expect(useGameStore.getState().timers).toMatchObject({ mainGateOpen: false, alarmProcedureSpace: 7 });
    undo();
    expect(useGameStore.getState().timers).toEqual(createInitialTimersState());
    undo();
    expect(useGameStore.getState().timers.selfDestruct).toEqual({ status: "yellow", space: 12 });
    undo();
    expect(useGameStore.getState().timers).toEqual(createInitialTimersState());
  });

  it("records each colony change in Undo and restores both token pools", () => {
    const {
      updateGame, drawForEncounter, developColony, addTokenToBag, returnUnleashedToBag,
      removeUnleashed, undo,
    } = useGameStore.getState();
    updateGame({ bag: addSurpriseValues(["adult", "blank"]), unleashedStalkers: ["queen"] });

    expect(drawForEncounter(() => 0).drawnToken).toBe("adult");
    expect(developColony(() => 0).drawnToken).toBe("blank");
    addTokenToBag("larva");
    returnUnleashedToBag("queen");
    removeUnleashed("adult");

    expect(useGameStore.getState().history).toHaveLength(6);
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["blank", "adult", "larva", "queen"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual([]);
    undo();
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
    undo();
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["blank", "adult", "larva"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen", "adult"]);
    undo();
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["blank", "adult"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(addSurpriseValues(["adult", "blank"]));
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen"]);
  });

  it("does not add Undo entries for colony actions that leave the token pools unchanged", () => {
    const { updateGame, drawForEncounter, developColony, returnUnleashedToBag, removeUnleashed } =
      useGameStore.getState();
    updateGame({ bag: addSurpriseValues(["blank", "queen"]), unleashedStalkers: ["adult"] });
    const { history } = useGameStore.getState();

    expect(drawForEncounter(() => 0).isLastBlank).toBe(false);
    expect(developColony(() => 0.75).effect).toBe("check-nest");
    returnUnleashedToBag("larva");
    removeUnleashed("larva");

    expect(useGameStore.getState().history).toBe(history);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
  });

  it("records the adult added after the last blank only on confirmation", () => {
    const { updateGame, drawForEncounter, replenishAfterLastBlank, undo } = useGameStore.getState();
    updateGame({ bag: addSurpriseValues(["blank", "adult"]) });
    drawForEncounter(() => 0.75);
    const { history } = useGameStore.getState();

    expect(drawForEncounter(() => 0).isLastBlank).toBe(true);
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().history).toBe(history);

    expect(replenishAfterLastBlank()).toBe(true);
    expect(replenishAfterLastBlank()).toBe(false);
    expect(useGameStore.getState().bag.map(getTokenKind)).toEqual(["blank", "adult"]);
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
  });

  it("undoes a resolved encounter in one step and restores the exact token", () => {
    const { updateGame, triggerEncounter, undo } = useGameStore.getState();
    const adult = { kind: "adult", surpriseLight: 3, surpriseDark: 5 } as const;
    updateGame({ bag: ["blank", adult] });
    const { history } = useGameStore.getState();

    expect(triggerEncounter({ isDark: true, handSize: 3 }, () => 0.75)).toMatchObject({
      type: "stalker",
      surpriseAttack: true,
    });
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank", adult]);
    expect(useGameStore.getState().unleashedStalkers).toEqual([]);
  });

  it("commits player edits and removal through undo without saving rejected edits", () => {
    const { upsertPlayer, removePlayer, undo } = useGameStore.getState();
    upsertPlayer(0, { name: "Ada", character: "hacker" });
    upsertPlayer(1, { character: "hacker" });
    expect(useGameStore.getState().players[1]).toBeUndefined();
    expect(useGameStore.getState().history).toHaveLength(1);
    upsertPlayer(0, { character: "rabbit" });
    expect(useGameStore.getState().players[0]?.knowledge).toBe(3);

    removePlayer(0);
    expect(useGameStore.getState().players[0]).toBeUndefined();
    undo();
    expect(useGameStore.getState().players[0]?.character).toBe("rabbit");
    undo();
    expect(useGameStore.getState().players[0]?.knowledge).toBe(0);
  });

  it("persists research and undoes Knowledge and a revealed weakness together", async () => {
    const { upsertPlayer, researchObject, undo } = useGameStore.getState();
    upsertPlayer(0, { name: "Ada", character: "rabbit" });
    const { history } = useGameStore.getState();

    expect(researchObject(0, "corpse").newlyDiscoveredWeakness).toBe(true);
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    expect(useGameStore.getState().lab.weaknesses[1].discovered).toBe(true);
    expect(useGameStore.getState().players[0]?.knowledge).toBe(6);
    undo();
    expect(useGameStore.getState().lab.weaknesses[1].discovered).toBe(false);
    expect(useGameStore.getState().players[0]?.knowledge).toBe(3);
  });

  it("tracks manual lab and Knowledge edits and skips no-op actions in Undo", () => {
    const {
      upsertPlayer, adjustEggsInNest, setNestDiscovered,
      activateArchivesKnowledge, adjustPlayerKnowledge, undo,
    } = useGameStore.getState();
    upsertPlayer(0, { name: "Ada", character: "hacker" });
    adjustEggsInNest(-5);
    setNestDiscovered(true);
    adjustPlayerKnowledge(0, 1);
    activateArchivesKnowledge(0);
    const { history } = useGameStore.getState();

    adjustEggsInNest(-1);
    setNestDiscovered(true);
    activateArchivesKnowledge(0);
    expect(useGameStore.getState().history).toBe(history);
    expect(useGameStore.getState().lab).toMatchObject({ eggsInNest: 0, nestDiscovered: true });
    expect(useGameStore.getState().players[0]).toMatchObject({ knowledge: 3, knowledgeTokenActive: true });

    undo();
    expect(useGameStore.getState().players[0]).toMatchObject({ knowledge: 1, knowledgeTokenActive: false });
    undo();
    expect(useGameStore.getState().players[0]?.knowledge).toBe(0);
    undo();
    expect(useGameStore.getState().lab.nestDiscovered).toBe(false);
    undo();
    expect(useGameStore.getState().lab.eggsInNest).toBe(5);
  });

  it("adds a Queen egg to a hidden Nest once and undoes it with the event draw", () => {
    const { updateGame, resolveEventStep, undo } = useGameStore.getState();
    const round = { ...createInitialRoundState(), phase: "event-phase", eventStep: "colony-development" } as const;
    updateGame({ round, bag: addSurpriseValues(["queen"]) });
    const { lab, history } = useGameStore.getState();

    resolveEventStep("colony-development", () => 0);
    resolveEventStep("colony-development", () => 0);
    expect(useGameStore.getState().lab.eggsInNest).toBe(6);
    expect(useGameStore.getState().round.eventStepResult).toMatchObject({ drawnToken: "queen", queenOutcome: "egg-added" });
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    undo();
    expect(useGameStore.getState().round).toEqual(round);
    expect(useGameStore.getState().lab).toEqual(lab);
  });

  it.each([
    { hasCharacters: false, outcome: "egg-added", eggs: 6 },
    { hasCharacters: true, outcome: "encounter", eggs: 5 },
  ])("resolves the Queen in a discovered Nest with hasCharacters=$hasCharacters", ({ hasCharacters, outcome, eggs }) => {
    const { updateGame, resolveEventStep, resolveQueenNest, continueEventStep, undo } = useGameStore.getState();
    const lab = { ...createInitialLabState(), nestDiscovered: true };
    updateGame({
      round: { ...createInitialRoundState(), phase: "event-phase", eventStep: "colony-development" },
      lab,
      bag: addSurpriseValues(["queen"]),
    });

    resolveEventStep("colony-development", () => 0);
    continueEventStep("colony-development");
    const { history, round } = useGameStore.getState();
    expect(round.eventStepResult).toMatchObject({ drawnToken: "queen", queenOutcome: "check-occupancy" });
    expect(useGameStore.getState().lab).toBe(lab);

    resolveQueenNest(hasCharacters);
    resolveQueenNest(hasCharacters);
    expect(useGameStore.getState().lab.eggsInNest).toBe(eggs);
    expect(useGameStore.getState().round.eventStepResult).toMatchObject({ queenOutcome: outcome });
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    undo();
    expect(useGameStore.getState().lab.eggsInNest).toBe(5);
    expect(useGameStore.getState().round).toEqual(round);
  });

  it("undoes game changes without undoing language", () => {
    useGameStore.getState().updateGame({ gameStage: "setup01" });
    useGameStore.getState().setLanguage("english");
    expect(useGameStore.getState().history).toHaveLength(1);
    expect(useGameStore.getState().canUndo()).toBe(true);
    useGameStore.getState().undo();
    expect(useGameStore.getState().gameStage).toBe("start");
    expect(useGameStore.getState().language).toBe("english");
    expect(useGameStore.getState().canUndo()).toBe(false);
  });

  it("persists both table preferences outside Undo history", async () => {
    const { updateGame, setSoundEnabled, setKeepScreenAwake, undo, resetGame } = useGameStore.getState();
    updateGame({ gameStage: "setup01" });
    const { history } = useGameStore.getState();

    setSoundEnabled(false);
    setKeepScreenAwake(false);
    expect(useGameStore.getState().history).toBe(history);
    expect(history[0]).not.toHaveProperty("soundEnabled");
    expect(history[0]).not.toHaveProperty("keepScreenAwake");

    const storageKey = "nemesis-lockdown-assistant:v1";
    const saved = data.get(storageKey) ?? "";
    setSoundEnabled(true);
    setKeepScreenAwake(true);
    data.set(storageKey, saved);
    await useGameStore.persist.rehydrate();

    undo();
    expect(useGameStore.getState()).toMatchObject({
      gameStage: "start",
      history: [],
      soundEnabled: false,
      keepScreenAwake: false,
    });
    resetGame();
    expect(useGameStore.getState()).toMatchObject({ soundEnabled: false, keepScreenAwake: false });
  });

  it("enables both table preferences for a saved game from before quick settings", async () => {
    const storageKey = "nemesis-lockdown-assistant:v1";
    useGameStore.getState().updateGame({ gameStage: "setup01" });
    const saved = JSON.parse(data.get(storageKey) ?? "null");
    delete saved.state.soundEnabled;
    delete saved.state.keepScreenAwake;
    data.set(storageKey, JSON.stringify(saved));

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState()).toMatchObject({
      gameStage: "setup01",
      soundEnabled: true,
      keepScreenAwake: true,
    });
  });

  it("keeps only the last 30 snapshots", () => {
    for (let i = 0; i < 35; i++) {
      useGameStore.getState().updateGame({ bag: Array(i).fill("blank") });
    }
    expect(useGameStore.getState().history).toHaveLength(30);
    expect(useGameStore.getState().history[0].bag).toHaveLength(4);
  });

  it("resets the game and history while preserving the language", () => {
    useGameStore.getState().setLanguage("english");
    useGameStore.getState().updateGame({ gameStage: "players-stage", bag: [] });
    useGameStore.getState().adjustEggsInNest(-2);
    useGameStore.getState().resetGame();
    const state = useGameStore.getState();
    expect(state.gameStage).toBe("start");
    expect(state.bag).toHaveLength(10);
    expect(state.lab).toEqual(createInitialLabState());
    expect(state.players.every((player) => player === undefined)).toBe(true);
    expect(state.history).toEqual([]);
    expect(state.language).toBe("english");
  });
});
