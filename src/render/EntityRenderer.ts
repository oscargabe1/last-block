import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { Vec } from '../sim/math';
import type { World } from '../sim/World';
import { depthFor, tileToScreen } from './iso';
import { ACTOR_ORIGIN, ACTOR_SIZE, hex, TEX } from './placeholders';

const C = renderConfig.colors;

export function lerpPos(prev: Vec, cur: Vec, alpha: number): Vec {
  return { x: prev.x + (cur.x - prev.x) * alpha, y: prev.y + (cur.y - prev.y) * alpha };
}

/**
 * Dibuja personaje y zombies como cápsulas, interpolando entre el tick anterior y el actual.
 * Solo lee el estado de la simulación.
 */
export class EntityRenderer {
  private readonly survivor: Phaser.GameObjects.Image;
  private readonly zombies = new Map<number, Phaser.GameObjects.Image>();
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly intent: Phaser.GameObjects.Text;
  /** Posición de pantalla interpolada del personaje (para la cámara). */
  survivorScreen = { x: 0, y: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    this.survivor = scene.add.image(0, 0, TEX.survivor).setOrigin(ACTOR_ORIGIN.x, ACTOR_ORIGIN.y);
    this.ring = scene.add.graphics();
    this.intent = scene.add
      .text(0, 0, '', {
        fontFamily: 'sans-serif',
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: C.intentBubble,
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setResolution(3)
      .setDepth(Number.MAX_SAFE_INTEGER - 1);
  }

  update(world: World, alpha: number): void {
    const s = world.survivor;
    const sp = lerpPos(s.prev, s.pos, alpha);
    const ss = tileToScreen(sp.x, sp.y);
    this.survivorScreen = ss;
    this.survivor
      .setPosition(ss.x, ss.y)
      .setDepth(depthFor(sp.x, sp.y, renderConfig.actorDepthOffset));
    this.survivor.clearTint();
    if (!s.alive) this.survivor.setTint(hex(C.deadTint)).setAngle(90);
    else if (s.woundTimer > 0) this.survivor.setTint(hex(C.woundTint));

    this.drawGrappleRing(world, ss);
    // Icono de intención sobre la cabeza (ojo = explorar, mano = saquear, cruz = combate…).
    const icons = renderConfig.intentIcons as Record<string, string>;
    const action = s.ai.current;
    this.intent
      .setText(action ? (icons[action] ?? '?') : '')
      .setVisible(s.alive && !s.grapple && action !== null)
      .setPosition(ss.x, ss.y - ACTOR_SIZE.h - 4);

    const seen = new Set<number>();
    for (const z of world.zombies) {
      seen.add(z.id);
      let img = this.zombies.get(z.id);
      if (!img) {
        img = this.scene.add.image(0, 0, TEX.zombie).setOrigin(ACTOR_ORIGIN.x, ACTOR_ORIGIN.y);
        this.zombies.set(z.id, img);
      }
      const p = lerpPos(z.prev, z.pos, alpha);
      const sc = tileToScreen(p.x, p.y);
      img.setPosition(sc.x, sc.y).setDepth(depthFor(p.x, p.y, renderConfig.actorDepthOffset));
      // Derribado: acostado.
      img.setAngle(z.state === 'knockdown' ? 90 : z.state === 'stunned' ? 20 : 0);
    }
    for (const [id, img] of this.zombies) {
      if (!seen.has(id)) {
        img.destroy();
        this.zombies.delete(id);
      }
    }
  }

  /** Barra circular sobre el personaje con el tiempo restante del forcejeo. */
  private drawGrappleRing(world: World, at: Vec): void {
    const g = world.survivor.grapple;
    this.ring.clear();
    if (!g) return;
    const cx = at.x;
    const cy = at.y - ACTOR_SIZE.h - 8;
    const frac = Math.max(0, g.remaining / g.duration);
    this.ring.setDepth(Number.MAX_SAFE_INTEGER - 1);
    this.ring.lineStyle(3, 0x000000, 0.6).strokeCircle(cx, cy, 6);
    this.ring.lineStyle(3, hex(C.grappleRing), 1);
    this.ring.beginPath();
    this.ring.arc(cx, cy, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
    this.ring.strokePath();
  }
}
