/** Síntesis determinista de efectos de sonido a partir de recetas (art-src/sfx/sounds.json). */
export interface Layer {
  type: 'noise' | 'tone';
  wave?: 'sine' | 'square' | 'saw' | 'triangle';
  gain: number;
  /** Frecuencia [inicio, fin] en Hz (barrido exponencial). */
  freq?: [number, number];
  /** Filtro pasa-bajos [inicio, fin] en Hz. */
  cutoff?: [number, number];
  /** Vibrato [Hz, profundidad en Hz]. */
  vibrato?: [number, number];
  /** Tremolo [Hz, profundidad 0–1]. */
  tremolo?: [number, number];
  /** Alterna con una segunda frecuencia [Hz, veces por segundo] (alarma). */
  trill?: [number, number];
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  delay?: number;
  /** Repite la capa cada N segundos (martillazos). */
  repeat?: number;
}
export interface SoundDef {
  duration: number;
  layers: Layer[];
}

/** RNG simple con semilla (mulberry32) para que el ruido sea reproducible. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function envelope(l: Layer, t: number, total: number): number {
  const a = l.attack ?? 0.005;
  const d = l.decay ?? total;
  const s = l.sustain ?? 0;
  const r = l.release ?? 0;
  if (t < 0) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 + (s - 1) * ((t - a) / d);
  const rel = total - r;
  if (r > 0 && t > rel) return s * Math.max(0, 1 - (t - rel) / r);
  return s;
}

const lerpExp = (a: number, b: number, k: number) => a * Math.pow(b / a, k);

export function synth(def: SoundDef, sampleRate: number, seed = 1): Float32Array {
  const n = Math.round(def.duration * sampleRate);
  const out = new Float32Array(n);
  def.layers.forEach((l, li) => {
    const rand = rng(seed * 7919 + li);
    let phase = 0;
    let lp = 0;
    const delay = l.delay ?? 0;
    for (let i = 0; i < n; i++) {
      const tAbs = i / sampleRate;
      let t = tAbs - delay;
      if (t < 0) continue;
      const span = def.duration - delay;
      if (l.repeat) t = t % l.repeat;
      const k = Math.min(1, (tAbs - delay) / span);
      let v: number;
      if (l.type === 'noise') {
        v = rand() * 2 - 1;
      } else {
        const [f0, f1] = l.freq ?? [440, 440];
        let f = lerpExp(f0, f1, k);
        if (l.vibrato) f += Math.sin(2 * Math.PI * l.vibrato[0] * tAbs) * l.vibrato[1];
        if (l.trill && Math.floor(tAbs * l.trill[1] * 2) % 2 === 1) f = l.trill[0];
        phase = (phase + f / sampleRate) % 1;
        switch (l.wave ?? 'sine') {
          case 'square':
            v = phase < 0.5 ? 1 : -1;
            break;
          case 'saw':
            v = phase * 2 - 1;
            break;
          case 'triangle':
            v = 1 - 4 * Math.abs(phase - 0.5);
            break;
          default:
            v = Math.sin(2 * Math.PI * phase);
        }
      }
      if (l.cutoff) {
        const fc = lerpExp(l.cutoff[0], l.cutoff[1], k);
        const alpha = 1 - Math.exp((-2 * Math.PI * fc) / sampleRate);
        lp += alpha * (v - lp);
        v = lp;
      }
      let g = l.gain * envelope(l, t, l.repeat ?? span);
      if (l.tremolo)
        g *= 1 - l.tremolo[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * l.tremolo[0] * tAbs));
      out[i] = (out[i] ?? 0) + v * g;
    }
  });
  // Normalizar suave y fade final para evitar clics.
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const norm = peak > 0.95 ? 0.95 / peak : 1;
  const fade = Math.min(n, Math.round(0.01 * sampleRate));
  for (let i = 0; i < n; i++) {
    const tail = i > n - fade ? (n - i) / fade : 1;
    out[i] = (out[i] ?? 0) * norm * tail;
  }
  return out;
}

/** WAV PCM 16 bits mono. */
export function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) =>
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2),
  );
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
