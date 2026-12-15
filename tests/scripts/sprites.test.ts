import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildSheet, parseSprite, SpriteFormatError } from '../../scripts/sprites/format';
import { encodePng } from '../../scripts/sprites/png';

const palette = [
  { key: '0', name: 'outline', hex: '#000000' },
  { key: 'q', name: 'red', hex: '#ff0000' },
];

const SRC = `# prueba
sprite dot 3x2
anim idle 1 2
anim blink 2 8
frame idle 0
.0.
0q0
frame blink 0
...
.q.
frame blink 1
q.q
...
`;

describe('formato .sprite', () => {
  it('parsea tamaño, animaciones y frames', () => {
    const d = parseSprite(SRC);
    expect(d).toMatchObject({ name: 'dot', width: 3, height: 2 });
    expect(d.anims.map((a) => [a.name, a.frames, a.fps])).toEqual([
      ['idle', 1, 2],
      ['blink', 2, 8],
    ]);
  });

  it('reporta filas de ancho incorrecto con archivo y línea', () => {
    expect(() => parseSprite(SRC.replace('0q0', '0q00'), 'x.sprite')).toThrow(/x\.sprite:7/);
  });

  it('reporta frames faltantes', () => {
    const bad = SRC.replace('anim blink 2 8', 'anim blink 3 8');
    expect(() => parseSprite(bad)).toThrow(SpriteFormatError);
  });

  it('arma la sheet en una fila y la metadata de animaciones para Phaser', () => {
    const sheet = buildSheet(parseSprite(SRC), palette);
    expect(sheet.width).toBe(9);
    expect(sheet.height).toBe(2);
    expect(sheet.meta.anims).toEqual([
      { key: 'dot-idle', start: 0, end: 0, fps: 2 },
      { key: 'dot-blink', start: 1, end: 2, fps: 8 },
    ]);
    // Píxel (1,1) del frame 0 = rojo opaco; (0,0) transparente.
    const px = (x: number, y: number) => [
      ...sheet.rgba.slice((y * 9 + x) * 4, (y * 9 + x) * 4 + 4),
    ];
    expect(px(1, 1)).toEqual([255, 0, 0, 255]);
    expect(px(0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('falla con colores que no están en la paleta', () => {
    expect(() => buildSheet(parseSprite(SRC.replace('0q0', '0z0')), palette)).toThrow(/paleta/);
  });
});

describe('PNG', () => {
  it('genera un PNG válido con los píxeles dados', () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 0, 0, 0]);
    const png = encodePng(2, 1, rgba);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const idatLen = png.readUInt32BE(33);
    const idat = png.subarray(41, 41 + idatLen);
    expect([...inflateSync(idat)]).toEqual([0, 255, 0, 0, 255, 0, 0, 0, 0]);
  });
});

describe('fuente bitmap', () => {
  it('parsea glifos y genera XML BMFont con avance = ancho + 1', async () => {
    const { parseFont, buildFont } = await import('../../scripts/sprites/font');
    const def = parseFont('font mini 2 2\nglyph A\n0.\n00\nglyph space\n.\n.\n');
    expect(def.glyphs.map((g) => g.ch)).toEqual(['A', ' ']);
    const f = buildFont(def);
    expect(f.width).toBe(3 + 2);
    expect(f.xml).toContain(
      '<char id="65" x="0" y="0" width="2" height="2" xoffset="0" yoffset="0" xadvance="3"',
    );
    expect(f.xml).toContain('<char id="32"');
  });
});
