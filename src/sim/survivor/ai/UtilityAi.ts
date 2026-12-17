import aiData from '../../../data/ai.json';
import charactersData from '../../../data/characters.json';
import traitsData from '../../../data/traits.json';
import { chooseFirearm } from '../../rules/combat';
import { callPoliceRadio } from '../../rules/loot';
import type { World } from '../../World';
import { ACTIONS, type ActionDef } from './actions';
import { buildContext, type AiContext } from './context';
import type { ActionId } from '../../events';
import type { ActionScore } from './types';
import { directiveWeight, postureWeight, statWeight, traitWeight } from './weights';

const T = traitsData.rules;
const DECISION_RADIO_SAFE = 6;

/** score(a) = Π cᵢ(a) × w_directiva × w_postura × w_rasgos (× stats). */
export function scoreActions(ctx: AiContext): ActionScore[] {
  const s = ctx.world.survivor;
  // Un arma con silenciador cuenta como "silenciosa" para la directiva de Uso de armas.
  const gun = chooseFirearm(ctx.world, true);
  const silentGun = gun !== null && gun.def.noise <= aiData.silentWeapons.maxNoise;
  return ACTIONS.map((a) => {
    const { raw, c } = a.score(ctx);
    const d =
      a.id === 'shoot' && silentGun
        ? {
            ...ctx.directives,
            weaponsUse: Math.max(ctx.directives.weaponsUse, aiData.silentWeapons.weaponsUseFloor),
          }
        : ctx.directives;
    const weight =
      directiveWeight(a.id, d) *
      statWeight(a.id, s) *
      traitWeight(a.id, s, ctx.panic) *
      postureWeight(ctx.world, a.id);
    return { id: a.id, raw, weight, final: raw * weight, considerations: c };
  });
}

function updatePerceptionMemory(world: World, ctx: AiContext): void {
  const ai = world.survivor.ai;
  ai.visibleIds = ctx.visible.map((z) => z.id);
  for (const z of ctx.visible) ai.lastSeen.set(z.id, { pos: { ...z.pos }, time: world.time });
  for (const [id, seen] of ai.lastSeen) {
    const z = world.zombieById(id);
    if (!z || z.state === 'dead' || world.time - seen.time > aiData.hunt.memorySeconds)
      ai.lastSeen.delete(id);
  }
}

function updateImpulse(world: World, ctx: AiContext): void {
  const s = world.survivor;
  if (!s.traits.impulsive) return;
  if (s.ai.impulseCheckTimer > 0 || ctx.visible.length === 0) return;
  s.ai.impulseCheckTimer = T.impulseCheckSeconds;
  if (world.rng.chance(T.impulseChance)) s.ai.impulseTimer = T.impulseDurationSeconds;
}

function maybeCallRadio(world: World, ctx: AiContext): void {
  const s = world.survivor;
  if (s.character.ability !== 'policeRadio' || s.radioUsed) return;
  if (ctx.nearestDist < DECISION_RADIO_SAFE) return;
  const lowAmmo =
    s.firearms.length > 0 &&
    s.totalAmmo <= charactersData.abilities.policeRadio.ammoThresholdRounds;
  const hurtNoKit = s.woundTimer > 0 && s.inventory.medkit === 0;
  if (lowAmmo || hurtNoKit) callPoliceRadio(world);
}

function startAction(world: World, ctx: AiContext, def: ActionDef): boolean {
  const s = world.survivor;
  const exec = def.start(ctx);
  if (!exec) return false;
  const prev = s.ai.current;
  s.ai.current = def.id;
  s.ai.exec = exec;
  if (prev !== def.id) {
    world.events.emit('actionChanged', {
      action: def.id,
      prev,
      visible: ctx.visible.length,
      targetHouse: exec.targetHouse,
      panic: ctx.panic,
    });
  }
  return true;
}

/**
 * Ciclo de decisión (cada 0.25 s): percibir → puntuar → ponderar → elegir con histéresis.
 * Solo cambia de acción si la mejor supera a la actual por el margen de histéresis (0.1).
 */
export function decide(world: World): void {
  const s = world.survivor;
  if (!s.alive || s.mode === 'grappled') return;
  const ctx = buildContext(world);
  updatePerceptionMemory(world, ctx);
  updateImpulse(world, ctx);
  maybeCallRadio(world, ctx);
  if (ctx.panic && !s.ai.panic) world.events.emit('panicStarted', {});
  s.ai.panic = ctx.panic;

  const scores = scoreActions(ctx);
  s.ai.scores = scores;
  const ranked = pickOrder(scores, s.ai.exec ? s.ai.current : null);
  if (ranked === null) return;
  if (ranked.length === 0) {
    s.ai.current = null;
    s.ai.exec = null;
    return;
  }
  for (const id of ranked) {
    const def = ACTIONS.find((a) => a.id === id);
    if (def && startAction(world, ctx, def)) return;
  }
}

/**
 * Elección con histéresis. Devuelve null si conviene mantener la acción actual; si no, las
 * candidatas (puntaje > 0) de mejor a peor para intentar arrancarlas en ese orden.
 */
export function pickOrder(
  scores: readonly ActionScore[],
  current: ActionId | null,
): ActionId[] | null {
  const ranked = [...scores].filter((x) => x.final > 0).sort((a, b) => b.final - a.final);
  const best = ranked[0];
  const cur = current ? scores.find((x) => x.id === current) : undefined;
  if (cur && cur.final > 0 && best) {
    if (best.id === cur.id) return null;
    if (best.final < cur.final + aiData.hysteresis) return null;
  }
  return ranked.map((x) => x.id);
}

/** Ejecuta la acción actual; al terminar fuerza una nueva decisión en el siguiente tick. */
export function tickAction(world: World, dt: number): void {
  const s = world.survivor;
  if (!s.alive || s.mode === 'grappled') return;
  const exec = s.ai.exec;
  if (!exec) return;
  const def = ACTIONS.find((a) => a.id === exec.id);
  if (!def) return;
  const result = def.tick(world, exec, dt);
  if (result !== 'running') {
    s.ai.exec = null;
    s.decisionTimer = 0;
  }
}
