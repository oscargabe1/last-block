import type Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { Grid, TileKind } from '../sim/grid/Grid';
import { depthFor, tileToScreen } from './iso';
import { TEX, WALL_ORIGIN } from './placeholders';

const FLOOR_TEXTURE: Record<Exclude<TileKind, 'wall'>, string> = {
  street: TEX.street,
  sidewalk: TEX.sidewalk,
  grass: TEX.grass,
  floor: TEX.floor,
  door: TEX.door,
};

/** Dibuja la grilla con placeholders: rombos de piso y un cubo por tile de muro. */
export function renderGrid(scene: Phaser.Scene, grid: Grid): void {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const kind = grid.get(x, y);
      const p = tileToScreen(x, y);
      if (kind === 'wall') {
        // Bajo el muro también va piso para que no quede hueco al desvanecer en M3.
        scene.add
          .image(p.x, p.y, grid.buildingAt(x, y) >= 0 ? TEX.floor : TEX.sidewalk)
          .setDepth(renderConfig.floorDepth)
          .setVertexRoundMode('fullAuto');
        scene.add
          .image(p.x, p.y, TEX.wall)
          .setOrigin(WALL_ORIGIN.x, WALL_ORIGIN.y)
          .setDepth(depthFor(x, y));
      } else {
        scene.add
          .image(p.x, p.y, FLOOR_TEXTURE[kind])
          .setDepth(renderConfig.floorDepth)
          .setVertexRoundMode('fullAuto');
      }
    }
  }
}
