import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { Vec } from '../sim/math';
import type { Zombie } from '../sim/zombies/Zombie';
import type { World } from '../sim/World';
import { ACTOR_ORIGIN } from './assets';
import { hex } from './colors';
import { depthFor, tileToScreen } from './iso';
import { isLitPoint } from './Lighting';
import { frameIndex } from './sprites';

const C = renderConfig.colors;
const L = renderConfig.lighting;

export function lerpPos(prev: Vec, cur: Vec, alpha: number): Vec {
  return { x: prev.x + (cur.x - prev.x) * alpha, y: prev.y + (cur.y - prev.y) * alpha };
}

/** Vista (de frente / de espaldas) y espejo según hacia dónde mira en pantalla. */
function viewFor(facing: number): { view: 'down' | 'up'; flip: boolean } {
  const sx = Math.cos(facing) - Math.sin(facing);
  const sy = Math.cos(facing) + Math.sin(facing);
  return sy >= 0 ? { view: 'down', flip: sx < 0 } : { view: 'up', flip: sx > 0 };
}

function playIfChanged(s: Phaser.GameObjects.Sprite, key: string): void {
  if (s.anims.currentAnim?.key !== key) s.play(key);
}

interface ZombieSprites {
  body: Phaser.GameObjects.Sprite;
  ghost: Phaser.GameObjects.Sprite;
  last: Vec;
}

/**
 * Dibuja personaje y zombies con sus sprites y animaciones, interpolando entre ticks.
 * Fuera de la luz, los zombies se ven como siluetas (una copia teñida sobre la oscuridad).
 */
export class EntityRenderer {
  private readonly survivor: Phaser.GameObjects.Sprite;
  private readonly sheet: string;
  private readonly zombies = new Map<number, ZombieSprites>();
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly intent: Phaser.GameObjects.Image;
  private readonly killed = new Set<number>();
  private lastSurvivorPos: Vec = { x: 0, y: 0 };
  private shootUntil = 0;
  private meleeUntil = 0;
  private now = 0;
  /** Posición de pantalla interpolada del personaje (para la cámara y la linterna). */
  survivorScreen = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    world: World,
  ) {
    this.sheet = world.survivor.character.id;
    this.survivor = scene.add.sprite(0, 0, this.sheet).setOrigin(ACTOR_ORIGIN.x, ACTOR_ORIGIN.y);
    this.ring = scene.add.graphics().setDepth(L.depth + 3);
    this.intent = scene.add
      .image(0, 0, 'icons', 0)
      .setOrigin(0.5, 1)
      .setDepth(L.depth + 3);
    world.events.on('zombieKilled', (e) => this.killed.add(e.id));
    world.events.on('shotFired', () => (this.shootUntil = this.now + 250));
    world.events.on('meleeHit', () => (this.meleeUntil = this.now + 250));
  }

  update(world: World, alpha: number, deltaMs: number): void {
    this.now += deltaMs;
    const s = world.survivor;
    const sp = lerpPos(s.prev, s.pos, alpha);
    const ss = tileToScreen(sp.x, sp.y);
    this.survivorScreen = ss;
    this.survivor
      .setPosition(Math.round(ss.x), Math.round(ss.y))
      .setDepth(depthFor(sp.x, sp.y, renderConfig.actorDepthOffset));
    const { view, flip } = viewFor(s.facing);
    const moved =
      Math.hypot(s.pos.x - this.lastSurvivorPos.x, s.pos.y - this.lastSurvivorPos.y) > 1e-4;
    this.lastSurvivorPos = { ...s.pos };
    let anim = 'idle';
    if (!s.alive) anim = 'die';
    else if (s.grapple) anim = 'grapple';
    else if (this.now < this.shootUntil) anim = 'shoot';
    else if (this.now < this.meleeUntil) anim = 'melee';
    else if (moved) anim = s.running ? 'run' : 'walk';
    playIfChanged(this.survivor, `${this.sheet}-${anim}-${view}`);
    if (s.alive) this.survivor.setFlipX(flip);
    this.survivor.setTint(
      s.woundTimer > 0 && Math.floor(this.now / 120) % 2 === 0 ? hex(C.woundTint) : 0xffffff,
    );

    this.drawGrappleRing(world, ss);
    const action = s.ai.current;
    const icon = action
      ? (renderConfig.intentIconFrames as Record<string, string>)[action]
      : undefined;
    this.intent
      .setVisible(s.alive && !s.grapple && icon !== undefined)
      .setPosition(Math.round(ss.x), Math.round(ss.y) - 34);
    if (icon) this.intent.setFrame(frameIndex(this.scene, 'icons', `${icon}-0`));

    // Zombies.
    const seen = new Set<number>();
    for (const z of world.zombies) {
      seen.add(z.id);
      let zs = this.zombies.get(z.id);
      if (!zs) {
        zs = {
          body: this.scene.add.sprite(0, 0, 'zombie').setOrigin(ACTOR_ORIGIN.x, ACTOR_ORIGIN.y),
          ghost: this.scene.add
            .sprite(0, 0, 'zombie')
            .setOrigin(ACTOR_ORIGIN.x, ACTOR_ORIGIN.y)
            .setDepth(L.depth + 1)
            .setTint(hex(L.silhouetteColor))
            .setTintMode(Phaser.TintModes.FILL)
            .setAlpha(L.silhouetteAlpha),
          last: { ...z.pos },
        };
        this.zombies.set(z.id, zs);
      }
      this.updateZombie(world, z, zs, alpha);
    }
    for (const [id, zs] of this.zombies) {
      if (seen.has(id)) continue;
      zs.ghost.destroy();
      if (this.killed.has(id)) {
        // Cadáver: animación de morir y se queda en el piso un rato.
        const v = viewFor(0).view;
        zs.body.play(`zombie-die-${v}`);
        zs.body.setDepth(zs.body.depth - 0.4);
        this.scene.time.delayedCall(renderConfig.corpseFadeAfterMs, () =>
          this.scene.tweens.add({
            targets: zs.body,
            alpha: 0,
            duration: 2000,
            onComplete: () => zs.body.destroy(),
          }),
        );
      } else {
        zs.body.destroy();
      }
      this.zombies.delete(id);
    }
  }

  private updateZombie(world: World, z: Zombie, zs: ZombieSprites, alpha: number): void {
    const p = lerpPos(z.prev, z.pos, alpha);
    const sc = tileToScreen(p.x, p.y);
    const { view, flip } = viewFor(z.facing);
    const moved = Math.hypot(z.pos.x - zs.last.x, z.pos.y - zs.last.y) > 1e-4;
    zs.last = { ...z.pos };
    let anim = 'idle';
    if (z.state === 'grapple') anim = 'grapple';
    else if (z.state === 'lunge') anim = 'lunge';
    else if (moved) anim = 'walk';
    const key = `zombie-${anim}-${view}`;
    for (const s of [zs.body, zs.ghost]) {
      s.setPosition(Math.round(sc.x), Math.round(sc.y)).setFlipX(flip);
      if (z.state === 'knockdown') {
        // Derribado: tendido en el piso (último frame de morir).
        s.anims.stop();
        s.setFrame(frameIndex(this.scene, 'zombie', `die-${view}-2`));
      } else {
        playIfChanged(s, key);
      }
      s.setAngle(z.state === 'stunned' ? 12 : 0);
    }
    zs.body.setDepth(depthFor(p.x, p.y, renderConfig.actorDepthOffset));
    // Silueta: fuera de la luz y no tapado por un techo (si está adentro, solo si el personaje también).
    const roofed =
      world.grid.buildingAt(Math.round(z.pos.x), Math.round(z.pos.y)) >= 0 &&
      world.grid.isInterior(Math.round(z.pos.x), Math.round(z.pos.y)) &&
      world.grid.buildingAt(Math.round(z.pos.x), Math.round(z.pos.y)) !== world.survivor.building;
    zs.ghost.setVisible(!roofed && !isLitPoint(world, z.pos));
  }

  /** Barra circular sobre el personaje con el tiempo restante del forcejeo. */
  private drawGrappleRing(world: World, at: Vec): void {
    const g = world.survivor.grapple;
    this.ring.clear();
    if (!g) return;
    const cx = at.x;
    const cy = at.y - 40;
    const frac = Math.max(0, g.remaining / g.duration);
    this.ring.lineStyle(3, 0x000000, 0.6).strokeCircle(cx, cy, 6);
    this.ring.lineStyle(3, hex(C.grappleRing), 1);
    this.ring.beginPath();
    this.ring.arc(cx, cy, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
    this.ring.strokePath();
  }
}
