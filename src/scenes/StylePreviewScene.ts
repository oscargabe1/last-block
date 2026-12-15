import Phaser from 'phaser';
import { depthFor, tileToScreen } from '../render/iso';
import { createSheetAnims, frameIndex, preloadSheets } from '../render/sprites';

export const STYLE_PREVIEW_KEY = 'StylePreview';

const SHEETS = ['brooks', 'floor', 'wall'] as const;
const WALL_H = 48;

/**
 * Validación de estilo de M3 (?preview=style): una casa armada con los tiles generados y
 * Brooks caminando dentro y fuera. Temporal: solo para revisar el arte antes de producir el resto.
 */
export class StylePreviewScene extends Phaser.Scene {
  private walker!: Phaser.GameObjects.Sprite;
  private roof: Phaser.GameObjects.Image[] = [];
  private t = 0;
  private readonly route = [
    { x: 2, y: 9 },
    { x: 7, y: 9 },
    { x: 7, y: 3 },
    { x: 5, y: 3 },
    { x: 5, y: 5 },
    { x: 9, y: 5 },
    { x: 9, y: 3 },
    { x: 7, y: 3 },
    { x: 7, y: 9 },
  ];
  private leg = 0;
  private pos = { x: 2, y: 9 };

  constructor() {
    super(STYLE_PREVIEW_KEY);
  }

  preload(): void {
    preloadSheets(this, SHEETS);
  }

  create(): void {
    createSheetAnims(this, SHEETS);
    this.cameras.main.setBackgroundColor('#14161a').setZoom(3);

    // Diorama 12x12: calle (y ≥ 10), banqueta (y = 8–9), pasto y una casa de 6x5 (x 4–9, y 2–6).
    const house = { x0: 4, y0: 1, x1: 10, y1: 7 };
    const isWall = (x: number, y: number) =>
      x >= house.x0 &&
      x <= house.x1 &&
      y >= house.y0 &&
      y <= house.y1 &&
      (x === house.x0 || x === house.x1 || y === house.y0 || y === house.y1);
    const isInside = (x: number, y: number) =>
      x > house.x0 && x < house.x1 && y > house.y0 && y < house.y1;

    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const kind =
          y >= 10
            ? 'street'
            : y >= 8
              ? 'sidewalk'
              : isInside(x, y) || isWall(x, y)
                ? 'wood'
                : 'grass';
        const p = tileToScreen(x, y);
        this.add.image(p.x, p.y, 'floor', frameIndex(this, 'floor', `${kind}-0`)).setDepth(-1000);
      }
    }
    // Muros: ventanas en la fachada (cara L mira a +y = calle), puerta abierta en (7,7).
    for (let y = house.y0; y <= house.y1; y++) {
      for (let x = house.x0; x <= house.x1; x++) {
        if (!isWall(x, y)) continue;
        let frame = 'plain-0';
        if (y === house.y1 && x === 7) frame = 'doorOpenL-0';
        else if (y === house.y1 && (x === 5 || x === 9)) frame = 'windowL-0';
        else if (x === house.x1 && y === 4) frame = 'windowR-0';
        else if (x === house.x1 && y === 2) frame = 'doorClosedR-0';
        const p = tileToScreen(x, y);
        this.add
          .image(p.x, p.y, 'wall', frameIndex(this, 'wall', frame))
          .setOrigin(0.5, 64 / 80)
          .setDepth(depthFor(x, y));
        // Techo sobre el interior (se oculta con T para ver adentro).
      }
    }
    for (let y = house.y0 + 1; y < house.y1; y++) {
      for (let x = house.x0 + 1; x < house.x1; x++) {
        const p = tileToScreen(x, y);
        this.roof.push(
          this.add
            .image(p.x, p.y - WALL_H, 'floor', frameIndex(this, 'floor', 'roof-0'))
            .setDepth(depthFor(house.x1, house.y1, 1)),
        );
      }
    }

    this.walker = this.add.sprite(0, 0, 'brooks').setOrigin(0.5, 30 / 32);
    this.walker.play('brooks-walk-down');

    // Brooks quieto (idle) junto a la puerta, de frente y de espaldas.
    for (const [x, y, anim] of [
      [3, 8.5, 'brooks-idle-down'],
      [11, 8.5, 'brooks-idle-up'],
    ] as const) {
      const p = tileToScreen(x, y);
      this.add
        .sprite(p.x, p.y, 'brooks')
        .setOrigin(0.5, 30 / 32)
        .setDepth(depthFor(x, y, 0.5))
        .play(anim);
    }

    const c = tileToScreen(6, 6);
    this.cameras.main.centerOn(c.x, c.y - 20);
    this.add
      .text(4, 4, 'Validación de estilo · T: techo · rueda: zoom', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#e2dccb',
      })
      .setScrollFactor(0)
      .setScale(1 / 3)
      .setDepth(1e9);

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'T', () => {
      for (const r of this.roof) r.setVisible(!r.visible);
    });
    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: unknown, _o: unknown, _dx: number, dy: number) => {
        const z = Phaser.Math.Clamp(this.cameras.main.zoom + (dy < 0 ? 1 : -1), 1, 4);
        this.cameras.main.setZoom(z);
      },
    );
  }

  override update(_time: number, delta: number): void {
    const speed = 2.4; // tiles/s, como Brooks
    let budget = (speed * delta) / 1000;
    while (budget > 0) {
      const target = this.route[(this.leg + 1) % this.route.length]!;
      const dx = target.x - this.pos.x;
      const dy = target.y - this.pos.y;
      const d = Math.hypot(dx, dy);
      if (d <= budget) {
        this.pos = { ...target };
        this.leg = (this.leg + 1) % this.route.length;
        budget -= d;
        continue;
      }
      this.pos.x += (dx / d) * budget;
      this.pos.y += (dy / d) * budget;
      budget = 0;
      // Dirección en pantalla: abajo → de frente; arriba → de espaldas; espejo según el lado.
      const sx = dx - dy;
      const sy = dx + dy;
      const anim = sy >= 0 ? 'brooks-walk-down' : 'brooks-walk-up';
      if (this.walker.anims.currentAnim?.key !== anim) this.walker.play(anim);
      this.walker.setFlipX(sy >= 0 ? sx < 0 : sx > 0);
    }
    this.t += delta;
    const p = tileToScreen(this.pos.x, this.pos.y);
    this.walker
      .setPosition(Math.round(p.x), Math.round(p.y))
      .setDepth(depthFor(this.pos.x, this.pos.y, 0.5));
  }
}
