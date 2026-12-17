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
import { SoundFx } from '../render/SoundFx';
import { MIRACLES, type MiracleId, type PostureId } from '../sim/rules/interventions';
import interventionsData from '../data/interventions.json';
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
  private sfx!: SoundFx;
  /** Pausa (P / Esc) y velocidad 1× / 2× (F). */
  paused = false;
  speed: 1 | 2 = 1;
  /** Milagro elegido con Q / E o la barra; se usa con clic / toque en el mapa. */
  selectedMiracle: MiracleId = 'signal';
  // Gestos táctiles / mouse.
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private pinchDist = 0;
  private lastTap = { time: -Infinity, x: 0, y: 0 };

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
    this.music.play({ volume: audioConfig.musicVolume });
    this.sfx = new SoundFx(this, this.world);
    this.world.events.on('matchEnded', ({ result }) => {
      // Al morir, la música baja con un fade de 1 s.
      if (result === 'died') {
        this.tweens.add({
          targets: this.music,
          volume: 0,
          duration: audioConfig.deathFadeMs,
          onComplete: () => this.music.stop(),
        });
      }
      this.time.delayedCall(renderConfig.resultsDelayMs, () => this.showResults());
    });

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Se requiere teclado.');
    // Eventos (no JustDown) para no perder pulsaciones más cortas que un frame.
    const KD = Phaser.Input.Keyboard.Events.KEY_DOWN;
    this.spaceKey = keyboard.addKey('SPACE');
    keyboard.on(KD + 'SPACE', () => this.centerOnSurvivor());
    keyboard.on(KD + 'P', () => this.togglePause());
    keyboard.on(KD + 'ESC', () => this.togglePause());
    keyboard.on(KD + 'F', () => this.toggleSpeed());
    keyboard.on(KD + 'Q', () => this.cycleMiracle(-1));
    keyboard.on(KD + 'E', () => this.cycleMiracle(1));
    const postures = Object.entries(interventionsData.postures) as [PostureId, { key: string }][];
    const keyNames = ['ONE', 'TWO', 'THREE', 'FOUR'];
    for (const [id, p] of postures) {
      keyboard.on(KD + keyNames[Number(p.key) - 1], () => this.setPosture(id));
    }
    this.setupPointer();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.music.stop();
      this.scene.stop(HUD_SCENE_KEY);
      this.scene.stop(DEBUG_SCENE_KEY);
    });

    this.scene.launch(HUD_SCENE_KEY, { game: this });
    this.scene.launch(DEBUG_SCENE_KEY, { game: this });
  }

  // ───────── intervenciones del jugador ─────────

  /** Cambia la postura (repetir la actual la quita). Respeta el cooldown de la simulación. */
  setPosture(id: PostureId): void {
    if (this.paused || this.world.finished) return;
    const current = this.world.interventions.posture;
    this.world.command({ type: 'posture', posture: current === id ? null : id });
  }

  selectMiracle(id: MiracleId): void {
    if (this.selectedMiracle === id && !this.needsTarget(id)) {
      this.castMiracle();
      return;
    }
    this.selectedMiracle = id;
  }

  needsTarget(id: MiracleId): boolean {
    return id === 'signal' || id === 'carAlarm';
  }

  private cycleMiracle(dir: number): void {
    const i = MIRACLES.indexOf(this.selectedMiracle);
    this.selectedMiracle = MIRACLES[(i + dir + MIRACLES.length) % MIRACLES.length] ?? 'signal';
  }

  private castMiracle(target?: { x: number; y: number }): void {
    if (this.paused || this.world.finished) return;
    this.world.command({ type: 'miracle', miracle: this.selectedMiracle, target });
  }

  private togglePause(): void {
    if (this.world.finished) return;
    this.paused = !this.paused;
    this.sfx.setPaused(this.paused);
    if (this.paused) this.music.pause();
    else if (this.speed === 1) this.resyncMusic();
  }

  /** 2×: la música se apaga; al volver a 1× retoma justo en el tiempo de la partida. */
  private toggleSpeed(): void {
    if (this.world.finished) return;
    this.speed = this.speed === 1 ? 2 : 1;
    if (this.paused) return;
    if (this.speed === 2) {
      this.tweens.add({
        targets: this.music,
        volume: 0,
        duration: audioConfig.speedFadeMs,
        onComplete: () => this.music.pause(),
      });
    } else {
      this.resyncMusic();
    }
  }

  private resyncMusic(): void {
    this.tweens.killTweensOf(this.music);
    this.music.play({ seek: this.world.time, volume: audioConfig.musicVolume });
  }

  // ───────── mouse y táctil: arrastrar, pellizcar, doble toque, clic para milagros ─────────

  private setupPointer(): void {
    this.input.addPointer(1);
    const IE = Phaser.Input.Events;
    this.input.on(IE.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.pinching()) {
        this.drag = null;
        return;
      }
      this.drag = { x: p.x, y: p.y, moved: false };
    });
    this.input.on(IE.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.pinching()) {
        this.handlePinch();
        return;
      }
      if (!this.drag || !p.isDown) return;
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) < 8) return;
      this.drag.moved = true;
      this.cameraController.panBy(dx, dy);
      this.drag.x = p.x;
      this.drag.y = p.y;
    });
    this.input.on(IE.POINTER_UP, (p: Phaser.Input.Pointer) => {
      const wasDrag = this.drag?.moved === true;
      this.drag = null;
      this.pinchDist = 0;
      if (wasDrag || (!p.leftButtonReleased() && !p.wasTouch)) return;
      const now = this.time.now;
      const doubleTap =
        now - this.lastTap.time < 300 &&
        Math.hypot(p.x - this.lastTap.x, p.y - this.lastTap.y) < 30;
      this.lastTap = { time: now, x: p.x, y: p.y };
      if (doubleTap && p.wasTouch) {
        this.centerOnSurvivor();
        return;
      }
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      this.castMiracle(screenToTileIndex(wp.x, wp.y));
    });
  }

  private pinching(): boolean {
    return this.input.pointer1.isDown && this.input.pointer2.isDown;
  }

  /** Pellizcar: zoom en pasos enteros cuando la distancia cambia lo suficiente. */
  private handlePinch(): void {
    const a = this.input.pointer1;
    const b = this.input.pointer2;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (this.pinchDist === 0) {
      this.pinchDist = d;
      return;
    }
    if (d / this.pinchDist > 1.3) {
      this.cameraController.zoomStep(1);
      this.pinchDist = d;
    } else if (d / this.pinchDist < 0.77) {
      this.cameraController.zoomStep(-1);
      this.pinchDist = d;
    }
  }

  private showResults(): void {
    this.scene.start(RESULTS_SCENE_KEY, { summary: matchSummary(this.world) });
  }

  /** Posición en el mundo (pantalla iso) del personaje, para el HUD. */
  get survivorScreenPos(): { x: number; y: number } {
    return this.entities.survivorScreen;
  }

  get debugVisible(): boolean {
    return this.registry.get('debug') === true;
  }

  override update(_time: number, delta: number): void {
    this.cameraController.update(delta);

    if (!this.world.finished && !this.paused) {
      const steps = this.stepper.advance(delta, this.speed);
      for (let i = 0; i < steps && !this.world.finished; i++) this.world.step();
    }
    const alpha = this.world.finished || this.paused ? 1 : this.stepper.alpha;
    const animDelta = this.paused ? 0 : delta * this.speed;
    this.anims.globalTimeScale = this.paused ? 0 : this.speed;
    this.sfx.update(animDelta);
    this.mapView.update(this.world);
    this.decor.update(this.world, delta);
    this.entities.update(this.world, alpha, animDelta);
    this.lighting.update(this.world, this.entities.survivorScreen, animDelta);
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
