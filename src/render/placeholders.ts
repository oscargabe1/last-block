import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import { TILE_H, TILE_W } from './iso';

/** Texturas geométricas temporales (hasta M3): rombos de piso, cubos y cápsulas. */
export const TEX = {
  street: 'ph-street',
  sidewalk: 'ph-sidewalk',
  grass: 'ph-grass',
  wall: 'ph-wall',
  survivor: 'ph-survivor',
} as const;

const C = renderConfig.colors;
const hex = (c: string): number => Phaser.Display.Color.HexStringToColor(c).color;
const WALL_H = renderConfig.wallHeight;

/** Origen de la textura de cubo: centro del rombo de la base. */
export const WALL_ORIGIN = { x: 0.5, y: (TILE_H / 2 + WALL_H) / (TILE_H + WALL_H) };
export const SURVIVOR_SIZE = { w: 14, h: 28 };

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

function cubeTexture(scene: Phaser.Scene): void {
  const g = scene.make.graphics({}, false);
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  // Cara izquierda
  g.fillStyle(hex(C.wallLeft));
  g.fillPoints(
    [
      { x: 0, y: hh },
      { x: hw, y: TILE_H },
      { x: hw, y: TILE_H + WALL_H },
      { x: 0, y: hh + WALL_H },
    ].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
    true,
  );
  // Cara derecha
  g.fillStyle(hex(C.wallRight));
  g.fillPoints(
    [
      { x: hw, y: TILE_H },
      { x: TILE_W, y: hh },
      { x: TILE_W, y: hh + WALL_H },
      { x: hw, y: TILE_H + WALL_H },
    ].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
    true,
  );
  // Tapa
  diamond(g, 0, 0, hex(C.wallTop));
  g.lineStyle(1, hex(C.outline));
  g.lineBetween(hw, TILE_H, hw, TILE_H + WALL_H);
  g.generateTexture(TEX.wall, TILE_W, TILE_H + WALL_H);
  g.destroy();
}

function capsuleTexture(scene: Phaser.Scene, key: string, fill: string, highlight: string): void {
  const { w, h } = SURVIVOR_SIZE;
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

export function createPlaceholderTextures(scene: Phaser.Scene): void {
  floorTexture(scene, TEX.street, C.street, C.streetLine);
  floorTexture(scene, TEX.sidewalk, C.sidewalk, C.outline);
  floorTexture(scene, TEX.grass, C.grass, C.outline);
  cubeTexture(scene);
  capsuleTexture(scene, TEX.survivor, C.survivor, C.survivorHighlight);
}
