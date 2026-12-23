import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const data = new Map<string, string>();
let useGameStore: typeof import("../game-store").useGameStore;

beforeAll(async () => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  vi.stubGlobal("window", { localStorage });
  ({ useGameStore } = await import("../game-store"));
});

describe("game store", () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
    useGameStore.getState().setLanguage("polish");
    data.clear();
  });

  it("saves the previous game state and persists it", () => {
    const before = useGameStore.getState().bag.slice();
    useGameStore.getState().updateGame({ bag: [] });
    expect(useGameStore.getState().history[0].bag).toEqual(before);
    const saved = JSON.parse(data.get("nemesis-lockdown-assistant:v1") ?? "null");
    expect(saved.version).toBe(2);
    expect(saved.state.history[0].bag).toEqual(before);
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

  it("adds the knowledge token flag to existing saved players and undo snapshots", async () => {
    const state = useGameStore.getState();
    const player = { id: 2, name: "Ada", character: "rabbit", knowledge: 5 };
    const snapshot = {
      gameStage: "add-players",
      players: [null, null, player, null, null],
      availableCharacters: ["watchman"],
      bag: state.bag,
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
    const updatedPlayer = { ...player, knowledgeTokenActive: false };
    expect(useGameStore.getState().players).toEqual([undefined, undefined, updatedPlayer, undefined, undefined]);
    useGameStore.getState().undo();
    expect(useGameStore.getState().gameStage).toBe("add-players");
    expect(useGameStore.getState().players[2]).toEqual(updatedPlayer);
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

  it("keeps only the last 30 snapshots", () => {
    for (let i = 0; i < 35; i++) {
      useGameStore.getState().updateGame({ bag: Array(i).fill(null) });
    }
    expect(useGameStore.getState().history).toHaveLength(30);
    expect(useGameStore.getState().history[0].bag).toHaveLength(4);
  });

  it("resets the game and history while preserving the language", () => {
    useGameStore.getState().setLanguage("english");
    useGameStore.getState().updateGame({ gameStage: "players-stage", bag: [] });
    useGameStore.getState().resetGame();
    const state = useGameStore.getState();
    expect(state.gameStage).toBe("start");
    expect(state.bag).toHaveLength(10);
    expect(state.players.every((player) => player === undefined)).toBe(true);
    expect(state.history).toEqual([]);
    expect(state.language).toBe("english");
  });
});
