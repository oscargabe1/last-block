import Phaser from 'phaser';
import audioConfig from '../data/audio.json';
import renderConfig from '../data/render.json';
import spawnData from '../data/spawn.json';
import { DebugDraw } from '../debug/DebugDraw';
import { DEBUG_SCENE_KEY } from '../debug/DebugScene';
import { CameraController } from '../render/CameraController';
import { EntityRenderer } from '../render/EntityRenderer';
import { FixedStepper } from '../render/fixedStep';
import { mapScreenBounds, screenToTileIndex, tileToScreen } from '../render/iso';
import { renderGrid } from '../render/MapRenderer';
import { TICK_DT, World, type Density } from '../sim/World';
import { HUD_SCENE_KEY } from './HudScene';

export interface GameSceneData {
  seed?: number;
  density?: Density;
}

function readUrlConfig(): GameSceneData {
  const params = new URLSearchParams(window.location.search);
  const seed = Number.parseInt(params.get('seed') ?? '', 10);
  const density = params.get('density');
  return {
    seed: Number.isFinite(seed) ? seed : undefined,
    density: density && density in spawnData.densities ? (density as Density) : undefined,
  };
}

/** Semilla nueva al azar (fuera de la simulación se permite Math.random). */
const randomSeed = (): number => Math.floor(Math.random() * 1_000_000_000);

export class GameScene extends Phaser.Scene {
  world!: World;
  cameraController!: CameraController;
  started = false;
  /** Tile bajo el cursor (lo lee el overlay de debug). */
  hoverTile = { x: 0, y: 0 };
  private seed = 0;
  private density: Density = spawnData.defaultDensity as Density;
  private entities!: EntityRenderer;
  private debugDraw!: DebugDraw;
  private stepper!: FixedStepper;
  private music!: Phaser.Sound.BaseSound;
  private hoverMarker!: Phaser.GameObjects.Graphics;
  private spaceKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Game');
  }

  init(data: GameSceneData): void {
    const url = readUrlConfig();
    this.seed = data.seed ?? url.seed ?? randomSeed();
    this.density = data.density ?? url.density ?? (spawnData.defaultDensity as Density);
    this.started = false;
  }

  create(): void {
    this.world = new World({ seed: this.seed, density: this.density });
    const { grid } = this.world;

    this.cameras.main.setBackgroundColor(renderConfig.colors.background);
    renderGrid(this, grid);
    this.entities = new EntityRenderer(this);
    this.debugDraw = new DebugDraw(this, this.world);
    this.hoverMarker = this.add.graphics().setDepth(Number.MAX_SAFE_INTEGER).setVisible(false);
    this.stepper = new FixedStepper(TICK_DT, renderConfig.maxStepsPerFrame);

    const bounds = mapScreenBounds(grid.width, grid.height, renderConfig.wallHeight);
    this.cameraController = new CameraController(this, bounds);
    const start = tileToScreen(this.world.survivor.pos.x, this.world.survivor.pos.y);
    this.cameraController.centerOn(start.x, start.y);

    this.music =
      this.sound.get(audioConfig.musicKey) ??
      this.sound.add(audioConfig.musicKey, { volume: audioConfig.musicVolume });
    this.music.stop();
    this.world.events.on('matchEnded', ({ result }) => {
      if (result === 'died') this.music.stop();
    });

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Se requiere teclado.');
    // Eventos (no JustDown) para no perder pulsaciones más cortas que un frame.
    const KD = Phaser.Input.Keyboard.Events.KEY_DOWN;
    this.spaceKey = keyboard.addKey('SPACE');
    keyboard.on(KD + 'SPACE', () => this.centerOnSurvivor());
    keyboard.on(KD + 'R', () => this.restart(false));
    keyboard.on(KD + 'N', () => this.restart(true));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.music.stop());

    this.scene.launch(HUD_SCENE_KEY, { game: this });
    this.scene.launch(DEBUG_SCENE_KEY, { game: this });
    this.entities.update(this.world, 1);
  }

  /** Arranca la partida: la música es el reloj (los navegadores exigen una interacción). */
  startMatch(): void {
    if (this.started) return;
    this.started = true;
    this.stepper.reset();
    this.music.play();
  }

  restart(newSeed: boolean): void {
    this.scene.restart({ seed: newSeed ? randomSeed() : this.seed, density: this.density });
  }

  get debugVisible(): boolean {
    return this.registry.get('debug') === true;
  }

  override update(_time: number, delta: number): void {
    this.cameraController.update(delta);

    if (this.started && !this.world.finished) {
      const steps = this.stepper.advance(delta);
      for (let i = 0; i < steps && !this.world.finished; i++) this.world.step();
    }
    const alpha = this.world.finished || !this.started ? 1 : this.stepper.alpha;
    this.entities.update(this.world, alpha);
    this.debugDraw.update(this.world, alpha, this.debugVisible, delta, this.cameras.main.zoom);

    // Espacio: centrar en el personaje; mantenerlo = seguirlo.
    if (this.spaceKey.isDown) this.centerOnSurvivor();

    this.updateHover();
  }

  private centerOnSurvivor(): void {
    this.cameraController.centerOn(this.entities.survivorScreen.x, this.entities.survivorScreen.y);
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

  get seedValue(): number {
    return this.seed;
  }

  get densityValue(): Density {
    return this.density;
  }
}
