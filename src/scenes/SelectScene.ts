import Phaser from 'phaser';
import { defaultMatchConfig, type MatchConfig } from '../sim/config';
import { SelectScreen } from '../ui/SelectScreen';

export const SELECT_SCENE_KEY = 'Select';

/** Última configuración usada en esta sesión (para "Cambiar personaje"). */
let lastConfig: MatchConfig | null = null;

function urlSeed(): number | undefined {
  const v = Number.parseInt(new URLSearchParams(window.location.search).get('seed') ?? '', 10);
  return Number.isFinite(v) ? v : undefined;
}

/** Selección de personaje + customización (UI en HTML). */
export class SelectScene extends Phaser.Scene {
  private screen: SelectScreen | null = null;

  constructor() {
    super(SELECT_SCENE_KEY);
  }

  create(data: { config?: MatchConfig }): void {
    const initial =
      data.config ??
      lastConfig ??
      defaultMatchConfig(urlSeed() ?? Math.floor(Math.random() * 1_000_000_000));
    this.cameras.main.setBackgroundColor('#0b0d10');
    this.screen = new SelectScreen(initial, (config) => {
      lastConfig = config;
      this.scene.start('Game', { config });
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.screen?.destroy();
      this.screen = null;
    });
  }
}
