type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let soundEnabled = true;
let audio: AudioContext | undefined;
let output: GainNode | undefined;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  if (output) output.gain.value = enabled ? 1 : 0;
}

function play(effect: (context: AudioContext, destination: GainNode, start: number) => void): void {
  if (!soundEnabled || typeof window === "undefined") return;

  try {
    const Audio = globalThis.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Audio) return;

    if (!audio || audio.state === "closed" || !output) {
      audio = new Audio();
      output = audio.createGain();
      output.connect(audio.destination);
    }

    const context = audio;
    const destination = output;
    const schedule = () => {
      if (soundEnabled && context.state === "running") {
        effect(context, destination, context.currentTime);
      }
    };
    if (context.state === "running") schedule();
    else void context.resume().then(schedule).catch(() => undefined);
  } catch {
    // Audio is optional when the browser or device blocks it.
  }
}

function envelope(
  context: AudioContext, destination: AudioNode, start: number, attack: number, duration: number, peak: number,
): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  gain.connect(destination);
  return gain;
}

function sweep(
  context: AudioContext, destination: AudioNode, start: number, duration: number,
  fromHz: number, toHz: number, peak: number, type: OscillatorType = "sine",
): void {
  const oscillator = context.createOscillator();
  const gain = envelope(context, destination, start, 0.012, duration, peak);
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(fromHz, start);
  oscillator.frequency.exponentialRampToValueAtTime(toHz, start + duration);
  oscillator.connect(gain);
  oscillator.onended = () => gain.disconnect();
  oscillator.start(start);
  oscillator.stop(start + duration);
}

export function playPowerDrop(): void {
  play((context, destination, start) => sweep(context, destination, start, 0.42, 155, 44, 0.14, "triangle"));
}

export function playAlarm(): void {
  play((context, destination, start) => {
    for (const delay of [0, 0.14, 0.28]) {
      sweep(context, destination, start + delay, 0.105, 650, 540, 0.085, "triangle");
    }
  });
}

export function playEncounter(): void {
  play((context, destination, start) => {
    sweep(context, destination, start, 0.24, 215, 83, 0.12, "triangle");
    sweep(context, destination, start + 0.11, 0.29, 294, 72, 0.08);
  });
}

export function playCssLaunch(): void {
  play((context, destination, start) => {
    const duration = 0.53;
    const noise = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;

    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(160, start);
    filter.frequency.exponentialRampToValueAtTime(1700, start + 0.33);
    const gain = envelope(context, destination, start, 0.33, duration, 0.21);
    source.connect(filter);
    filter.connect(gain);
    source.onended = () => gain.disconnect();
    source.start(start);
  });
}

export function playClick(): void {
  play((context, destination, start) => sweep(context, destination, start, 0.047, 1050, 430, 0.07));
}
