import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import { TILE_H, TILE_W } from './iso';

/** Texturas geométricas temporales (hasta M3): rombos de piso, cubos y cápsulas. */
export const TEX = {
  street: 'ph-street',
  sidewalk: 'ph-sidewalk',
  grass: 'ph-grass',
  floor: 'ph-floor',
  door: 'ph-door',
  wall: 'ph-wall',
  survivor: 'ph-survivor',
  zombie: 'ph-zombie',
  loot: 'ph-loot',
  barricade: 'ph-barricade',
} as const;

const C = renderConfig.colors;
export const hex = (c: string): number => Phaser.Display.Color.HexStringToColor(c).color;
const WALL_H = renderConfig.wallHeight;

/** Origen de la textura de cubo: centro del rombo de la base. */
export const WALL_ORIGIN = { x: 0.5, y: (TILE_H / 2 + WALL_H) / (TILE_H + WALL_H) };
export const ACTOR_SIZE = { w: 14, h: 28 };
/** Origen de las cápsulas: los pies sobre el centro del tile. */
export const ACTOR_ORIGIN = { x: 0.5, y: 1 - 2 / ACTOR_SIZE.h };

function diamond(g: Phaser.GameObjects.Graphics, ox: number, oy: number, fill: number): void {
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  g.fillStyle(fill);
  g.beginPath();
  g.moveTo(ox + hw, oy);
  g.lineTo(ox + TILE_W, oy + hh);
  g.lineTo(ox + hw, oy + TILE_H);
  g.lineTo(ox, oy + hh);
  g.closePath();
  g.fillPath();
}

function floorTexture(scene: Phaser.Scene, key: string, fill: string, edge: string): void {
  const g = scene.make.graphics({}, false);
  diamond(g, 0, 0, hex(edge));
  // Rombo interior 1 px más chico para marcar la retícula.
  g.save();
  g.translateCanvas(TILE_W / 2, TILE_H / 2);
  g.scaleCanvas((TILE_W - 4) / TILE_W, (TILE_H - 2) / TILE_H);
  g.translateCanvas(-TILE_W / 2, -TILE_H / 2);
  diamond(g, 0, 0, hex(fill));
  g.restore();
  g.generateTexture(key, TILE_W, TILE_H);
  g.destroy();
}

function quad(g: Phaser.GameObjects.Graphics, pts: [number, number][], fill: number): void {
  g.fillStyle(fill);
  g.fillPoints(
    pts.map(([x, y]) => new Phaser.Math.Vector2(x, y)),
    true,
  );
}

function cubeTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({}, false);
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  quad(
    g,
    [
      [0, hh],
      [hw, TILE_H],
      [hw, TILE_H + WALL_H],
      [0, hh + WALL_H],
    ],
    hex(C.wallLeft),
  );
  quad(
    g,
    [
      [hw, TILE_H],
      [TILE_W, hh],
      [TILE_W, hh + WALL_H],
      [hw, TILE_H + WALL_H],
    ],
    hex(C.wallRight),
  );
  diamond(g, 0, 0, hex(C.wallTop));
  g.lineStyle(1, hex(C.outline));
  g.lineBetween(hw, TILE_H, hw, TILE_H + WALL_H);
  g.generateTexture(TEX.wall, TILE_W, TILE_H + WALL_H);
  g.destroy();
}

function capsuleTexture(scene: Phaser.Scene, key: string, fill: string, highlight: string): void {
  const { w, h } = ACTOR_SIZE;
  const g = scene.make.graphics({}, false);
  g.fillStyle(hex(C.outline));
  g.fillRoundedRect(0, 0, w, h, w / 2);
  g.fillStyle(hex(fill));
  g.fillRoundedRect(1, 1, w - 2, h - 2, (w - 2) / 2);
  g.fillStyle(hex(highlight));
  g.fillRect(3, 4, 2, h - 10);
  g.generateTexture(key, w, h);
  g.destroy();
}

function lootTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({}, false);
  g.fillStyle(hex(C.outline)).fillRect(0, 0, 14, 11);
  g.fillStyle(0xffffff).fillRect(1, 1, 12, 9);
  g.fillStyle(hex(C.outline)).fillRect(1, 4, 12, 1);
  g.generateTexture(TEX.loot, 14, 11);
  g.destroy();
}

function barricadeTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({}, false);
  const wood = hex(C.barricade);
  g.lineStyle(5, hex(C.outline));
  g.lineBetween(4, 4, 36, 26);
  g.lineBetween(4, 26, 36, 4);
  g.lineStyle(3, wood);
  g.lineBetween(4, 4, 36, 26);
  g.lineBetween(4, 26, 36, 4);
  g.generateTexture(TEX.barricade, 40, 30);
  g.destroy();
}

export function createPlaceholderTextures(scene: Phaser.Scene): void {
  lootTexture(scene);
  barricadeTexture(scene);
  floorTexture(scene, TEX.street, C.street, C.streetLine);
  floorTexture(scene, TEX.sidewalk, C.sidewalk, C.outline);
  floorTexture(scene, TEX.grass, C.grass, C.outline);
  floorTexture(scene, TEX.floor, C.floor, C.outline);
  floorTexture(scene, TEX.door, C.door, C.outline);
  cubeTexture(scene);
  capsuleTexture(scene, TEX.survivor, C.survivor, C.survivorHighlight);
  capsuleTexture(scene, TEX.zombie, C.zombie, C.zombieHighlight);
}
