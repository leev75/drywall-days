// Small synth sound effects; no audio files needed.
let ac: AudioContext | null = null;
export function ensureAudio() {
  try { ac = ac || new (window.AudioContext || (window as any).webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { /* audio unavailable */ }
}
export function blip(f: number, d = 0.08, type: OscillatorType = 'square', v = 0.08) {
  if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
}
/** A knock whose pitch depends on mass and loudness on impact strength. */
export function thud(mass: number, strength: number) {
  if (!ac) return; const v = Math.min(0.35, strength * 0.05); if (v < 0.01) return;
  const len = 0.12, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const n = ac.createBufferSource(); n.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(180, Math.min(4000, 2600 / Math.sqrt(mass + 0.3)));
  const g = ac.createGain(); g.gain.value = v; n.connect(f).connect(g).connect(ac.destination); n.start();
}
export class Whirr {
  private o?: OscillatorNode; private o2?: OscillatorNode;
  start() {
    if (!ac) return; const g = ac.createGain(); this.o = ac.createOscillator(); this.o2 = ac.createOscillator();
    this.o.type = 'sawtooth'; this.o2.type = 'square'; this.o.frequency.value = 150; this.o2.frequency.value = 303; g.gain.value = 0.035;
    this.o.connect(g); this.o2.connect(g); g.connect(ac.destination); this.o.start(); this.o2.start();
  }
  pitch(t: number) { if (this.o && this.o2) { this.o.frequency.value = 150 + t * 120 + (t > 0.62 ? 40 : 0); this.o2.frequency.value = 300 + t * 200; } }
  stop() { this.o?.stop(); this.o2?.stop(); this.o = this.o2 = undefined; }
}
/** A short burst of filtered noise: knife zip, chalk snap, gypsum crack, rasp scratch. */
export function hiss(len: number, freq: number, vol: number, q = 1.2) {
  if (!ac) return; const n = Math.max(1, Math.floor(ac.sampleRate * len)), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5);
  const s = ac.createBufferSource(); s.buffer = buf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
}
