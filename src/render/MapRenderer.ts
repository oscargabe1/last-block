import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { MapVisual, WallVisual } from '../sim/map/tiledMap';
import type { Vec } from '../sim/math';
import type { World } from '../sim/World';
import { OBJECT_ORIGIN, WALL } from './assets';
import { depthFor, tileToScreen } from './iso';
import { frameIndex } from './sprites';

const FADE = renderConfig.fade;
const CAR_COLORS = ['red', 'blue', 'gray'];

interface WallImage {
  v: WallVisual;
  img: Phaser.GameObjects.Image;
  frame: string;
}

/**
 * Dibuja la cuadra desde el mapa de Tiled: suelo, muros (con puertas y ventanas según su
 * estado), objetos, autos de la semilla y techos. Techo y muros frontales del edificio donde
 * está el personaje bajan a alpha 0.15 en 200 ms.
 */
export class MapView {
  private readonly walls: WallImage[] = [];
  private readonly fadeGroups = new Map<number, Phaser.GameObjects.Image[]>();
  private fadedBuilding = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    world: World,
    visual: MapVisual,
  ) {
    const { grid } = world;
    // Suelo (debajo de todo).
    visual.floors.forEach((f, i) => {
      const x = i % grid.width;
      const y = (i - x) / grid.width;
      const p = tileToScreen(x, y);
      scene.add
        .image(p.x, p.y, 'floor', frameIndex(scene, 'floor', `${f}-0`))
        .setDepth(renderConfig.floorDepth)
        .setVertexRoundMode('fullAuto');
    });

    // Muros, puertas y ventanas.
    for (const v of visual.walls) {
      const p = tileToScreen(v.x, v.y);
      const frame = this.wallFrame(world, v);
      const img = scene.add
        .image(p.x, p.y, v.sheet, frameIndex(scene, v.sheet, `${frame}-0`))
        .setOrigin(0.5, WALL[v.sheet as keyof typeof WALL]?.originY ?? 0.8)
        .setDepth(depthFor(v.x, v.y));
      this.walls.push({ v, img, frame });
      if (v.front) this.group(v.buildingId).push(img);
    }

    // Objetos del mapa.
    for (const o of visual.objects)
      this.addObject(o.frame, o.center, o.tiles, o.kind === 'fireCar');
    // Autos que puso la semilla.
    for (const c of world.slotCars) {
      this.addObject(
        `car${c.slot.axis}-${CAR_COLORS[c.color] ?? 'gray'}`,
        c.slot.center,
        c.slot.tiles,
        false,
      );
    }

    // Techos (por edificio, a la altura del muro).
    for (const r of visual.roofs) {
      const h = r.floors > 1 ? WALL.walls2.height : WALL.walls.height;
      const house = world.houses.find((x) => x.id === r.buildingId);
      const top = house ? depthFor(house.rect.x + house.rect.w, house.rect.y + house.rect.h, 1) : 0;
      for (const c of r.cells) {
        const p = tileToScreen(c.x, c.y);
        const img = scene.add
          .image(p.x, p.y - h, 'floor', frameIndex(scene, 'floor', 'roof-0'))
          .setDepth(top);
        this.group(r.buildingId).push(img);
      }
    }
  }

  private group(id: number): Phaser.GameObjects.Image[] {
    let g = this.fadeGroups.get(id);
    if (!g) {
      g = [];
      this.fadeGroups.set(id, g);
    }
    return g;
  }

  private addObject(frame: string, center: Vec, tiles: Vec[], burning: boolean): void {
    const p = tileToScreen(center.x, center.y);
    const front = tiles.reduce((m, t) => Math.max(m, t.x + t.y), center.x + center.y);
    const sprite = this.scene.add
      .sprite(p.x, p.y, 'objects', frameIndex(this.scene, 'objects', `${frame}-0`))
      .setOrigin(OBJECT_ORIGIN.x, OBJECT_ORIGIN.y)
      .setDepth(front + 0.3);
    if (burning) sprite.play(`objects-${frame}`);
  }

  /** Frame del muro según el estado de puertas, barricadas y ventanas. */
  private wallFrame(world: World, v: WallVisual): string {
    if (v.kind === 'wall') return `${v.material}-plain`;
    const face = v.face ?? 'L';
    const g = world.grid;
    if (v.kind === 'window')
      return `${v.material}-window${g.window(v.x, v.y)?.broken ? 'Broken' : ''}${face}`;
    if (g.isBarricaded(v.x, v.y)) return `${v.material}-doorBarricaded${face}`;
    return `${v.material}-door${g.door(v.x, v.y)?.open ? 'Open' : 'Closed'}${face}`;
  }

  update(world: World): void {
    for (const w of this.walls) {
      if (w.v.kind === 'wall') continue;
      const frame = this.wallFrame(world, w.v);
      if (frame !== w.frame) {
        w.frame = frame;
        w.img.setFrame(frameIndex(this.scene, w.v.sheet, `${frame}-0`));
      }
    }
    const inside = world.survivor.building;
    if (inside !== this.fadedBuilding) {
      this.fade(this.fadedBuilding, 1);
      this.fade(inside, FADE.alpha);
      this.fadedBuilding = inside;
    }
  }

  private fade(buildingId: number, alpha: number): void {
    const g = this.fadeGroups.get(buildingId);
    if (!g) return;
    this.scene.tweens.add({ targets: g, alpha, duration: FADE.durationMs });
  }
}
