import Phaser from 'phaser';
import type { GameScene } from './GameScene';

export const HUD_SCENE_KEY = 'Hud';

const DENSITY_LABEL: Record<string, string> = { low: 'baja', medium: 'media', high: 'alta' };

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-9));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * HUD mínimo de M1 (el definitivo llega en M3): timer, botón "Comenzar" y fin de partida.
 * Escena paralela para no heredar el zoom de la cámara del juego.
 */
export class HudScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private timer!: Phaser.GameObjects.Text;
  private startPanel!: Phaser.GameObjects.Container;
  private endPanel!: Phaser.GameObjects.Container;
  private endText!: Phaser.GameObjects.Text;

  constructor() {
    super(HUD_SCENE_KEY);
  }

  init(data: { game: GameScene }): void {
    this.gameScene = data.game;
  }

  create(): void {
    const font = { fontFamily: 'monospace', color: '#e8e8e8' };
    this.timer = this.add
      .text(0, 12, '5:00', { ...font, fontSize: '28px', stroke: '#000', strokeThickness: 5 })
      .setOrigin(0.5, 0);

    const g = this.gameScene;
    const button = this.add
      .text(0, 0, '  Comenzar  ', {
        ...font,
        fontSize: '28px',
        backgroundColor: '#3b7dd8',
        padding: { x: 12, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    button.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      this.startPanel.setVisible(false);
      g.startMatch();
    });
    const info = this.add
      .text(
        0,
        50,
        `semilla ${g.seedValue} · densidad ${DENSITY_LABEL[g.densityValue] ?? g.densityValue}\n` +
          'WASD cámara · rueda zoom · espacio centrar · F3 debug',
        { ...font, fontSize: '13px', align: 'center' },
      )
      .setOrigin(0.5, 0);
    this.startPanel = this.add.container(0, 0, [button, info]);

    this.endText = this.add
      .text(0, 0, '', {
        ...font,
        fontSize: '30px',
        stroke: '#000',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5);
    const hint = this.add
      .text(0, 44, 'R reintentar (misma semilla) · N nueva semilla', { ...font, fontSize: '14px' })
      .setOrigin(0.5, 0);
    this.endPanel = this.add.container(0, 0, [this.endText, hint]).setVisible(false);
  }

  override update(): void {
    const { width, height } = this.scale;
    const world = this.gameScene.world;
    this.timer.setPosition(width / 2, 12).setText(formatClock(world.timeLeft));
    // Debajo del centro para no tapar al personaje (la cámara arranca centrada en él).
    this.startPanel.setPosition(width / 2, height * 0.72);
    this.endPanel.setPosition(width / 2, height / 2);

    const o = world.outcome;
    if (o && !this.endPanel.visible) {
      this.endText.setText(
        o.result === 'survived'
          ? `${world.survivor.character.name} sobrevivió`
          : `${world.survivor.character.name} murió en el ${formatClock(o.time)}`,
      );
      this.endText.setColor(o.result === 'survived' ? '#9cc47f' : '#e0563b');
      this.endPanel.setVisible(true);
    }
  }
}
