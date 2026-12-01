// Sounds, synthesised with WebAudio — no audio files, nothing to download. The context
// is created on the first key or click, so a silent screenshot run stays silent.
let context = null;

function audioContext() {
  if (context) return context;
  try {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
  } catch {
    return null;
  }
  return context;
}

/** Unlock (or create) the audio context from a user gesture. */
export function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, duration, type, volume, slideTo) {
  const ctx = audioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

/** A wooden thunk when the axe lands. */
export function playChop() {
  tone(150, 0.09, 'triangle', 0.16, 70);
}

/** A bright tick when something is gathered. */
export function playPickup() {
  tone(880, 0.08, 'sine', 0.1, 1320);
}

/** A warm two-note chime when something is crafted. */
export function playCraft() {
  tone(523, 0.12, 'sine', 0.12);
  setTimeout(() => tone(784, 0.16, 'sine', 0.12), 90);
}

/** A low thud when the forager is hurt. */
export function playHurt() {
  tone(110, 0.22, 'sawtooth', 0.18, 55);
}

/** A low growl when a wolf falls. */
export function playWolfDown() {
  tone(220, 0.3, 'sawtooth', 0.12, 60);
}

/** A soft pop when food is eaten. */
export function playEat() {
  tone(660, 0.07, 'sine', 0.09, 990);
}

/** A rising arpeggio for surviving the vale. */
export function playWin() {
  [523, 659, 784, 1047].forEach((freq, index) => setTimeout(() => tone(freq, 0.22, 'sine', 0.12), index * 110));
}
