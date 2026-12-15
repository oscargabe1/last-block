import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import { formatClock } from '../render/format';
import { NARRATED_EVENTS, narrate } from '../render/narrator';
import { ITEMS } from '../sim/config';
import type { ActionId, SimEventMap } from '../sim/events';
import type { GameScene } from './GameScene';

export const HUD_SCENE_KEY = 'Hud';

const ACTION_LABELS: Record<ActionId, string> = {
  explore: 'Explorar',
  loot: 'Saquear',
  shoot: 'Disparar',
  melee: 'Cuerpo a cuerpo',
  flee: 'Huir',
  hide: 'Esconderse',
  barricade: 'Barricar',
  reload: 'Recargar',
  rest: 'Descansar',
  goToSignal: 'Ir a señal',
};

/**
 * HUD provisional (el definitivo llega en M3): timer, estado del personaje, puntaje y
 * log narrado (Tab). Escena paralela para no heredar el zoom de la cámara del juego.
 */
export class HudScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private timer!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private endText!: Phaser.GameObjects.Text;
  private log: string[] = [];
  private logVisible = true;

  constructor() {
    super(HUD_SCENE_KEY);
  }

  init(data: { game: GameScene }): void {
    this.gameScene = data.game;
    this.log = [];
  }

  create(): void {
    const font = { fontFamily: 'monospace', color: '#e8e8e8' };
    this.timer = this.add
      .text(0, 12, '5:00', { ...font, fontSize: '28px', stroke: '#000', strokeThickness: 5 })
      .setOrigin(0.5, 0);
    this.status = this.add.text(12, 12, '', {
      ...font,
      fontSize: '13px',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 6 },
    });
    this.logText = this.add
      .text(0, 12, '', {
        ...font,
        fontSize: '12px',
        backgroundColor: '#000000aa',
        padding: { x: 8, y: 6 },
        wordWrap: { width: 320 },
      })
      .setOrigin(1, 0);
    this.endText = this.add
      .text(0, 0, '', {
        ...font,
        fontSize: '30px',
        stroke: '#000',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5)
      .setVisible(false);

    const world = this.gameScene.world;
    for (const type of NARRATED_EVENTS) {
      world.events.on(type, (e: SimEventMap[typeof type]) => {
        const line = narrate(world, type, e);
        if (!line) return;
        this.log.push(`${formatClock(world.timeLeft)}  ${line}`);
        if (this.log.length > renderConfig.hud.logLines) this.log.shift();
      });
    }

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'TAB', (e: KeyboardEvent) => {
      e.preventDefault();
      this.logVisible = !this.logVisible;
    });
  }

  override update(): void {
    const { width, height } = this.scale;
    const world = this.gameScene.world;
    const s = world.survivor;
    this.timer.setPosition(width / 2, 12).setText(formatClock(world.timeLeft));

    const ammo =
      s.firearms.map((f) => `${f.def.name} ${f.mag}/${f.reserve}`).join(' · ') ||
      'sin armas de fuego';
    const inv = Object.entries(s.inventory)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${ITEMS.find((i) => i.id === k)?.name ?? k} ×${n}`)
      .join(' ');
    this.status.setText(
      [
        `${s.character.fullName}`,
        `Intención: ${s.ai.current ? ACTION_LABELS[s.ai.current] : '—'}${s.ai.panic ? ' (pánico)' : ''}`,
        `Aguante ${'▮'.repeat(Math.round(s.stamina * 10)).padEnd(10, '▯')}${s.woundTimer > 0 ? '  HERIDO' : ''}`,
        `${ammo}`,
        inv ? `Objetos: ${inv}` : '',
        `Puntos ${world.score.raw} ×${world.score.streak.toFixed(1)}`,
        'Postura: — (M4)',
      ]
        .filter(Boolean)
        .join('\n'),
    );

    this.logText
      .setPosition(width - 12, 12)
      .setVisible(this.logVisible && this.log.length > 0)
      .setText(this.log.join('\n'));

    const o = world.outcome;
    if (o && !this.endText.visible) {
      this.endText
        .setText(
          o.result === 'survived'
            ? `${s.character.name} sobrevivió`
            : `${s.character.name} murió en el ${formatClock(o.time)}`,
        )
        .setColor(o.result === 'survived' ? '#9cc47f' : '#e0563b')
        .setVisible(true);
    }
    this.endText.setPosition(width / 2, height / 2);
  }
}
