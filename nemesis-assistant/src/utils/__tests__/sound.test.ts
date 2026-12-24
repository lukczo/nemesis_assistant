import { afterEach, describe, expect, it, vi } from "vitest";
import { playAlarm, playClick, playCssLaunch, playEncounter, playPowerDrop, setSoundEnabled } from "../sound";

const effects = [playPowerDrop, playAlarm, playEncounter, playCssLaunch, playClick];

describe("offline sound effects", () => {
  afterEach(() => {
    setSoundEnabled(true);
    vi.unstubAllGlobals();
  });

  it("does not create an audio context while muted", () => {
    const audioContext = vi.fn();
    vi.stubGlobal("window", {});
    vi.stubGlobal("AudioContext", audioContext);
    setSoundEnabled(false);

    for (const effect of effects) expect(effect).not.toThrow();
    expect(audioContext).not.toHaveBeenCalled();
  });

  it("is safe in browsers without AudioContext", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("AudioContext", undefined);

    for (const effect of effects) expect(effect).not.toThrow();
  });

  it("is safe outside the browser", () => {
    vi.stubGlobal("window", undefined);

    for (const effect of effects) expect(effect).not.toThrow();
  });
});
