/**
 * Fuente bitmap propia (art-src/font/*.font):
 *
 *   font <nombre> <altoCelda> <base>
 *   glyph A            ← carácter (o "space")
 *   .000.              ← <altoCelda> filas, '0' = píxel encendido, ancho variable
 *
 * Se convierte en un atlas PNG (glifos blancos, se tiñen en el juego) + XML BMFont para Phaser.
 */
export interface FontDef {
  name: string;
  cellHeight: number;
  base: number;
  glyphs: { ch: string; rows: string[] }[];
}

export function parseFont(source: string, file = '<font>'): FontDef {
  let def: FontDef | null = null;
  let current: string[] | null = null;
  source.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.replace(/\s+$/, '');
    if (line === '' || line.startsWith('#')) {
      current = null;
      return;
    }
    if (line.startsWith('font ')) {
      const [, name, h, base] = line.split(/\s+/);
      def = { name: name ?? 'font', cellHeight: Number(h), base: Number(base), glyphs: [] };
      return;
    }
    if (!def) throw new Error(`${file}:${n + 1}: falta la línea "font"`);
    const d: FontDef = def;
    if (line.startsWith('glyph ')) {
      const token = line.slice(6);
      current = [];
      d.glyphs.push({ ch: token === 'space' ? ' ' : token, rows: current });
      return;
    }
    if (!current) throw new Error(`${file}:${n + 1}: fila fuera de un glifo`);
    (current as string[]).push(line);
  });
  if (!def) throw new Error(`${file}: vacío`);
  const d: FontDef = def;
  for (const g of d.glyphs) {
    if (g.rows.length !== d.cellHeight)
      throw new Error(
        `${file}: "${g.ch}" tiene ${g.rows.length} filas (se esperaban ${d.cellHeight})`,
      );
    const w = g.rows[0]?.length ?? 0;
    if (g.rows.some((r) => r.length !== w))
      throw new Error(`${file}: "${g.ch}" tiene filas de distinto ancho`);
  }
  return d;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildFont(def: FontDef): {
  width: number;
  height: number;
  rgba: Uint8Array;
  xml: string;
} {
  const pad = 1;
  const width = def.glyphs.reduce((n, g) => n + (g.rows[0]?.length ?? 0) + pad, 0);
  const height = def.cellHeight;
  const rgba = new Uint8Array(width * height * 4);
  const chars: string[] = [];
  let x = 0;
  for (const g of def.glyphs) {
    const w = g.rows[0]?.length ?? 0;
    g.rows.forEach((row, y) =>
      [...row].forEach((c, gx) => {
        if (c !== '0') return;
        const o = (y * width + x + gx) * 4;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = rgba[o + 3] = 255;
      }),
    );
    chars.push(
      `    <char id="${g.ch.codePointAt(0)}" x="${x}" y="0" width="${w}" height="${height}" xoffset="0" yoffset="0" xadvance="${w + 1}" page="0" chnl="15" />`,
    );
    x += w + pad;
  }
  const xml = [
    '<?xml version="1.0"?>',
    '<font>',
    `  <info face="${esc(def.name)}" size="${def.cellHeight}" bold="0" italic="0" charset="" unicode="1" stretchH="100" smooth="0" aa="1" padding="0,0,0,0" spacing="1,1" />`,
    `  <common lineHeight="${def.cellHeight + 2}" base="${def.base}" scaleW="${width}" scaleH="${height}" pages="1" packed="0" />`,
    '  <pages>',
    `    <page id="0" file="${esc(def.name)}.png" />`,
    '  </pages>',
    `  <chars count="${def.glyphs.length}">`,
    ...chars,
    '  </chars>',
    '</font>',
    '',
  ].join('\n');
  return { width, height, rgba, xml };
}
