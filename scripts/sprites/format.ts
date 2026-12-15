/**
 * Formato de sprites indexados (art-src/**\/*.sprite). Ejemplo:
 *
 *   # comentario
 *   sprite brooks 16x32
 *   anim idle-down 2 3        ← nombre, cantidad de frames, fps
 *   frame idle-down 0
 *   ......0000......          ← una fila por línea, un carácter por píxel
 *   ...
 *
 * Cada carácter es la tecla de un color de art-src/palette.json; '.' es transparente.
 * Cada frame es la matriz completa: simple de leer y de editar a mano.
 */
export interface PaletteColor {
  key: string;
  name: string;
  hex: string;
}

export interface AnimDef {
  name: string;
  frames: number;
  fps: number;
}

export interface SpriteDef {
  name: string;
  width: number;
  height: number;
  anims: AnimDef[];
  /** frames[anim][i] = filas de la matriz. */
  frames: Map<string, string[][]>;
}

export const TRANSPARENT = '.';

export class SpriteFormatError extends Error {}

export function parseSprite(source: string, file = '<sprite>'): SpriteDef {
  const lines = source.split(/\r?\n/);
  let def: SpriteDef | null = null;
  let current: string[] | null = null;
  const fail = (n: number, msg: string): never => {
    throw new SpriteFormatError(`${file}:${n + 1}: ${msg}`);
  };

  lines.forEach((raw, n) => {
    const line = raw.replace(/\s+$/, '');
    if (line === '' || line.startsWith('#')) {
      current = null;
      return;
    }
    const [cmd, ...args] = line.trim().split(/\s+/);
    if (cmd === 'sprite') {
      const m = /^(\d+)x(\d+)$/.exec(args[1] ?? '');
      if (!args[0] || !m) return fail(n, 'uso: sprite <nombre> <ancho>x<alto>');
      def = {
        name: args[0],
        width: Number(m[1]),
        height: Number(m[2]),
        anims: [],
        frames: new Map(),
      };
      return;
    }
    if (!def) return fail(n, 'falta la línea "sprite" al inicio');
    const d: SpriteDef = def;
    if (cmd === 'anim') {
      const [name, frames, fps] = args;
      if (!name || !Number(frames) || !Number(fps))
        return fail(n, 'uso: anim <nombre> <frames> <fps>');
      d.anims.push({ name, frames: Number(frames), fps: Number(fps) });
      d.frames.set(name, []);
      return;
    }
    if (cmd === 'frame') {
      const [name, idx] = args;
      const list = d.frames.get(name ?? '');
      if (!list) return fail(n, `animación desconocida: ${name}`);
      if (Number(idx) !== list.length) return fail(n, `se esperaba el frame ${list.length}`);
      current = [];
      list.push(current);
      return;
    }
    if (!current) return fail(n, `línea inesperada: "${line}"`);
    if (line.length !== d.width)
      return fail(n, `la fila mide ${line.length}, se esperaban ${d.width}`);
    (current as string[]).push(line);
  });

  if (!def) throw new SpriteFormatError(`${file}: archivo vacío`);
  const d: SpriteDef = def;
  for (const a of d.anims) {
    const list = d.frames.get(a.name) ?? [];
    if (list.length !== a.frames)
      throw new SpriteFormatError(
        `${file}: ${a.name} tiene ${list.length} frames, se esperaban ${a.frames}`,
      );
    list.forEach((rows, i) => {
      if (rows.length !== d.height)
        throw new SpriteFormatError(
          `${file}: ${a.name}[${i}] mide ${rows.length} filas, se esperaban ${d.height}`,
        );
    });
  }
  return d;
}

function hexToRgb(hex: string): [number, number, number] {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export interface SheetMeta {
  key: string;
  frameWidth: number;
  frameHeight: number;
  frames: string[];
  anims: { key: string; start: number; end: number; fps: number }[];
}

/** Arma la sprite sheet (todos los frames en una fila) en RGBA y su metadata para Phaser. */
export function buildSheet(
  def: SpriteDef,
  palette: PaletteColor[],
): { width: number; height: number; rgba: Uint8Array; meta: SheetMeta } {
  const colors = new Map(palette.map((c) => [c.key, hexToRgb(c.hex)]));
  const all: { anim: string; i: number; rows: string[] }[] = [];
  for (const a of def.anims)
    (def.frames.get(a.name) ?? []).forEach((rows, i) => all.push({ anim: a.name, i, rows }));
  const width = def.width * all.length;
  const height = def.height;
  const rgba = new Uint8Array(width * height * 4);
  all.forEach((f, fi) => {
    f.rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === TRANSPARENT) return;
        const c = colors.get(ch);
        if (!c)
          throw new SpriteFormatError(
            `${def.name} ${f.anim}[${f.i}] (${x},${y}): color "${ch}" no está en la paleta`,
          );
        const o = (y * width + fi * def.width + x) * 4;
        rgba[o] = c[0];
        rgba[o + 1] = c[1];
        rgba[o + 2] = c[2];
        rgba[o + 3] = 255;
      });
    });
  });
  let start = 0;
  const anims = def.anims.map((a) => {
    const r = { key: `${def.name}-${a.name}`, start, end: start + a.frames - 1, fps: a.fps };
    start += a.frames;
    return r;
  });
  return {
    width,
    height,
    rgba,
    meta: {
      key: def.name,
      frameWidth: def.width,
      frameHeight: def.height,
      frames: all.map((f) => `${f.anim}-${f.i}`),
      anims,
    },
  };
}

/** Escala entera (vecino más cercano) para vistas previas. */
export function scaleRgba(rgba: Uint8Array, w: number, h: number, s: number): Uint8Array {
  const out = new Uint8Array(w * s * h * s * 4);
  for (let y = 0; y < h * s; y++) {
    for (let x = 0; x < w * s; x++) {
      const si = ((Math.floor(y / s) * w + Math.floor(x / s)) * 4) | 0;
      const di = (y * w * s + x) * 4;
      out[di] = rgba[si] ?? 0;
      out[di + 1] = rgba[si + 1] ?? 0;
      out[di + 2] = rgba[si + 2] ?? 0;
      out[di + 3] = rgba[si + 3] ?? 0;
    }
  }
  return out;
}
