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
    expect(saved.version).toBe(3);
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
    const updatedPlayer = { ...player, knowledgeTokenActive: false };
    expect(useGameStore.getState().players).toEqual([undefined, undefined, updatedPlayer, undefined, undefined]);
    expect(useGameStore.getState().bag).toEqual(["adult", "blank"]);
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

    expect(useGameStore.getState().bag).toEqual(["creeper", "blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen", "adult"]);
    expect(useGameStore.getState().history.map(({ bag }) => bag)).toEqual([
      ["blank", "adult"],
      ["blank"],
    ]);
    useGameStore.getState().undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen"]);
    expect(useGameStore.getState().language).toBe("english");
  });

  it("initializes the bag for the occupied slots when starting play and undoes the setup transition", () => {
    const { upsertPlayer, updateGame, undo } = useGameStore.getState();
    const setupBag = useGameStore.getState().bag;
    updateGame({ gameStage: "add-players" });
    upsertPlayer(1, { name: "Ada", character: "hacker" });
    upsertPlayer(4, { name: "Ola", character: "cleaner" });

    updateGame({ gameStage: "players-stage" });

    expect(useGameStore.getState().gameStage).toBe("players-stage");
    expect(useGameStore.getState().bag).toHaveLength(12);
    expect(useGameStore.getState().bag.filter((token) => token === "adult")).toHaveLength(5);
    undo();
    expect(useGameStore.getState().gameStage).toBe("add-players");
    expect(useGameStore.getState().bag).toEqual(setupBag);
  });

  it("records each colony change in Undo and restores both token pools", () => {
    const {
      updateGame, drawForEncounter, developColony, addTokenToBag, returnUnleashedToBag,
      removeUnleashed, undo,
    } = useGameStore.getState();
    updateGame({ bag: ["adult", "blank"], unleashedStalkers: ["queen"] });

    expect(drawForEncounter(() => 0).drawnToken).toBe("adult");
    expect(developColony(() => 0).drawnToken).toBe("blank");
    addTokenToBag("larva");
    returnUnleashedToBag("queen");
    removeUnleashed("adult");

    expect(useGameStore.getState().history).toHaveLength(6);
    expect(useGameStore.getState().bag).toEqual(["blank", "adult", "larva", "queen"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual([]);
    undo();
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank", "adult", "larva"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen", "adult"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank", "adult"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    undo();
    expect(useGameStore.getState().bag).toEqual(["adult", "blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["queen"]);
  });

  it("does not add Undo entries for colony actions that leave the token pools unchanged", () => {
    const { updateGame, drawForEncounter, developColony, returnUnleashedToBag, removeUnleashed } =
      useGameStore.getState();
    updateGame({ bag: ["blank", "queen"], unleashedStalkers: ["adult"] });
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
    updateGame({ bag: ["blank", "adult"] });
    drawForEncounter(() => 0.75);
    const { history } = useGameStore.getState();

    expect(drawForEncounter(() => 0).isLastBlank).toBe(true);
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().history).toBe(history);

    expect(replenishAfterLastBlank()).toBe(true);
    expect(replenishAfterLastBlank()).toBe(false);
    expect(useGameStore.getState().bag).toEqual(["blank", "adult"]);
    expect(useGameStore.getState().history).toHaveLength(history.length + 1);
    undo();
    expect(useGameStore.getState().bag).toEqual(["blank"]);
    expect(useGameStore.getState().unleashedStalkers).toEqual(["adult"]);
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
      useGameStore.getState().updateGame({ bag: Array(i).fill("blank") });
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
