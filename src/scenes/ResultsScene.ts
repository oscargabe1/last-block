import Phaser from 'phaser';
import type { MatchSummary } from '../sim/rules/summary';
import { ResultsScreen } from '../ui/ResultsScreen';
import { SELECT_SCENE_KEY } from './SelectScene';

export const RESULTS_SCENE_KEY = 'Results';

/** Resultados (UI en HTML): reintentar con la misma configuración o volver a seleccionar. */
export class ResultsScene extends Phaser.Scene {
  private screen: ResultsScreen | null = null;

  constructor() {
    super(RESULTS_SCENE_KEY);
  }

  create(data: { summary: MatchSummary }): void {
    const { summary } = data;
    this.cameras.main.setBackgroundColor('#0b0d10');
    this.screen = new ResultsScreen(
      summary,
      () => this.scene.start('Game', { config: summary.config }),
      () => this.scene.start(SELECT_SCENE_KEY, { config: summary.config }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.screen?.destroy();
      this.screen = null;
    });
  }
}
