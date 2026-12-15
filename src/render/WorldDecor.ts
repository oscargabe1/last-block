import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { World } from '../sim/World';
import { depthFor, tileToScreen, TILE_H, TILE_W } from './iso';
import { hex, TEX } from './placeholders';

const C = renderConfig.colors;

/** Objetos del mundo con placeholders: puntos de loot, barricadas y objetos lanzados. */
export class WorldDecor {
  private readonly loot = new Map<number, Phaser.GameObjects.Image>();
  private readonly barricades = new Map<string, Phaser.GameObjects.Image>();
  private readonly flashes: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    world: World,
  ) {
    this.flashes = scene.add.graphics();
    this.syncLoot(world);
  }

  private syncLoot(world: World): void {
    for (const p of world.loot) {
      let img = this.loot.get(p.id);
      if (!img) {
        const s = tileToScreen(p.pos.x, p.pos.y);
        img = this.scene.add
          .image(s.x, s.y, TEX.loot)
          .setOrigin(0.5, 1)
          .setDepth(depthFor(p.pos.x, p.pos.y, 0.1));
        this.loot.set(p.id, img);
      }
      img.setTint(hex(p.looted ? C.lootLooted : C.loot));
    }
  }

  update(world: World, deltaMs: number): void {
    this.time += deltaMs / 1000;
    this.syncLoot(world);

    // Barricadas.
    const alive = new Set<string>();
    for (const b of world.grid.barricades.values()) {
      const key = `${b.x},${b.y}`;
      alive.add(key);
      let img = this.barricades.get(key);
      if (!img) {
        const s = tileToScreen(b.x, b.y);
        img = this.scene.add
          .image(s.x, s.y, TEX.barricade)
          .setOrigin(0.5, 0.8)
          .setDepth(depthFor(b.x, b.y, 0.2));
        this.barricades.set(key, img);
      }
      img.setAlpha(0.45 + 0.55 * Math.max(0, b.hp));
    }
    for (const [key, img] of this.barricades) {
      if (!alive.has(key)) {
        img.destroy();
        this.barricades.delete(key);
      }
    }

    // Petardos y bengalas: destello en el piso.
    this.flashes.clear().setDepth(Number.MAX_SAFE_INTEGER - 2);
    for (const t of world.thrown) {
      const s = tileToScreen(t.pos.x, t.pos.y);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 12);
      this.flashes.fillStyle(hex(C.thrown), 0.25 + 0.35 * pulse);
      this.flashes.fillEllipse(s.x, s.y, TILE_W * 1.5, TILE_H * 1.5);
    }
  }
}
