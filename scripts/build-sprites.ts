/**
 * build-sprites: convierte las matrices indexadas de art-src/ (archivos .sprite) en sprite
 * sheets PNG + JSON de animaciones en public/assets/sprites/.
 *
 *   npm run sprites                 → genera las sheets
 *   npm run sprites -- --preview D  → además escribe vistas previas ×4 en la carpeta D
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { buildFont, parseFont } from './sprites/font';
import { buildSheet, parseSprite, scaleRgba, type PaletteColor } from './sprites/format';
import { encodePng } from './sprites/png';

const ROOT = join(import.meta.dirname, '..');
const ART = join(ROOT, 'art-src');
const OUT = join(ROOT, 'public', 'assets', 'sprites');

function findFiles(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return findFiles(p, ext);
    return e.name.endsWith(ext) ? [p] : [];
  });
}

function main(): void {
  const previewIdx = process.argv.indexOf('--preview');
  const previewDir = previewIdx >= 0 ? process.argv[previewIdx + 1] : undefined;
  const palette = (
    JSON.parse(readFileSync(join(ART, 'palette.json'), 'utf8')) as { colors: PaletteColor[] }
  ).colors;
  if (palette.length !== 32)
    throw new Error(`La paleta debe tener 32 colores (tiene ${palette.length})`);

  mkdirSync(OUT, { recursive: true });
  if (previewDir) mkdirSync(previewDir, { recursive: true });
  const manifest: string[] = [];
  for (const file of findFiles(ART, '.sprite').sort()) {
    const def = parseSprite(readFileSync(file, 'utf8'), relative(ROOT, file));
    const sheet = buildSheet(def, palette);
    writeFileSync(join(OUT, `${def.name}.png`), encodePng(sheet.width, sheet.height, sheet.rgba));
    writeFileSync(join(OUT, `${def.name}.json`), JSON.stringify(sheet.meta, null, 2) + '\n');
    manifest.push(def.name);
    if (previewDir) {
      const s = 4;
      writeFileSync(
        join(previewDir, `${def.name}.png`),
        encodePng(
          sheet.width * s,
          sheet.height * s,
          scaleRgba(sheet.rgba, sheet.width, sheet.height, s),
        ),
      );
    }
    console.log(`✓ ${relative(ROOT, file)} → ${def.name}.png (${sheet.meta.frames.length} frames)`);
  }
  const fonts: string[] = [];
  for (const file of findFiles(ART, '.font').sort()) {
    const def = parseFont(readFileSync(file, 'utf8'), relative(ROOT, file));
    const f = buildFont(def);
    writeFileSync(join(OUT, `${def.name}.png`), encodePng(f.width, f.height, f.rgba));
    writeFileSync(join(OUT, `${def.name}.xml`), f.xml);
    fonts.push(def.name);
    console.log(`✓ ${relative(ROOT, file)} → ${def.name}.png + .xml (${def.glyphs.length} glifos)`);
  }
  writeFileSync(
    join(OUT, 'manifest.json'),
    JSON.stringify({ sheets: manifest, fonts }, null, 2) + '\n',
  );
}

main();
