import directivesData from '../data/directives.json';
import {
  CHARACTERS,
  ITEMS,
  PRESETS,
  SECONDARY_OPTIONS,
  TRAITS,
  getWeapon,
  validateMatchConfig,
  type Directives,
  type ItemId,
  type MatchConfig,
  type Stats,
} from '../sim/config';
import { h, uiRoot } from './dom';

const STAT_LABELS: Record<keyof Stats, string> = {
  aim: 'Puntería',
  strength: 'Fuerza',
  speed: 'Velocidad',
  stealth: 'Sigilo',
  perception: 'Percepción',
  stamina: 'Aguante',
};
const DENSITY_LABELS: Record<MatchConfig['density'], string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta ×1.5',
};

/**
 * Pantalla de selección y customización: personaje, rasgos (2+1), equipo, directivas
 * (sliders + presets) y modificadores. HTML/CSS sobre el canvas, usable en pantallas angostas.
 */
export class SelectScreen {
  private readonly el: HTMLElement;
  private config: MatchConfig;

  constructor(
    initial: MatchConfig,
    private readonly onStart: (config: MatchConfig) => void,
  ) {
    this.config = structuredClone(initial);
    this.el = h('div', { class: 'screen' });
    uiRoot().append(this.el);
    this.render();
  }

  destroy(): void {
    this.el.remove();
  }

  private set(patch: Partial<MatchConfig>): void {
    this.config = { ...this.config, ...patch };
    this.render();
  }

  private render(): void {
    const scroll = this.el.scrollTop;
    this.el.replaceChildren(
      h(
        'div',
        { class: 'wrap' },
        h('h1', {}, 'LAST BLOCK'),
        h('p', { class: 'sub' }, 'Prepara a tu superviviente. No lo controlas: lo observas.'),
        this.characters(),
        this.traits(),
        this.loadout(),
        this.directives(),
        this.modifiers(),
        this.actions(),
      ),
    );
    this.el.scrollTop = scroll;
  }

  private characters(): HTMLElement {
    return h(
      'section',
      {},
      h('h2', {}, '1 · Personaje'),
      h(
        'div',
        { class: 'grid' },
        ...CHARACTERS.map((c) =>
          h(
            'button',
            {
              class: `card${c.id === this.config.characterId ? ' selected' : ''}`,
              style: `--accent:${c.color}`,
              onclick: () => this.set({ characterId: c.id }),
            },
            h('h3', {}, c.fullName),
            h(
              'div',
              { class: 'role' },
              `${c.role} · ${c.kit.map((k) => getWeapon(k).name).join(' + ')}`,
            ),
            ...(Object.keys(STAT_LABELS) as (keyof Stats)[]).map((k) =>
              h(
                'div',
                { class: 'stat' },
                h('span', {}, STAT_LABELS[k]),
                h('div', { class: 'bar' }, h('i', { style: `width:${c.stats[k] * 10}%` })),
                h('span', {}, String(c.stats[k])),
              ),
            ),
            h('div', { class: 'ability' }, h('b', {}, `${c.abilityName}: `), c.abilityText),
          ),
        ),
      ),
    );
  }

  private traits(): HTMLElement {
    const chosen = this.config.traits;
    const pos = chosen.filter((id) => TRAITS.find((t) => t.id === id)?.kind === 'positive');
    const neg = chosen.filter((id) => TRAITS.find((t) => t.id === id)?.kind === 'negative');
    const toggle = (id: string, kind: 'positive' | 'negative') => {
      if (chosen.includes(id)) {
        this.set({ traits: chosen.filter((x) => x !== id) });
        return;
      }
      const same = kind === 'positive' ? pos : neg;
      const limit = kind === 'positive' ? 2 : 1;
      // Al llegar al límite, reemplaza el más antiguo de ese tipo.
      const drop = same.length >= limit ? same[0] : undefined;
      this.set({ traits: [...chosen.filter((x) => x !== drop), id] });
    };
    const chips = (kind: 'positive' | 'negative') =>
      h(
        'div',
        { class: 'chips' },
        ...TRAITS.filter((t) => t.kind === kind).map((t) =>
          h(
            'button',
            {
              class: `chip ${kind}${chosen.includes(t.id) ? ' selected' : ''}`,
              onclick: () => toggle(t.id, kind),
            },
            t.name,
            h('small', {}, t.text),
          ),
        ),
      );
    return h(
      'section',
      {},
      h('h2', {}, `2 · Rasgos (${pos.length}/2 positivos · ${neg.length}/1 negativo)`),
      chips('positive'),
      h('div', { style: 'height:8px' }),
      chips('negative'),
    );
  }

  private loadout(): HTMLElement {
    const option = <T extends string | null>(
      label: string,
      value: T,
      current: T,
      onPick: (v: T) => void,
      note?: string,
    ) =>
      h(
        'button',
        { class: `chip${value === current ? ' selected' : ''}`, onclick: () => onPick(value) },
        label,
        note ? h('small', {}, note) : null,
      );
    return h(
      'section',
      {},
      h('h2', {}, '3 · Equipo'),
      h('p', { class: 'sub' }, 'Arma secundaria'),
      h(
        'div',
        { class: 'chips' },
        option('Ninguna', null, this.config.secondary, (v) => this.set({ secondary: v })),
        ...SECONDARY_OPTIONS.map((id) => {
          const w = getWeapon(id);
          return option(
            w.name,
            id as string | null,
            this.config.secondary,
            (v) => this.set({ secondary: v }),
            w.kind === 'firearm' ? 'ruidosa, corta distancia' : 'silenciosa',
          );
        }),
      ),
      h('p', { class: 'sub', style: 'margin-top:10px' }, 'Objeto utilitario'),
      h(
        'div',
        { class: 'chips' },
        option('Ninguno', null as ItemId | null, this.config.item, (v) => this.set({ item: v })),
        ...ITEMS.map((it) =>
          option(
            it.name,
            it.id as ItemId | null,
            this.config.item,
            (v) => this.set({ item: v }),
            it.text,
          ),
        ),
      ),
    );
  }

  private directives(): HTMLElement {
    const labels = directivesData.labels as Record<keyof Directives, string[]>;
    const keys = Object.keys(labels) as (keyof Directives)[];
    return h(
      'section',
      {},
      h('h2', {}, '4 · Directivas'),
      h(
        'div',
        { class: 'chips', style: 'margin-bottom:8px' },
        ...PRESETS.map((p) => {
          const active = keys.every((k) => this.config.directives[k] === p.values[k]);
          return h(
            'button',
            {
              class: `chip${active ? ' selected' : ''}`,
              onclick: () => this.set({ directives: { ...p.values } }),
            },
            p.name,
            h('small', {}, p.text),
          );
        }),
      ),
      ...keys.map((k) => {
        const [name, left, right] = labels[k] ?? [k, '', ''];
        const value = h('span', {}, String(this.config.directives[k]));
        const input = h('input', {
          type: 'range',
          min: 0,
          max: 100,
          step: 5,
          value: this.config.directives[k],
          oninput: (e: Event) => {
            const v = Number((e.target as HTMLInputElement).value);
            value.textContent = String(v);
            this.config = { ...this.config, directives: { ...this.config.directives, [k]: v } };
          },
          // Al soltar, re-renderiza para actualizar qué preset coincide.
          onchange: () => this.render(),
        });
        return h(
          'div',
          { class: 'slider' },
          h('label', {}, name ?? k),
          input,
          value,
          h('div', { class: 'ends' }, h('span', {}, left ?? ''), h('span', {}, right ?? '')),
        );
      }),
    );
  }

  private modifiers(): HTMLElement {
    const seed = h('input', {
      type: 'number',
      value: this.config.seed,
      min: 0,
      onchange: (e: Event) => {
        const v = Number.parseInt((e.target as HTMLInputElement).value, 10);
        if (Number.isFinite(v) && v >= 0) this.config = { ...this.config, seed: v };
      },
    });
    return h(
      'section',
      {},
      h('h2', {}, '5 · Condiciones'),
      h(
        'div',
        { class: 'row' },
        h('span', {}, 'Densidad de zombies:'),
        h(
          'div',
          { class: 'chips' },
          ...(Object.keys(DENSITY_LABELS) as MatchConfig['density'][]).map((d) =>
            h(
              'button',
              {
                class: `chip${this.config.density === d ? ' selected' : ''}`,
                onclick: () => this.set({ density: d }),
              },
              DENSITY_LABELS[d],
            ),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row', style: 'margin-top:8px' },
        h(
          'button',
          {
            class: `chip${this.config.scarceAmmo ? ' selected' : ''}`,
            onclick: () => this.set({ scarceAmmo: !this.config.scarceAmmo }),
          },
          'Munición escasa ×1.3',
          h('small', {}, 'La mitad de munición en el loot'),
        ),
      ),
      h(
        'div',
        { class: 'row', style: 'margin-top:8px' },
        h('span', {}, 'Semilla:'),
        seed,
        h(
          'button',
          {
            class: 'chip',
            onclick: () => this.set({ seed: Math.floor(Math.random() * 1_000_000_000) }),
          },
          'Aleatoria',
        ),
      ),
    );
  }

  private actions(): HTMLElement {
    const errors = validateMatchConfig(this.config);
    return h(
      'div',
      { class: 'actions' },
      h(
        'button',
        {
          class: 'btn',
          disabled: errors.length > 0,
          onclick: () => {
            if (validateMatchConfig(this.config).length === 0)
              this.onStart(structuredClone(this.config));
          },
        },
        'Comenzar',
      ),
      errors.length > 0 ? h('span', { class: 'error' }, errors.join(' · ')) : null,
    );
  }
}
