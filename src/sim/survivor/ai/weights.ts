import aiData from '../../../data/ai.json';
import traitsData from '../../../data/traits.json';
import type { Directives } from '../../config';
import type { ActionId } from '../../events';
import type { Survivor } from '../Survivor';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** w_directiva: cada slider que afecta a la acción interpola entre [min, max]. */
export function directiveWeight(action: ActionId, d: Directives): number {
  const map =
    (aiData.directiveWeights as unknown as Record<string, Record<string, number[]>>)[action] ?? {};
  let w = 1;
  for (const [slider, range] of Object.entries(map)) {
    const v = d[slider as keyof Directives];
    if (v === undefined || !range || range.length < 2) continue;
    w *= lerp(range[0] as number, range[1] as number, v / 100);
  }
  return w;
}

/** Stats que favorecen acciones (Fuerza → cuerpo a cuerpo, Sigilo → esconderse). */
export function statWeight(action: ActionId, s: Survivor): number {
  const W = aiData.statWeights;
  const st = s.character.stats;
  if (action === 'melee') {
    const w = 1 + W.meleePerStrength * (st.strength - W.meleeStrengthPivot);
    return s.hasMeleeWeapon ? w : w * W.unarmedMeleeMultiplier;
  }
  if (action === 'hide') return 1 + W.hidePerStealth * (st.stealth - W.hideStealthPivot);
  return 1;
}

/** w_rasgos (y pánico). */
export function traitWeight(action: ActionId, s: Survivor, panic: boolean): number {
  let w = 1;
  if (action === 'loot' && s.traits.extraLootPerHouse > 0) w *= aiData.traitWeights.scavengerLoot;
  if (action === 'flee' && panic) w *= traitsData.rules.panicFleeMultiplier;
  return w;
}

/** w_postura: las posturas llegan en M4; por ahora neutras. */
export function postureWeight(_action: ActionId): number {
  return 1;
}
