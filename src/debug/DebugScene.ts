import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';

export const DEBUG_SCENE_KEY = 'Debug';

/**
 * Overlay de debug (F3), en escena paralela para que no le afecte el zoom de la cámara.
 * En M0 muestra FPS, zoom y tile bajo el cursor; en M1+ se agregan conos de visión, rutas,
 * estados de zombies y puntajes de la IA.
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
      .text(8, 8, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#e8e8e8',
        backgroundColor: '#000000aa',
        padding: { x: 6, y: 4 },
      })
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
    const { hoverTile: t } = g;
    const kind = g.world.grid.inBounds(t.x, t.y) ? g.world.grid.get(t.x, t.y) : '—';
    this.text.setText(
      [
        `FPS ${this.game.loop.actualFps.toFixed(0)}`,
        `zoom ${g.cameraController.zoom}×`,
        `tile (${t.x}, ${t.y}) ${kind}`,
        'WASD cámara · rueda zoom · F3 debug',
      ].join('\n'),
    );
  }
}
