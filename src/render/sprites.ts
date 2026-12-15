import Phaser from 'phaser';

/** Metadata que genera scripts/build-sprites.ts junto a cada PNG. */
export interface SheetMeta {
  key: string;
  frameWidth: number;
  frameHeight: number;
  frames: string[];
  anims: { key: string; start: number; end: number; fps: number }[];
}

const BASE = 'assets/sprites/';
/** Animaciones que se reproducen una vez y se quedan en el último frame. */
const ONCE = ['-die-'];

/** Carga sheets generadas por build-sprites (PNG + JSON). Llamar en preload. */
export function preloadSheets(scene: Phaser.Scene, names: readonly string[]): void {
  for (const n of names) scene.load.json(`${n}-meta`, `${BASE}${n}.json`);
  // Las spritesheets necesitan el tamaño de frame: se encadenan tras leer el JSON.
  scene.load.on(
    Phaser.Loader.Events.FILE_COMPLETE,
    (key: string, _type: string, data: SheetMeta) => {
      if (!key.endsWith('-meta')) return;
      const name = key.slice(0, -'-meta'.length);
      if (!names.includes(name) || scene.textures.exists(name)) return;
      scene.load.spritesheet(name, `${BASE}${name}.png`, {
        frameWidth: data.frameWidth,
        frameHeight: data.frameHeight,
      });
    },
  );
}

/** Crea las animaciones de cada sheet cargada (idempotente). */
export function createSheetAnims(scene: Phaser.Scene, names: readonly string[]): void {
  for (const n of names) {
    const meta = scene.cache.json.get(`${n}-meta`) as SheetMeta | undefined;
    if (!meta) continue;
    for (const a of meta.anims) {
      if (scene.anims.exists(a.key) || a.end <= a.start) continue;
      scene.anims.create({
        key: a.key,
        frames: scene.anims.generateFrameNumbers(n, { start: a.start, end: a.end }),
        frameRate: a.fps,
        repeat: ONCE.some((k) => a.key.includes(k)) ? 0 : -1,
      });
    }
  }
}

/** Índice de frame por nombre ("windowL-0") dentro de una sheet. */
export function frameIndex(scene: Phaser.Scene, sheet: string, name: string): number {
  const meta = scene.cache.json.get(`${sheet}-meta`) as SheetMeta | undefined;
  const i = meta?.frames.indexOf(name) ?? -1;
  if (i < 0) throw new Error(`Frame ${name} no existe en ${sheet}`);
  return i;
}
