import simConfig from '../../data/sim.json';
import survivorData from '../../data/survivor.json';
import { findPath } from '../grid/astar';
import { dist, tileOf, type Vec } from '../math';
import type { World } from '../World';
import type { Zombie } from '../zombies/Zombie';
import { visibleZombies } from './perception';

const AI = survivorData.simpleAi;
const DECISION_DT = simConfig.decisionIntervalSeconds;

/**
 * IA TEMPORAL de M1: explora casas y huye si ve zombies cerca.
 * En M2 se reemplaza por la Utility AI completa.
 */
export function decideSimple(world: World): void {
  const s = world.survivor;
  const seen = visibleZombies(world);
  s.visibleZombieIds = seen.map((z) => z.id);
  const nearest = seen.reduce((m, z) => Math.min(m, dist(s.pos, z.pos)), Infinity);

  if (s.mode === 'flee') {
    if (nearest > AI.fleeSafeDistance) {
      s.ai.calmTimer += DECISION_DT;
      if (s.ai.calmTimer >= AI.fleeCalmSeconds) {
        setMode(world, 'explore', 'ya no ve zombies cerca');
        s.path = [];
        return;
      }
    } else {
      s.ai.calmTimer = 0;
    }
    s.ai.repathTimer -= DECISION_DT;
    const threatened = nearest <= AI.fleeTriggerDistance;
    if (s.path.length === 0 || (threatened && s.ai.repathTimer <= 0)) planFlee(world, seen);
    return;
  }

  if (nearest <= AI.fleeTriggerDistance) {
    setMode(world, 'flee', `vio ${seen.length} zombie${seen.length === 1 ? '' : 's'} cerca`);
    s.ai.lingerTimer = 0;
    s.ai.targetHouse = null;
    planFlee(world, seen);
    return;
  }

  planExplore(world, seen);
}

function setMode(world: World, mode: 'explore' | 'flee', reason: string): void {
  const s = world.survivor;
  if (s.mode === mode) return;
  s.mode = mode;
  s.ai.calmTimer = 0;
  world.events.emit('survivorDecision', { action: mode, reason });
}

/** Costo extra de A* en tiles cerca de zombies conocidos. */
function avoidCost(world: World, zombies: readonly Zombie[]): (x: number, y: number) => number {
  if (zombies.length === 0) return () => 0;
  const { width, height } = world.grid;
  const cost = new Float32Array(width * height);
  const r = AI.zombieAvoidRadius;
  for (const z of zombies) {
    const t = tileOf(z.pos);
    for (let y = t.y - r; y <= t.y + r; y++) {
      for (let x = t.x - r; x <= t.x + r; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const d = Math.hypot(x - z.pos.x, y - z.pos.y);
        if (d <= r)
          cost[y * width + x] = (cost[y * width + x] ?? 0) + AI.zombieAvoidCost * (1 - d / (r + 1));
      }
    }
  }
  return (x, y) => cost[y * width + x] ?? 0;
}

function planFlee(world: World, seen: readonly Zombie[]): void {
  const s = world.survivor;
  const rng = world.rng;
  s.ai.repathTimer = AI.repathSeconds;
  // Amenazas: los que ve más los que lo persiguen de cerca (los oye).
  const threats = world.zombies.filter(
    (z) =>
      z.state !== 'dead' &&
      (seen.includes(z) || (z.state === 'chase' && dist(z.pos, s.pos) < AI.fleeSafeDistance)),
  );
  if (threats.length === 0) return;
  // Dirección "lejos del grupo": opuesta al centroide ponderado por cercanía.
  let ax = 0;
  let ay = 0;
  for (const z of threats) {
    const d = Math.max(0.5, dist(z.pos, s.pos));
    ax += (s.pos.x - z.pos.x) / (d * d);
    ay += (s.pos.y - z.pos.y) / (d * d);
  }
  const away = Math.atan2(ay, ax);
  let best: { tile: Vec; score: number } | null = null;
  for (let i = 0; i < AI.fleeCandidates; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(AI.fleeMinDistance, AI.fleeMaxDistance);
    const tile = tileOf({ x: s.pos.x + Math.cos(a) * d, y: s.pos.y + Math.sin(a) * d });
    if (!world.grid.isWalkable(tile.x, tile.y)) continue;
    const clearance = threats.reduce((m, z) => Math.min(m, dist(tile, z.pos)), Infinity);
    const score = clearance + AI.fleeDirectionWeight * Math.cos(a - away) * d;
    if (!best || score > best.score) best = { tile, score };
  }
  if (!best) return;
  const path = findPath(world.grid, tileOf(s.pos), best.tile, {
    extraCost: avoidCost(world, threats),
  });
  if (path) s.path = path;
}

function planExplore(world: World, seen: readonly Zombie[]): void {
  const s = world.survivor;
  const ai = s.ai;

  if (ai.lingerTimer > 0) return;

  // Llegó a la casa objetivo y terminó de revisarla.
  if (ai.targetHouse !== null && s.path.length === 0) {
    if (s.building === ai.targetHouse) {
      if (!ai.visited.has(ai.targetHouse)) {
        ai.visited.add(ai.targetHouse);
        ai.lingerTimer = AI.exploreLingerSeconds;
        world.events.emit('houseExplored', { houseId: ai.targetHouse });
        return;
      }
    }
    ai.targetHouse = null;
  }
  if (ai.targetHouse !== null) return;

  let candidates = world.houses.filter((h) => !ai.visited.has(h.id) && h.id !== s.building);
  if (candidates.length === 0) {
    ai.visited.clear();
    candidates = world.houses.filter((h) => h.id !== s.building);
  }
  if (candidates.length === 0) return;
  const center = (h: (typeof candidates)[number]): Vec => ({
    x: h.rect.x + h.rect.w / 2,
    y: h.rect.y + h.rect.h / 2,
  });
  candidates.sort((a, b) => dist(s.pos, center(a)) - dist(s.pos, center(b)) || a.id - b.id);
  for (const house of candidates) {
    const goal = world.rng.pick(house.interior);
    const path = findPath(world.grid, tileOf(s.pos), goal, { extraCost: avoidCost(world, seen) });
    if (path) {
      s.path = path;
      ai.targetHouse = house.id;
      world.events.emit('survivorDecision', {
        action: 'explore',
        reason: `va a explorar la casa ${house.id + 1}`,
      });
      return;
    }
  }
}
