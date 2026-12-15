import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import type { SimEventMap } from '../sim/events';
import type { GameScene } from '../scenes/GameScene';
import { formatClock } from '../scenes/HudScene';

export const DEBUG_SCENE_KEY = 'Debug';

/**
 * Panel de texto del overlay de debug (F3), en escena paralela para que no le afecte el zoom.
 * Lo dibujado en el mundo (conos, rutas, ruidos, estados) está en DebugDraw.
 */
export class DebugScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private text!: Phaser.GameObjects.Text;
  private log: string[] = [];

  constructor() {
    super(DEBUG_SCENE_KEY);
  }

  init(data: { game: GameScene }): void {
    this.gameScene = data.game;
    this.log = [];
  }

  create(): void {
    this.text = this.add
      .text(8, 8, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#e8e8e8',
        backgroundColor: '#000000aa',
        padding: { x: 6, y: 4 },
      })
      .setVisible(false);

    const onF3 = (e: KeyboardEvent) => {
      e.preventDefault();
      this.registry.set('debug', !(this.registry.get('debug') === true));
    };
    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'F3', onF3);

    const ev = this.gameScene.world.events;
    const push = (msg: string) => {
      this.log.push(`${formatClock(this.gameScene.world.timeLeft)} ${msg}`);
      if (this.log.length > renderConfig.debug.eventLogLines) this.log.shift();
    };
    const handlers: { [K in keyof SimEventMap]?: (e: SimEventMap[K]) => void } = {
      survivorDecision: (e) => push(`decide ${e.action}: ${e.reason}`),
      houseEntered: (e) => push(`entra a casa ${e.houseId + 1}${e.first ? ' (primera vez)' : ''}`),
      houseExplored: (e) => push(`exploró casa ${e.houseId + 1}`),
      grappleStarted: (e) => push(`FORCEJEO con z${e.zombieId} (${e.duration.toFixed(2)} s)`),
      grappleEnded: (e) => push(`se libera de z${e.zombieId}${e.finished ? ' y lo remata' : ''}`),
      survivorDied: (e) => push(`MUERE (segundo contacto: z${e.zombieId})`),
      waveSpawned: (e) => push(`oleada ${e.wave}: +${e.count} zombies`),
      matchEnded: (e) => push(`fin: ${e.result}`),
    };
    for (const [k, h] of Object.entries(handlers)) {
      ev.on(k as keyof SimEventMap, h as (e: unknown) => void);
    }
  }

  override update(): void {
    const visible = this.registry.get('debug') === true;
    this.text.setVisible(visible);
    if (!visible) return;
    const g = this.gameScene;
    const w = g.world;
    const s = w.survivor;
    const { hoverTile: t } = g;
    const kind = w.grid.inBounds(t.x, t.y) ? w.grid.get(t.x, t.y) : '—';
    const counts = new Map<string, number>();
    for (const z of w.zombies) counts.set(z.state, (counts.get(z.state) ?? 0) + 1);
    const byState = [...counts].map(([k, n]) => `${k} ${n}`).join(' · ');
    this.text.setText(
      [
        `FPS ${this.game.loop.actualFps.toFixed(0)} · zoom ${g.cameraController.zoom}× · tile (${t.x}, ${t.y}) ${kind}`,
        `semilla ${w.seed} · tick ${w.tick} · ${formatClock(w.timeLeft)} · oleada ${w.spawner.wave}`,
        `${s.character.name}: ${s.mode}${s.running ? ' (corre)' : ''} · aguante ${(s.stamina * 100).toFixed(0)}%` +
          (s.woundTimer > 0 ? ` · herido ${s.woundTimer.toFixed(1)} s` : '') +
          (s.grapple ? ` · forcejeo ${s.grapple.remaining.toFixed(1)} s` : '') +
          ` · ve ${s.visibleZombieIds.length}`,
        `zombies ${w.zombies.length}: ${byState}`,
        'estados: W deambular · I investigar · C perseguir · L lunge · G forcejeo · K derribado',
        '',
        ...this.log,
      ].join('\n'),
    );
  }
}
