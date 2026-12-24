import { describe, expect, it, vi } from "vitest";
import { DEFAULT_GAME_MODE, MARS_SURFACE_DIE_FACES, rollMarsSurfaceDie } from "../game-mode";

describe("game modes", () => {
  it("defaults to the standard Lockdown setup", () => {
    expect(DEFAULT_GAME_MODE).toEqual({ cooperative: false, alienRace: "nightstalkers", boardSide: "standard" });
  });

  it.each(Array.from({ length: 12 }, (_, index) => index + 1))("rolls face %i on the Mars die", (face) => {
    expect(rollMarsSurfaceDie(() => (face - 1) / 12)).toBe(face);
    expect(rollMarsSurfaceDie(() => (face - 0.1) / 12)).toBe(face);
  });

  it("can roll with the default RNG", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      expect(rollMarsSurfaceDie()).toBe(7);
    } finally {
      random.mockRestore();
    }
  });

  it("maps the twelve equally likely rolls to the printed Mars Surface faces", () => {
    expect(MARS_SURFACE_DIE_FACES).toEqual([1, 2, 3, 4, 1, 2, 3, 4, "silence", "danger", "surface", "surface"]);
  });
});
