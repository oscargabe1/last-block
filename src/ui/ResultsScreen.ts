import type { ScoreCategory } from '../sim/events';
import type { MatchSummary } from '../sim/rules/summary';
import { formatClock } from '../render/format';
import { h, uiRoot } from './dom';

const CATEGORY_LABELS: Record<ScoreCategory, string> = {
  survived: 'Sobrevivir los 5:00',
  houseFirstEntry: 'Casas nuevas',
  lootPoint: 'Puntos saqueados',
  firearmKill: 'Bajas con arma de fuego',
  meleeKill: 'Bajas cuerpo a cuerpo',
  headshotBonus: 'Headshots (bonus)',
  grappleEscaped: 'Forcejeos superados',
};

/** Pantalla de resultados: desglose de puntos, semilla, reintentar / cambiar personaje. */
export class ResultsScreen {
  private readonly el: HTMLElement;

  constructor(summary: MatchSummary, onRetry: () => void, onChange: () => void) {
    const s = summary;
    const survived = s.result === 'survived';
    const row = (label: string, value: string) =>
      h('tr', {}, h('td', {}, label), h('td', { class: 'num' }, value));
    this.el = h(
      'div',
      { class: 'screen' },
      h(
        'div',
        { class: 'wrap' },
        h(
          'h1',
          { class: survived ? 'result-survived' : 'result-died' },
          survived
            ? `${s.characterName} sobrevivió`
            : `${s.characterName} murió en el ${formatClock(s.time)}`,
        ),
        h('p', { class: 'big' }, `${s.finalScore} pts`),
        h('h2', {}, 'Partida'),
        h(
          'table',
          {},
          row(
            'Zombies eliminados',
            `${s.kills} (${s.firearmKills} a tiros · ${s.meleeKills} cuerpo a cuerpo)`,
          ),
          row('Casas saqueadas', `${s.housesLooted} (${s.lootPoints} puntos de loot)`),
          row(
            'Disparos / aciertos',
            `${s.shots} / ${s.hits}${s.headshots ? ` · ${s.headshots} headshots` : ''}`,
          ),
          row('Milagros usados', String(s.miraclesUsed)),
          row('Semilla', String(s.config.seed)),
        ),
        h('h2', {}, 'Puntos'),
        h(
          'table',
          {},
          ...s.breakdown.map((b) =>
            row(`${CATEGORY_LABELS[b.category]} ×${b.count}`, String(b.points)),
          ),
          row('Subtotal (con racha)', String(s.rawScore)),
          ...s.modifiers.map((m) => row(m.label, `×${m.multiplier}`)),
          row('Total', String(s.finalScore)),
        ),
        h(
          'div',
          { class: 'actions' },
          h('button', { class: 'btn', onclick: onRetry }, 'Reintentar (misma configuración)'),
          h('button', { class: 'btn secondary', onclick: onChange }, 'Cambiar personaje'),
        ),
      ),
    );
    uiRoot().append(this.el);
  }

  destroy(): void {
    this.el.remove();
  }
}
