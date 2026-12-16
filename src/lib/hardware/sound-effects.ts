// Enterprise Restaurant POS Sound Engine — High-Volume Multi-Strike Kitchen Bell & Buzzer

let globalAudioCtx: AudioContext | null = null;
let isAudioUnlocked = false;
let sharedBellAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  try {
    if (!globalAudioCtx) {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        globalAudioCtx = new AudioCtxClass();
      }
    }

    if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
      globalAudioCtx.resume().then(() => {
        isAudioUnlocked = true;
      }).catch(() => {});
    }

    return globalAudioCtx;
  } catch {
    return null;
  }
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Generates a loud, piercing, multi-strike metallic bell + buzzer WAV Data URI
 * engineered to cut through busy kitchen and café counter noise.
 */
function createHardKitchenBellWavDataUri(): string {
  const sampleRate = 22050;
  const duration = 1.35;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Three hard hits: t = 0.00s, 0.28s, 0.56s (ascending urgent pitch on 3rd strike)
  const strikes = [
    { start: 0.0, f1: 1480, f2: 2217.46, f3: 2960 },
    { start: 0.28, f1: 1480, f2: 2217.46, f3: 2960 },
    { start: 0.56, f1: 1760, f2: 2637.02, f3: 3520 },
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let mixed = 0;

    for (const strike of strikes) {
      if (t >= strike.start) {
        const dt = t - strike.start;
        const env = Math.exp(-3.2 * dt);
        // Sharp metallic attack transient + punchy odd-harmonic square edge + bright bell partials
        const sqEdge = Math.sign(Math.sin(2 * Math.PI * strike.f1 * dt)) * 0.45;
        const tone1 = Math.sin(2 * Math.PI * strike.f1 * dt) * 0.85;
        const tone2 = Math.sin(2 * Math.PI * strike.f2 * dt) * 0.75;
        const tone3 = Math.sin(2 * Math.PI * strike.f3 * dt) * 0.55;
        const clickPunch = dt < 0.015 ? Math.sin(2 * Math.PI * 3800 * dt) * 0.6 : 0;
        mixed += (tone1 + tone2 + tone3 + sqEdge + clickPunch) * env;
      }
    }

    // Soft-saturated loud limiting so POS/tablet speakers play near full RMS without harsh wrap
    const boosted = Math.tanh(mixed * 1.6) * 0.96;
    const intSample = Math.max(-1, Math.min(1, boosted)) * 0x7fff;
    view.setInt16(44 + i * 2, intSample, true);
  }

  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

function createHardWaiterAlertWavDataUri(): string {
  const sampleRate = 22050;
  const duration = 0.85;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  writeString(view, 36, 'data');
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const gate = t < 0.35 ? 1 : t > 0.42 ? 1 : 0;
    const localT = t >= 0.42 ? t - 0.42 : t;
    const env = gate * Math.exp(-3.0 * localT);
    const tone =
      Math.sin(2 * Math.PI * 1567.98 * localT) * 0.8 +
      Math.sin(2 * Math.PI * 2349.32 * localT) * 0.7 +
      Math.sign(Math.sin(2 * Math.PI * 1567.98 * localT)) * 0.35;
    const limited = Math.tanh(tone * 1.5) * 0.95 * env;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, limited)) * 0x7fff, true);
  }

  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

const bellDataUri = typeof window !== 'undefined' ? createHardKitchenBellWavDataUri() : '';
const alertDataUri = typeof window !== 'undefined' ? createHardWaiterAlertWavDataUri() : '';

function getSharedBellAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedBellAudio) {
    sharedBellAudio = document.getElementById('restro-pos-bell-audio') as HTMLAudioElement;
    if (!sharedBellAudio) {
      sharedBellAudio = document.createElement('audio');
      sharedBellAudio.id = 'restro-pos-bell-audio';
      sharedBellAudio.src = bellDataUri;
      sharedBellAudio.preload = 'auto';
      sharedBellAudio.style.display = 'none';
      document.body.appendChild(sharedBellAudio);
    }
  }
  return sharedBellAudio;
}

export function unlockAudio(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        isAudioUnlocked = true;
      }).catch(() => {});
    }

    const audio = getSharedBellAudio();
    if (audio) {
      audio.volume = 1.0;
      const p = audio.play();
      if (p !== undefined) {
        p.then(() => {
          audio.pause();
          audio.currentTime = 0;
          isAudioUnlocked = true;
        }).catch(() => {});
      }
    }
    isAudioUnlocked = true;
    return true;
  } catch {
    return false;
  }
}

// Global auto-unlock listeners on first user gesture anywhere
if (typeof window !== 'undefined') {
  const unlockEvents = ['click', 'touchstart', 'keydown', 'pointerdown', 'mousedown'];
  const unlockHandler = () => {
    unlockAudio();
    unlockEvents.forEach((evt) => window.removeEventListener(evt, unlockHandler));
  };

  unlockEvents.forEach((evt) => {
    window.addEventListener(evt, unlockHandler, { once: true, passive: true });
  });
}

export function playOrderBellSound() {
  if (typeof window === 'undefined') return;

  unlockAudio();

  // 1. Play loud multi-strike WAV via persistent pre-armed DOM audio tag
  try {
    const domAudio = getSharedBellAudio();
    if (domAudio) {
      domAudio.currentTime = 0;
      domAudio.volume = 1.0;
      const p = domAudio.play();
      if (p !== undefined) {
        p.catch(() => {});
      }
    }
  } catch {}

  // 2. Layered Web Audio API Hard Metallic Strike through DynamicsCompressor for maximum speaker punch
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(0, ctx.currentTime);
    compressor.ratio.setValueAtTime(12, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.15, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.25, ctx.currentTime);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    const now = ctx.currentTime;
    const strikes = [
      { offset: 0.0, fMain: 1480, fOver: 2960 },
      { offset: 0.28, fMain: 1480, fOver: 2960 },
      { offset: 0.56, fMain: 1760, fOver: 3520 },
    ];

    for (const strike of strikes) {
      const t0 = now + strike.offset;

      // Hard sawtooth/square metallic edge
      const oscHard = ctx.createOscillator();
      const gainHard = ctx.createGain();
      oscHard.type = 'sawtooth';
      oscHard.frequency.setValueAtTime(strike.fMain, t0);
      gainHard.gain.setValueAtTime(0.85, t0);
      gainHard.gain.exponentialRampToValueAtTime(0.005, t0 + 0.35);
      oscHard.connect(gainHard);
      gainHard.connect(compressor);
      oscHard.start(t0);
      oscHard.stop(t0 + 0.36);

      // Piercing upper bell partial
      const oscBell = ctx.createOscillator();
      const gainBell = ctx.createGain();
      oscBell.type = 'triangle';
      oscBell.frequency.setValueAtTime(strike.fOver, t0);
      gainBell.gain.setValueAtTime(0.95, t0);
      gainBell.gain.exponentialRampToValueAtTime(0.005, t0 + 0.52);
      oscBell.connect(gainBell);
      gainBell.connect(compressor);
      oscBell.start(t0);
      oscBell.stop(t0 + 0.54);
    }
  } catch {}
}

export function playWaiterCallSound() {
  if (typeof window === 'undefined') return;

  unlockAudio();

  try {
    const audio = new Audio(alertDataUri || createHardWaiterAlertWavDataUri());
    audio.volume = 1.0;
    audio.play().catch(() => {});
  } catch {}

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    [1567.98, 2349.32].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + idx * 0.16;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.95, startTime);
      gain.gain.exponentialRampToValueAtTime(0.005, startTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.46);
    });
  } catch {}
}

export { isAudioUnlocked };
