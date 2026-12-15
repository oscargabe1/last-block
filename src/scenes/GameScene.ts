import Phaser from 'phaser';
import audioConfig from '../data/audio.json';
import renderConfig from '../data/render.json';
import { DebugDraw } from '../debug/DebugDraw';
import { DEBUG_SCENE_KEY } from '../debug/DebugScene';
import { CameraController } from '../render/CameraController';
import { EntityRenderer } from '../render/EntityRenderer';
import { FixedStepper } from '../render/fixedStep';
import { mapScreenBounds, screenToTileIndex, tileToScreen } from '../render/iso';
import { MAP_KEY } from '../render/assets';
import { Lighting } from '../render/Lighting';
import { MapView } from '../render/MapRenderer';
import { WorldDecor } from '../render/WorldDecor';
import { parseTiledMap, type TiledMapJson } from '../sim/map/tiledMap';
import type { MatchConfig } from '../sim/config';
import { matchSummary } from '../sim/rules/summary';
import { TICK_DT, World } from '../sim/World';
import { HUD_SCENE_KEY } from './HudScene';
import { RESULTS_SCENE_KEY } from './ResultsScene';

export class GameScene extends Phaser.Scene {
  world!: World;
  cameraController!: CameraController;
  /** Tile bajo el cursor (lo lee el overlay de debug). */
  hoverTile = { x: 0, y: 0 };
  private config!: MatchConfig;
  private entities!: EntityRenderer;
  private decor!: WorldDecor;
  private mapView!: MapView;
  private lighting!: Lighting;
  private debugDraw!: DebugDraw;
  private stepper!: FixedStepper;
  private music!: Phaser.Sound.BaseSound;
  private hoverMarker!: Phaser.GameObjects.Graphics;
  private spaceKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Game');
  }

  init(data: { config: MatchConfig }): void {
    this.config = data.config;
  }

  create(): void {
    // El mapa de Tiled cargado por Phaser se parsea en la simulación (pura).
    const { map, visual } = parseTiledMap(this.cache.json.get(MAP_KEY) as TiledMapJson);
    this.world = new World(this.config, { map });
    const { grid } = this.world;

    this.cameras.main.setBackgroundColor(renderConfig.colors.background);
    this.mapView = new MapView(this, this.world, visual);
    this.decor = new WorldDecor(this);
    this.entities = new EntityRenderer(this, this.world);
    this.lighting = new Lighting(this);
    this.debugDraw = new DebugDraw(this, this.world);
    this.hoverMarker = this.add.graphics().setDepth(Number.MAX_SAFE_INTEGER).setVisible(false);
    this.stepper = new FixedStepper(TICK_DT, renderConfig.maxStepsPerFrame);

    const bounds = mapScreenBounds(grid.width, grid.height, renderConfig.wallHeight);
    this.cameraController = new CameraController(this, bounds);
    const start = tileToScreen(this.world.survivor.pos.x, this.world.survivor.pos.y);
    this.cameraController.centerOn(start.x, start.y);

    // La música es el reloj: arranca con la partida (el clic en "Comenzar" desbloqueó el audio).
    this.music =
      this.sound.get(audioConfig.musicKey) ??
      this.sound.add(audioConfig.musicKey, { volume: audioConfig.musicVolume });
    this.music.stop();
    this.music.play();
    this.world.events.on('matchEnded', ({ result }) => {
      if (result === 'died') this.music.stop();
      this.time.delayedCall(renderConfig.resultsDelayMs, () => this.showResults());
    });

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Se requiere teclado.');
    // Eventos (no JustDown) para no perder pulsaciones más cortas que un frame.
    const KD = Phaser.Input.Keyboard.Events.KEY_DOWN;
    this.spaceKey = keyboard.addKey('SPACE');
    keyboard.on(KD + 'SPACE', () => this.centerOnSurvivor());
    keyboard.on(KD + 'R', () => this.scene.restart({ config: this.config }));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.music.stop();
      this.scene.stop(HUD_SCENE_KEY);
      this.scene.stop(DEBUG_SCENE_KEY);
    });

    this.scene.launch(HUD_SCENE_KEY, { game: this });
    this.scene.launch(DEBUG_SCENE_KEY, { game: this });
  }

  private showResults(): void {
    this.scene.start(RESULTS_SCENE_KEY, { summary: matchSummary(this.world) });
  }

  get debugVisible(): boolean {
    return this.registry.get('debug') === true;
  }

  override update(_time: number, delta: number): void {
    this.cameraController.update(delta);

    if (!this.world.finished) {
      const steps = this.stepper.advance(delta);
      for (let i = 0; i < steps && !this.world.finished; i++) this.world.step();
    }
    const alpha = this.world.finished ? 1 : this.stepper.alpha;
    this.mapView.update(this.world);
    this.decor.update(this.world, delta);
    this.entities.update(this.world, alpha, delta);
    this.lighting.update(this.world, this.entities.survivorScreen, delta);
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
}
