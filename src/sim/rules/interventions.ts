import data from '../../data/interventions.json';
import type { ActionId } from '../events';
import { dist, type Vec } from '../math';
import type { World } from '../World';
import { releaseGrapple } from './grapple';
import { placeCrate } from './loot';

export type PostureId = keyof typeof data.postures;
export type MiracleId = keyof typeof data.miracles;
export const POSTURES = Object.keys(data.postures) as PostureId[];
export const MIRACLES = data.order as MiracleId[];

/** Intervenciones del jugador: se encolan y se aplican al inicio del siguiente tick (determinismo). */
export type Command =
  | { type: 'posture'; posture: PostureId | null }
  | { type: 'miracle'; miracle: MiracleId; target?: Vec };

export interface Alarm {
  pos: Vec;
  timeLeft: number;
  pulseTimer: number;
}

export interface InterventionState {
  posture: PostureId | null;
  postureCooldown: number;
  influence: number;
  influenceTimer: number;
  fogTimer: number;
  signalTimer: number;
  alarms: Alarm[];
  miraclesUsed: number;
  commands: Command[];
}

export function createInterventionState(): InterventionState {
  return {
    posture: null,
    postureCooldown: 0,
    influence: data.influence.start,
    influenceTimer: 0,
    fogTimer: 0,
    signalTimer: 0,
    alarms: [],
    miraclesUsed: 0,
    commands: [],
  };
}

export function miracleCost(id: MiracleId): number {
  return data.miracles[id].cost;
}

/** Qué tanto obedece la postura (Nervioso o Impulsivo no obedecen al 100%). */
export function obedience(world: World): number {
  const t = world.survivor.traitIds;
  let o = data.obedience.default;
  if (t.includes('nervous')) o = Math.min(o, data.obedience.nervous);
  if (t.includes('impulsive')) o = Math.min(o, data.obedience.impulsive);
  return o;
}

/** w_postura: la postura se suma a las directivas (multiplica), atenuada por la obediencia. */
export function postureWeight(world: World, action: ActionId): number {
  const p = world.interventions.posture;
  if (!p) return 1;
  const w = (data.postures[p].weights as Partial<Record<ActionId, number>>)[action];
  if (w === undefined) return 1;
  return 1 + (w - 1) * obedience(world);
}

export function postureFleeBonus(world: World): number {
  const p = world.interventions.posture;
  return p ? ((data.postures[p] as { fleeTriggerBonus?: number }).fleeTriggerBonus ?? 0) : 0;
}

export function canChangePosture(world: World): boolean {
  return world.interventions.postureCooldown <= 0;
}

/** ¿Se puede usar el milagro ahora? Devuelve el motivo si no. */
export function miracleBlocker(world: World, id: MiracleId, target?: Vec): string | null {
  const st = world.interventions;
  if (!world.survivor.alive || world.outcome) return 'la partida terminó';
  if (st.influence < miracleCost(id)) return 'falta Influencia';
  if (id === 'signal' && !target) return 'elige un punto';
  if (id === 'carAlarm' && (!target || !nearestCar(world, target))) return 'elige un auto';
  if (id === 'push' && !world.survivor.grapple) return 'solo durante un forcejeo';
  if (id === 'fog' && st.fogTimer > 0) return 'la niebla ya está activa';
  return null;
}

function nearestCar(world: World, p: Vec): Vec | null {
  let best: Vec | null = null;
  for (const c of world.cars) {
    if (dist(c, p) <= data.miracles.carAlarm.pickRadius && (!best || dist(c, p) < dist(best, p)))
      best = c;
  }
  return best;
}

function applyCommand(world: World, cmd: Command): void {
  const st = world.interventions;
  if (cmd.type === 'posture') {
    if (!canChangePosture(world) || cmd.posture === st.posture) return;
    st.posture = cmd.posture;
    st.postureCooldown = data.postureCooldownSeconds;
    world.survivor.decisionTimer = 0;
    world.events.emit('postureChanged', { posture: cmd.posture });
    return;
  }
  const id = cmd.miracle;
  if (miracleBlocker(world, id, cmd.target)) return;
  st.influence -= miracleCost(id);
  st.miraclesUsed++;
  let pos: Vec | null = cmd.target ? { ...cmd.target } : null;
  switch (id) {
    case 'signal':
      world.signal = { x: Math.round(cmd.target!.x), y: Math.round(cmd.target!.y) };
      st.signalTimer = data.miracles.signal.durationSeconds;
      world.survivor.decisionTimer = 0;
      break;
    case 'carAlarm': {
      const car = nearestCar(world, cmd.target!)!;
      pos = car;
      st.alarms.push({ pos: car, timeLeft: data.miracles.carAlarm.durationSeconds, pulseTimer: 0 });
      break;
    }
    case 'supplies': {
      const s = world.survivor;
      const needsAmmo = s.firearms.length > 0 && s.totalAmmo <= (s.firearms[0]?.def.magazine ?? 10);
      const crate = placeCrate(
        world,
        data.miracles.supplies.minDistance,
        data.miracles.supplies.maxDistance,
        needsAmmo,
      );
      pos = crate?.pos ?? null;
      break;
    }
    case 'push':
      releaseGrapple(world);
      break;
    case 'fog':
      st.fogTimer = data.miracles.fog.durationSeconds;
      break;
  }
  world.events.emit('miracleCast', { miracle: id, pos });
}

export function updateInterventions(world: World, dt: number): void {
  const st = world.interventions;
  const cmds = st.commands;
  st.commands = [];
  for (const c of cmds) applyCommand(world, c);

  if (st.postureCooldown > 0) st.postureCooldown = Math.max(0, st.postureCooldown - dt);
  if (st.fogTimer > 0) st.fogTimer = Math.max(0, st.fogTimer - dt);
  if (st.influence < data.influence.max) {
    st.influenceTimer += dt;
    if (st.influenceTimer >= data.influence.regenSeconds - 1e-9) {
      st.influenceTimer -= data.influence.regenSeconds;
      st.influence++;
    }
  } else {
    st.influenceTimer = 0;
  }
  if (world.signal) {
    st.signalTimer -= dt;
    if (st.signalTimer <= 0) world.signal = null;
  }
  const A = data.miracles.carAlarm;
  for (const a of st.alarms) {
    a.timeLeft -= dt;
    a.pulseTimer -= dt;
    if (a.pulseTimer <= 0 && a.timeLeft > 0) {
      a.pulseTimer = A.pulseSeconds;
      world.emitNoise({ pos: { ...a.pos }, radius: A.radius, kind: 'distraction', sourceId: null });
    }
  }
  st.alarms = st.alarms.filter((a) => a.timeLeft > 0);
}

/** Factor de visión de los zombies (Niebla: la mitad). */
export function zombieVisionFactor(world: World): number {
  return world.interventions.fogTimer > 0 ? data.miracles.fog.visionFactor : 1;
}
