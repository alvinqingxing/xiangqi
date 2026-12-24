let audioCtx: AudioContext | null = null;
let cachedWoodNoiseBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getWoodNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedWoodNoiseBuffer && cachedWoodNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedWoodNoiseBuffer;
  }
  const bufferSize = Math.floor(ctx.sampleRate * 0.02);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
  }
  cachedWoodNoiseBuffer = buffer;
  return buffer;
}

function playWoodClick(pitch = 420, gainVal = 0.18, decay = 0.065) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Resonant body tone
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.42, now + decay);
  oscGain.gain.setValueAtTime(gainVal, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + decay);
  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + decay + 0.01);

  // Short crisp wooden transient (reusing cached AudioBuffer)
  const noise = ctx.createBufferSource();
  noise.buffer = getWoodNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  filter.Q.value = 2.1;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(gainVal * 0.7, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
}

export function playMoveSound() {
  playWoodClick(440, 0.17, 0.06);
}

export function playCaptureSound() {
  playWoodClick(320, 0.24, 0.085);
  window.setTimeout(() => playWoodClick(540, 0.16, 0.05), 32);
}

export function playCheckSound() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [587.33, 880].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.08);
    g.gain.setValueAtTime(0.001, now + i * 0.08);
    g.gain.linearRampToValueAtTime(0.11, now + i * 0.08 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.26);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + i * 0.08);
    osc.stop(now + i * 0.08 + 0.28);
  });
}

export function playHintSound() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(523.25, now);
  osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.11);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.08, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playGameOverSound(isVictory: boolean) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = isVictory ? [392.0, 523.25, 659.25, 783.99] : [392.0, 349.23, 293.66];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const t = now + i * 0.11;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.58);
  });
}
