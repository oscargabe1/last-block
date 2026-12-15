import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import { DEBUG_SCENE_KEY } from '../debug/DebugScene';
import { CameraController } from '../render/CameraController';
import { depthFor, mapScreenBounds, screenToTileIndex, tileToScreen } from '../render/iso';
import { renderGrid } from '../render/MapRenderer';
import { SURVIVOR_SIZE, TEX } from '../render/placeholders';
import { World } from '../sim/World';

/**
 * Demo de M0: ruta del personaje placeholder alrededor de la primera casa, solo para
 * verificar el orden de profundidad. En M1 la posición vendrá de la simulación.
 */
const DEMO_LOOP: ReadonlyArray<readonly [number, number]> = [
  [9, 9],
  [19, 9],
  [19, 17],
  [9, 17],
];
const DEMO_SPEED_TILES_PER_SEC = 2;

export class GameScene extends Phaser.Scene {
  world!: World;
  cameraController!: CameraController;
  /** Tile bajo el cursor (lo lee el overlay de debug). */
  hoverTile = { x: 0, y: 0 };
  private survivor!: Phaser.GameObjects.Image;
  private survivorTile = { x: 9, y: 9 };
  private loopIndex = 0;
  private hoverMarker!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Game');
  }

  create(): void {
    this.world = new World();
    const { grid } = this.world;

    this.cameras.main.setBackgroundColor(renderConfig.colors.background);
    renderGrid(this, grid);

    this.survivor = this.add.image(0, 0, TEX.survivor).setOrigin(0.5, 1 - 2 / SURVIVOR_SIZE.h);
    this.placeSurvivor();

    this.hoverMarker = this.add.graphics().setDepth(Number.MAX_SAFE_INTEGER).setVisible(false);

    const bounds = mapScreenBounds(grid.width, grid.height, renderConfig.wallHeight);
    this.cameraController = new CameraController(this, bounds);
    const start = tileToScreen(this.survivorTile.x, this.survivorTile.y);
    this.cameraController.centerOn(start.x, start.y);

    this.scene.launch(DEBUG_SCENE_KEY, { game: this });
  }

  override update(_time: number, delta: number): void {
    this.cameraController.update(delta);
    this.moveDemoSurvivor(delta / 1000);
    this.updateHover();
  }

  get debugVisible(): boolean {
    return this.registry.get('debug') === true;
  }

  private moveDemoSurvivor(dt: number): void {
    const target = DEMO_LOOP[(this.loopIndex + 1) % DEMO_LOOP.length];
    if (!target) return;
    const dx = target[0] - this.survivorTile.x;
    const dy = target[1] - this.survivorTile.y;
    const dist = Math.hypot(dx, dy);
    const step = DEMO_SPEED_TILES_PER_SEC * dt;
    if (dist <= step) {
      this.survivorTile = { x: target[0], y: target[1] };
      this.loopIndex = (this.loopIndex + 1) % DEMO_LOOP.length;
    } else {
      this.survivorTile.x += (dx / dist) * step;
      this.survivorTile.y += (dy / dist) * step;
    }
    this.placeSurvivor();
  }

  private placeSurvivor(): void {
    const { x, y } = this.survivorTile;
    const p = tileToScreen(x, y);
    this.survivor.setPosition(p.x, p.y).setDepth(depthFor(x, y, renderConfig.actorDepthOffset));
  }

  private updateHover(): void {
    const pointer = this.input.activePointer;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.hoverTile = screenToTileIndex(wp.x, wp.y);

    this.hoverMarker.setVisible(this.debugVisible);
    if (!this.debugVisible) return;
    const c = tileToScreen(this.hoverTile.x, this.hoverTile.y);
    const hw = 32;
    const hh = 16;
    this.hoverMarker.clear().lineStyle(1, 0xffe066);
    this.hoverMarker.strokePoints(
      [
        new Phaser.Math.Vector2(c.x, c.y - hh),
        new Phaser.Math.Vector2(c.x + hw, c.y),
        new Phaser.Math.Vector2(c.x, c.y + hh),
        new Phaser.Math.Vector2(c.x - hw, c.y),
      ],
      true,
    );
  }
}
