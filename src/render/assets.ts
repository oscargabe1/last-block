/** Assets generados por `npm run assets` (build-sprites + build-map). */
export const CHARACTER_SHEETS = ['brooks', 'kane', 'moreau', 'cruz'] as const;
export const SHEETS = [
  ...CHARACTER_SHEETS,
  'zombie',
  'floor',
  'walls',
  'walls2',
  'objects',
  'icons',
  'ui',
] as const;
export const FONT = 'pixel';
export const MAP_KEY = 'block01';
export const MAP_PATH = 'assets/maps/block01.json';

/** Medidas de los bloques (ver art-src/STYLE.md). */
export const WALL = {
  walls: { height: 48, originY: 64 / 80 },
  walls2: { height: 96, originY: 112 / 128 },
} as const;
export const OBJECT_ORIGIN = { x: 64 / 128, y: 88 / 112 };
export const ACTOR_ORIGIN = { x: 0.5, y: 30 / 32 };

/** Efectos de sonido generados por `npm run sfx` (art-src/sfx/sounds.json). */
export const SFX = [
  'pistol',
  'silenced',
  'rifle',
  'shotgun',
  'melee',
  'moan',
  'moan2',
  'grapple',
  'doorOpen',
  'doorBang',
  'windowBreak',
  'hammer',
  'carAlarm',
  'pickup',
  'death',
  'miracle',
  'click',
] as const;
export type SfxKey = (typeof SFX)[number];
