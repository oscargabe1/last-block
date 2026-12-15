import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import survivorData from '../data/survivor.json';
import zombieData from '../data/zombies.json';
import type { Noise } from '../sim/events';
import { degToRad, type Vec } from '../sim/math';
import type { World } from '../sim/World';
import { zombieVisionRange } from '../sim/zombies/perception';
import { lerpPos } from '../render/EntityRenderer';
import { tileToScreen, TILE_H, TILE_W } from '../render/iso';
import { hex } from '../render/placeholders';

const DBG = renderConfig.debug;
const STATE_LETTER: Record<string, string> = {
  wander: 'W',
  investigate: 'I',
  chase: 'C',
  lunge: 'L',
  grapple: 'G',
  knockdown: 'K',
  stunned: 'S',
  dead: 'X',
};

/**
 * Overlay de debug en el mundo (F3): conos de visión, rutas A*, estado de cada zombie
 * y radios de ruido. Se dibuja en coordenadas de pantalla iso sobre todo lo demás.
 */
export class DebugDraw {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private noises: { noise: Noise; age: number }[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    world: World,
  ) {
    this.g = scene.add.graphics().setDepth(Number.MAX_SAFE_INTEGER);
    world.events.on('noise', (noise) => this.noises.push({ noise, age: 0 }));
  }

  update(world: World, alpha: number, visible: boolean, deltaMs: number, zoom: number): void {
    const fade = DBG.noiseFadeSeconds;
    this.noises = this.noises.filter((n) => (n.age += deltaMs / 1000) < fade);
    this.g.clear();
    this.g.setVisible(visible);
    for (const l of this.labels) l.setVisible(false);
    if (!visible) return;

    const g = this.g;
    const lw = 1 / zoom;

    // Ruidos: círculos en el piso (elipses 2:1 en pantalla).
    for (const { noise, age } of this.noises) {
      const c = tileToScreen(noise.pos.x, noise.pos.y);
      const color =
        noise.kind === 'moan' ? 0x9cc47f : noise.kind === 'grapple' ? 0xff9a3c : 0xffffff;
      g.lineStyle(lw * 1.5, color, 1 - age / fade);
      this.circle(c, noise.radius);
    }

    // Personaje: radio de visión, linterna y ruta.
    const s = world.survivor;
    const sp = lerpPos(s.prev, s.pos, alpha);
    const sc = tileToScreen(sp.x, sp.y);
    g.lineStyle(lw, 0x3b7dd8, 0.8);
    this.circle(sc, s.derived.visionRadius);
    this.cone(
      sp,
      s.facing,
      degToRad(survivorData.perception.flashlightHalfAngleDeg),
      survivorData.perception.flashlightRange,
      0xfff2a8,
      0.12,
    );
    this.path(sp, s.path, 0x8fb8f0);

    // Zombies: cono de visión, ruta y estado.
    let li = 0;
    for (const z of world.zombies) {
      const zp = lerpPos(z.prev, z.pos, alpha);
      const color = hex((DBG.stateColors as Record<string, string>)[z.state] ?? '#ffffff');
      if (z.active) {
        this.cone(
          zp,
          z.facing,
          degToRad(zombieData.visionConeDeg / 2),
          zombieVisionRange(world, z),
          color,
          z.seesSurvivor ? 0.25 : 0.08,
        );
      }
      this.path(zp, z.path, color);
      const zc = tileToScreen(zp.x, zp.y);
      const label = this.label(li++);
      label
        .setText(`${STATE_LETTER[z.state] ?? '?'}${z.id}`)
        .setColor(Phaser.Display.Color.IntegerToColor(color).rgba)
        .setPosition(zc.x, zc.y - 30)
        .setScale(1 / zoom)
        .setVisible(true);
    }
  }

  /** Un círculo de radio r tiles en el piso es una elipse r·√2·(64×32) en pantalla. */
  private circle(c: Vec, r: number): void {
    this.g.strokeEllipse(c.x, c.y, r * TILE_W * Math.SQRT2, r * TILE_H * Math.SQRT2);
  }

  private label(i: number): Phaser.GameObjects.Text {
    let t = this.labels[i];
    if (!t) {
      t = this.scene.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          stroke: '#000',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1)
        .setResolution(4)
        .setDepth(Number.MAX_SAFE_INTEGER);
      this.labels[i] = t;
    }
    return t;
  }

  private cone(
    at: Vec,
    facing: number,
    half: number,
    range: number,
    color: number,
    alpha: number,
  ): void {
    const pts: Phaser.Math.Vector2[] = [];
    const o = tileToScreen(at.x, at.y);
    pts.push(new Phaser.Math.Vector2(o.x, o.y));
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const a = facing - half + (2 * half * i) / steps;
      const p = tileToScreen(at.x + Math.cos(a) * range, at.y + Math.sin(a) * range);
      pts.push(new Phaser.Math.Vector2(p.x, p.y));
    }
    this.g.fillStyle(color, alpha);
    this.g.fillPoints(pts, true);
  }

  private path(from: Vec, path: readonly Vec[], color: number): void {
    if (path.length === 0) return;
    this.g.lineStyle(1.5, color, 0.7);
    this.g.beginPath();
    const o = tileToScreen(from.x, from.y);
    this.g.moveTo(o.x, o.y);
    for (const p of path) {
      const s = tileToScreen(p.x, p.y);
      this.g.lineTo(s.x, s.y);
    }
    this.g.strokePath();
  }
}
