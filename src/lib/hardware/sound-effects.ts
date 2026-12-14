// Enterprise Restaurant POS Sound Engine with Triple-Redundancy (DOM Audio, Web Audio & HTML5 Audio)

let globalAudioCtx: AudioContext | null = null;
let isAudioUnlocked = false;
let sharedBellAudio: HTMLAudioElement | null = null;
let sharedAlertAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  try {
    if (!globalAudioCtx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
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
  } catch (err) {
    return null;
  }
}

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
  } catch (e) {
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

// Generate a synthetic WAV service bell chime encoded as Data URI
function createBellWavDataUri(freq1 = 1046.50, freq2 = 1318.51, duration = 1.2): string {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  // RIFF identifier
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

  // High clarity restaurant bell harmonics with exponential decay
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const decay = Math.exp(-3.5 * t);
    const sample = (0.55 * Math.sin(2 * Math.PI * freq1 * t) + 0.45 * Math.sin(2 * Math.PI * freq2 * t)) * decay;
    const intSample = Math.max(-1, Math.min(1, sample)) * 0x7fff;
    view.setInt16(44 + i * 2, intSample, true);
  }

  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

const bellDataUri = typeof window !== 'undefined' ? createBellWavDataUri(1046.50, 1318.51, 1.2) : '';
const alertDataUri = typeof window !== 'undefined' ? createBellWavDataUri(880, 1174.66, 0.6) : '';

export function playOrderBellSound() {
  if (typeof window === 'undefined') return;

  unlockAudio();

  // 1. Play persistent pre-armed DOM audio tag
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
  } catch (e) {}

  // 2. Play fresh HTML5 Audio instance
  try {
    const audio = new Audio(bellDataUri || createBellWavDataUri(1046.50, 1318.51, 1.2));
    audio.volume = 1.0;
    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {});
    }
  } catch (e) {}

  // 3. Web Audio Oscillator Bell harmonics (C6 & E6)
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1046.50, now); // C6
    gain1.gain.setValueAtTime(0.8, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 1.2);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.51, now + 0.08); // E6
    gain2.gain.setValueAtTime(0.9, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 1.5);
  } catch (err) {}
}

export function playWaiterCallSound() {
  if (typeof window === 'undefined') return;

  unlockAudio();

  try {
    const audio = new Audio(alertDataUri || createBellWavDataUri(880, 1174.66, 0.6));
    audio.volume = 1.0;
    audio.play().catch(() => {});
  } catch (e) {}

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    [880, 1174.66, 1760].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + idx * 0.12;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.6, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.6);
    });
  } catch (err) {}
}
