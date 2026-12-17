import interventionsData from '../data/interventions.json';
import { ITEMS } from '../sim/config';
import type { SimEventMap } from '../sim/events';

/** Datos mínimos que el narrador necesita del mundo. */
export interface NarratorWorld {
  survivor: { character: { name: string } };
  houseName(id: number): string;
}

type Narrate = {
  [K in keyof SimEventMap]?: (w: NarratorWorld, e: SimEventMap[K]) => string | null;
};

const POSTURE_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(interventionsData.postures).map(([k, v]) => [k, v.name]),
);
const MIRACLE_LINES: Record<string, string> = {
  signal: 'Una señal marca el camino',
  carAlarm: '¡Suena la alarma de un auto!',
  supplies: 'Caen suministros cerca',
  push: 'Un empujón milagroso lo libera',
  fog: 'Una niebla espesa cubre la cuadra',
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const itemName = (id: string) => ITEMS.find((i) => i.id === id)?.name ?? id;
const place = (w: NarratorWorld, id: number | null) =>
  id === null ? null : id < 0 ? 'la caja de refuerzo' : w.houseName(id);

/** Convierte eventos de la simulación en frases para el log ("Kane vio 3 zombies y decidió huir"). */
const NARRATE: Narrate = {
  actionChanged: (w, e) => {
    const n = w.survivor.character.name;
    const house = place(w, e.targetHouse);
    const seen = e.visible > 0 ? `vio ${plural(e.visible, 'zombie', 'zombies')} y ` : '';
    switch (e.action) {
      case 'explore':
        return house ? `${n} va a explorar ${house}` : `${n} recorre la cuadra`;
      case 'loot':
        return `${n} se pone a saquear ${house ?? 'un escondite'}`;
      case 'shoot':
        return `${n} ${seen}abre fuego`;
      case 'melee':
        return `${n} se lanza cuerpo a cuerpo`;
      case 'flee':
        return `${n} ${seen}decidió huir${e.panic ? ', presa del pánico' : ''}`;
      case 'hide':
        return `${n} se esconde de zombies que aún no lo han visto`;
      case 'barricade':
        return `${n} decide barricar ${house ?? 'la casa'}`;
      case 'reload':
        return `${n} recarga`;
      case 'rest':
        return `${n} se detiene a recuperar el aliento`;
      case 'goToSignal':
        return `${n} sigue la señal`;
    }
    return null;
  },
  houseEntered: (w, e) =>
    e.first
      ? `${w.survivor.character.name} entra a ${w.houseName(e.houseId)} por primera vez`
      : null,
  grappleStarted: (w, e) =>
    `¡Un zombie agarra a ${w.survivor.character.name}!${e.medkit ? ' Usa el botiquín.' : ''}`,
  grappleEnded: (w, e) =>
    `${w.survivor.character.name} se libera${e.finished ? ' y lo remata' : ', herido'}`,
  zombieKilled: (w, e) =>
    e.headshot
      ? '¡Headshot!'
      : e.cause === 'firearm'
        ? `${w.survivor.character.name} abate a un zombie`
        : `${w.survivor.character.name} elimina a un zombie cuerpo a cuerpo`,
  lootCollected: (w, e) =>
    `${w.survivor.character.name} encuentra ${e.items.map(itemName).join(', ')}` +
    (e.fumbled ? ' — ¡tira algo y hace ruido!' : ''),
  itemThrown: (w, e) => `${w.survivor.character.name} lanza ${itemName(e.item)} para distraerlos`,
  radioCalled: (w, e) => `${w.survivor.character.name} pide refuerzo por radio: ${e.contents}`,
  barricadeBuilt: (w, e) =>
    `${w.survivor.character.name} barrica una puerta de ${w.houseName(e.houseId)}` +
    (e.material === 'furniture' ? ' con muebles' : ' con cinta'),
  barricadeBroken: (w, e) => `Los zombies rompen la barricada de ${w.houseName(e.houseId)}`,
  trailStarted: (w, e) =>
    `Demasiado tiempo en ${w.houseName(e.houseId)}: los zombies siguen el rastro`,
  waveSpawned: (w, e) =>
    e.count === 0
      ? null
      : `Oleada ${e.wave}: ${plural(e.count, 'zombie', 'zombies')}` +
        (e.targetHouse !== null ? ` hacia ${w.houseName(e.targetHouse)}` : ''),
  postureChanged: (w, e) =>
    e.posture
      ? `Postura: ${POSTURE_NAMES[e.posture] ?? e.posture} — ${w.survivor.character.name} cambia de plan`
      : `${w.survivor.character.name} vuelve a sus directivas`,
  miracleCast: (_w, e) => MIRACLE_LINES[e.miracle] ?? null,
  panicStarted: (w) => `${w.survivor.character.name} entra en pánico`,
  survivorDied: (w) => `${w.survivor.character.name} murió`,
  matchEnded: (w, e) =>
    e.result === 'survived' ? `¡${w.survivor.character.name} sobrevivió la noche!` : null,
};

export function narrate<K extends keyof SimEventMap>(
  w: NarratorWorld,
  type: K,
  e: SimEventMap[K],
): string | null {
  const fn = NARRATE[type] as ((w: NarratorWorld, e: SimEventMap[K]) => string | null) | undefined;
  return fn ? fn(w, e) : null;
}

export const NARRATED_EVENTS = Object.keys(NARRATE) as (keyof SimEventMap)[];
