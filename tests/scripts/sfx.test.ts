import { describe, expect, it } from 'vitest';
import sounds from '../../art-src/sfx/sounds.json';
import { encodeWav, synth, type SoundDef } from '../../scripts/sfx/synth';

describe('efectos de sonido generados', () => {
  it('cada receta produce audio no silencioso, sin saturar, de la duración indicada', () => {
    for (const [name, def] of Object.entries(sounds.sounds) as [string, SoundDef][]) {
      const s = synth(def, sounds.sampleRate);
      expect(s.length, name).toBe(Math.round(def.duration * sounds.sampleRate));
      const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, name).toBeGreaterThan(0.05);
      expect(peak, name).toBeLessThanOrEqual(0.95 + 1e-6);
    }
  });

  it('es determinista', () => {
    const def = sounds.sounds.pistol as SoundDef;
    expect(synth(def, 22050, 3)).toEqual(synth(def, 22050, 3));
  });

  it('escribe un WAV PCM válido', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1]), 22050);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(40)).toBe(6);
    expect(wav.readInt16LE(46)).toBe(32767);
  });
});
