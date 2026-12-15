import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { World } from '../sim/World';
import { OBJECT_ORIGIN } from './assets';
import { hex } from './colors';
import { depthFor, tileToScreen, TILE_H, TILE_W } from './iso';
import { frameIndex } from './sprites';

const C = renderConfig.colors;

/** Objetos dinámicos: cajas de refuerzo (radio de Brooks) y petardos/bengalas en el piso. */
export class WorldDecor {
  private readonly crates = new Map<number, Phaser.GameObjects.Image>();
  private readonly flashes: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.flashes = scene.add.graphics().setDepth(renderConfig.lighting.depth + 0.5);
  }

  update(world: World, deltaMs: number): void {
    this.time += deltaMs / 1000;
    for (const p of world.loot) {
      if (p.houseId >= 0) continue;
      let img = this.crates.get(p.id);
      if (!img) {
        const s = tileToScreen(p.pos.x, p.pos.y);
        img = this.scene.add
          .image(s.x, s.y, 'objects', frameIndex(this.scene, 'objects', 'cabinet-0'))
          .setOrigin(OBJECT_ORIGIN.x, OBJECT_ORIGIN.y)
          .setScale(0.7)
          .setTint(hex(C.loot))
          .setDepth(depthFor(p.pos.x, p.pos.y, 0.2));
        this.crates.set(p.id, img);
      }
      img.setAlpha(p.looted ? 0.35 : 1);
    }
    // Petardos y bengalas: destello en el piso (por encima de la oscuridad: emiten luz).
    this.flashes.clear();
    for (const t of world.thrown) {
      const s = tileToScreen(t.pos.x, t.pos.y);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 12);
      this.flashes.fillStyle(
        hex(t.kind === 'flare' ? C.grappleRing : C.thrown),
        0.25 + 0.35 * pulse,
      );
      this.flashes.fillEllipse(s.x, s.y, TILE_W * 1.5, TILE_H * 1.5);
    }
  }
}
