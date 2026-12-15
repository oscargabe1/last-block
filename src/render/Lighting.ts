import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import survivorData from '../data/survivor.json';
import { dist, type Vec } from '../sim/math';
import type { World } from '../sim/World';
import { tileToScreen, TILE_H, TILE_W } from './iso';

const L = renderConfig.lighting;
const RADIAL = 'light-radial';
const TEX_SIZE = 256;

/** Texturas de luz (gradientes) para "borrar" la oscuridad. Llamar una vez en Boot. */
export function createLightTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(RADIAL)) {
    const g = scene.make.graphics({}, false);
    g.fillRadialGradient(TEX_SIZE / 2, TEX_SIZE / 2, 0, TEX_SIZE / 2, [
      { color: 0xffffff, alpha: 1, offset: 0 },
      { color: 0xffffff, alpha: 0.85, offset: 0.45 },
      { color: 0xffffff, alpha: 0, offset: 1 },
    ]);
    g.fillCircle(TEX_SIZE / 2, TEX_SIZE / 2, TEX_SIZE / 2);
    g.generateTexture(RADIAL, TEX_SIZE, TEX_SIZE);
    g.destroy();
  }
}

/** ¿Este punto está iluminado (para dibujar a los zombies como siluetas o no)? */
export function isLitPoint(world: World, p: Vec): boolean {
  const s = world.survivor;
  if (dist(s.pos, p) <= L.personalRadius) return true;
  if (world.lights.some((l) => dist(l.pos, p) <= l.radius)) return true;
  const d = dist(s.pos, p);
  if (d > survivorData.perception.flashlightRange) return false;
  const a = Math.atan2(p.y - s.pos.y, p.x - s.pos.x);
  let diff = Math.abs(a - s.facing) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff <= Phaser.Math.DegToRad(survivorData.perception.flashlightHalfAngleDeg);
}

/**
 * Capa de noche: un RenderTexture que cubre la vista de la cámara, se llena de oscuridad y
 * se le "borran" las luces (linterna del personaje, postes, autos en llamas).
 */
export class Lighting {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private t = 0;

  constructor(scene: Phaser.Scene) {
    this.cam = scene.cameras.main;
    this.rt = scene.add.renderTexture(0, 0, 16, 16).setOrigin(0).setDepth(L.depth);
  }

  update(world: World, _survivorScreen: Vec, deltaMs: number): void {
    this.t += deltaMs / 1000;
    const view = this.cam.worldView;
    const w = Math.ceil(view.width) + 4;
    const h = Math.ceil(view.height) + 4;
    if (this.rt.width !== w + (w % 2) || this.rt.height !== h + (h % 2)) this.rt.resize(w, h);
    const ox = Math.floor(view.x) - 2;
    const oy = Math.floor(view.y) - 2;
    this.rt.setPosition(ox, oy);

    const erase = (key: string, sx: number, sy: number, cfg: Phaser.Types.Textures.StampConfig) =>
      this.rt.stamp(key, undefined, sx - ox, sy - oy, {
        ...cfg,
        blendMode: Phaser.BlendModes.ERASE,
      });
    const ellipse = (center: Vec, radiusTiles: number, alpha: number, flicker = 0) => {
      const p = tileToScreen(center.x, center.y);
      const k = 1 + flicker;
      erase(RADIAL, p.x, p.y, {
        alpha,
        scaleX: ((radiusTiles * TILE_W * Math.SQRT2) / TEX_SIZE) * k,
        scaleY: ((radiusTiles * TILE_H * Math.SQRT2) / TEX_SIZE) * k,
      });
    };

    this.rt.clear().fill(Phaser.Display.Color.HexStringToColor(L.darkness).color, L.alpha);
    for (const l of world.lights) {
      const flicker =
        l.kind === 'fire' ? Math.sin(this.t * 13) * 0.05 + Math.sin(this.t * 7.3) * 0.04 : 0;
      ellipse(
        l.pos,
        l.radius * L.radiusScale,
        l.kind === 'fire' ? L.fireAlpha : L.lampAlpha,
        flicker,
      );
    }
    const s = world.survivor;
    if (s.alive) {
      ellipse(s.pos, L.personalRadius, L.personalAlpha);
      // Linterna: haz de gradientes radiales encadenados en la dirección en que mira, en
      // coordenadas de tile (sigue la perspectiva del piso). Los stamps radiales se posicionan
      // de forma fiable en el RenderTexture; rotar texturas o dibujar Graphics no.
      const range = survivorData.perception.flashlightRange;
      const tan = Math.tan(Phaser.Math.DegToRad(survivorData.perception.flashlightHalfAngleDeg));
      const steps = L.flashlightSteps;
      for (let i = 1; i <= steps; i++) {
        const d = (range * i) / steps;
        const c = { x: s.pos.x + Math.cos(s.facing) * d, y: s.pos.y + Math.sin(s.facing) * d };
        ellipse(c, d * tan + 0.4, L.flashlightAlpha * (1 - (i - 1) / (steps + 1)));
      }
    }
    this.rt.render();
  }
}
