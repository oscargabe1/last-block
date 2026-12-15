import Phaser from 'phaser';
import { formatClock } from '../render/format';
import type { GameScene } from '../scenes/GameScene';

export const DEBUG_SCENE_KEY = 'Debug';

/**
 * Panel de texto del overlay de debug (F3), en escena paralela para que no le afecte el zoom.
 * Muestra el estado y el puntaje de cada acción de la IA en vivo. Lo dibujado en el mundo
 * (conos, rutas, ruidos, estados) está en DebugDraw.
 */
export class DebugScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private text!: Phaser.GameObjects.Text;

  constructor() {
    super(DEBUG_SCENE_KEY);
  }

  init(data: { game: GameScene }): void {
    this.gameScene = data.game;
  }

  create(): void {
    this.text = this.add
      .text(8, 0, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#e8e8e8',
        backgroundColor: '#000000cc',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(0, 1)
      .setVisible(false);

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'F3', (e: KeyboardEvent) => {
      e.preventDefault();
      this.registry.set('debug', !(this.registry.get('debug') === true));
    });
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
    const pad = (v: string, n: number) => v.padEnd(n);
    const num = (v: number) => v.toFixed(2).padStart(5);
    const scores = [...s.ai.scores]
      .sort((a, b) => b.final - a.final)
      .map((sc) => {
        const mark = sc.id === s.ai.current ? '▶' : ' ';
        const cons = Object.entries(sc.considerations)
          .map(([k, v]) => `${k} ${v.toFixed(2)}`)
          .join(', ');
        return `${mark} ${pad(sc.id, 10)} ${num(sc.raw)} ×${num(sc.weight)} = ${num(sc.final)}  ${cons}`;
      });
    const r = w.refuge;
    this.text
      .setPosition(8, this.scale.height - 8)
      .setText(
        [
          `FPS ${this.game.loop.actualFps.toFixed(0)} · zoom ${g.cameraController.zoom}× · tile (${t.x}, ${t.y}) ${kind}`,
          `semilla ${w.seed} · tick ${w.tick} · ${formatClock(w.timeLeft)} · oleada ${w.spawner.wave} · zombies ${w.zombies.length}: ${byState}`,
          `aguante ${(s.stamina * 100).toFixed(0)}% · ve ${s.ai.visibleIds.length}` +
            (s.woundTimer > 0 ? ` · herido ${s.woundTimer.toFixed(1)} s` : '') +
            (s.grapple ? ` · forcejeo ${s.grapple.remaining.toFixed(1)} s` : '') +
            ` · inquietud ${(r.restlessness * 100).toFixed(0)}%` +
            (r.building >= 0
              ? ` · en ${w.houseName(r.building)} ${r.buildingTime.toFixed(0)} s`
              : '') +
            (r.lastRefuge !== null ? ` · refugio ${w.houseName(r.lastRefuge)}` : '') +
            (s.ai.impulseTimer > 0 ? ' · IMPULSO' : '') +
            (s.ai.panic ? ' · PÁNICO' : ''),
          '',
          '  acción       raw ×  peso = final  consideraciones',
          ...scores,
          '',
          'zombies: W deambular · I investigar · C perseguir · L lunge · G forcejeo · K derribado · S aturdido',
        ].join('\n'),
      );
  }
}
