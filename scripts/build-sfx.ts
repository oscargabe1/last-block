/**
 * build-sfx: genera los efectos de sonido (WAV) desde las recetas de art-src/sfx/sounds.json
 * en public/assets/audio/sfx/. Mismas recetas = mismos archivos.
 *
 *   npm run sfx
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav, synth, type SoundDef } from './sfx/synth';

const ROOT = join(import.meta.dirname, '..');
const src = JSON.parse(readFileSync(join(ROOT, 'art-src', 'sfx', 'sounds.json'), 'utf8')) as {
  sampleRate: number;
  sounds: Record<string, SoundDef>;
};
const OUT = join(ROOT, 'public', 'assets', 'audio', 'sfx');
mkdirSync(OUT, { recursive: true });
const names = Object.keys(src.sounds);
names.forEach((name, i) => {
  const samples = synth(src.sounds[name]!, src.sampleRate, i + 1);
  writeFileSync(join(OUT, `${name}.wav`), encodeWav(samples, src.sampleRate));
  console.log(`✓ ${name}.wav (${(samples.length / src.sampleRate).toFixed(2)} s)`);
});
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ sounds: names }, null, 2) + '\n');
