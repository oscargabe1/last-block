import aiData from '../../../data/ai.json';
import lootData from '../../../data/loot.json';
import mapData from '../../../data/map.json';
import survivorData from '../../../data/survivor.json';
import type { ActionId } from '../../events';
import { findPath } from '../../grid/astar';
import { hasLineOfSight } from '../../grid/los';
import { dist, tileOf, type Vec } from '../../math';
import { followPath, stepToward } from '../../movement';
import { buildBarricade, barricadeMaterial, openDoors } from '../../rules/barricade';
import { chooseFirearm, fireAt, meleeHit, reload } from '../../rules/combat';
import { woundSpeedMultiplier } from '../../rules/grapple';
import { postureFleeBonus } from '../../rules/interventions';
import { maybeThrowDistraction } from '../../rules/items';
import { collectLoot, knownLoot } from '../../rules/loot';
import type { World } from '../../World';
import type { Zombie } from '../../zombies/Zombie';
import type { AiContext } from './context';
import { newExec, type ExecState } from './types';

const C = aiData.considerations;
const STAMINA = survivorData.stamina;

export type TickResult = 'running' | 'done' | 'failed';
type Scored = { raw: number; c: Record<string, number> };

export interface ActionDef {
  id: ActionId;
  score(ctx: AiContext): Scored;
  /** Prepara la ejecución; null si no se puede empezar (p. ej. sin ruta). */
  start(ctx: AiContext): ExecState | null;
  tick(world: World, exec: ExecState, dt: number): TickResult;
}

// ───────────────────────── utilidades ─────────────────────────

/** Tras golpear o disparar, el estado del zombie cambia (TS no lo ve por el narrowing). */
const isDead = (z: Zombie): boolean => z.state === 'dead';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** 1 si el zombie más cercano está a ≥ safe tiles; baja linealmente al acercarse. */
function safety(nearestDist: number, safe: number): number {
  if (nearestDist >= safe) return 1;
  return Math.max(0.1, nearestDist / safe);
}

/** Costo extra de A* en tiles cerca de zombies conocidos. */
function avoidCost(world: World, zombies: readonly Zombie[]): (x: number, y: number) => number {
  if (zombies.length === 0) return () => 0;
  const { width, height } = world.grid;
  const cost = new Float32Array(width * height);
  const r = aiData.zombieAvoidRadius;
  for (const z of zombies) {
    const t = tileOf(z.pos);
    for (let y = t.y - r; y <= t.y + r; y++) {
      for (let x = t.x - r; x <= t.x + r; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const d = Math.hypot(x - z.pos.x, y - z.pos.y);
        if (d <= r) {
          const i = y * width + x;
          cost[i] = (cost[i] ?? 0) + aiData.zombieAvoidCost * (1 - d / (r + 1));
        }
      }
    }
  }
  return (x, y) => cost[y * width + x] ?? 0;
}

function pathTo(world: World, goal: Vec, avoid: readonly Zombie[]): Vec[] | null {
  const s = world.survivor;
  return findPath(world.grid, tileOf(s.pos), goal, {
    extraCost: avoidCost(world, avoid),
    walkable: world.grid.survivorCanEnter,
  });
}

/** Mueve al personaje por su ruta; correr gasta aguante. */
function move(world: World, dt: number, run: boolean): number {
  const s = world.survivor;
  const canRun = run && (s.running ? s.stamina > 0 : s.stamina >= STAMINA.minStaminaToStartRun);
  s.running = canRun && s.path.length > 0;
  const speed =
    (s.running ? s.derived.runSpeed : s.derived.walkSpeed) * woundSpeedMultiplier(s.woundTimer);
  const moved = followPath(s, speed, dt, world.grid.survivorCanEnter);
  s.movedThisTick += moved;
  return moved;
}

/** Tile desde donde interactuar con algo: el mismo si es transitable, si no el vecino más cercano. */
function approachTile(world: World, target: Vec): Vec | null {
  const { grid } = world;
  if (grid.survivorCanEnter(target.x, target.y)) return target;
  const s = world.survivor;
  let best: Vec | null = null;
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    const t = { x: target.x + dx, y: target.y + dy };
    if (!grid.survivorCanEnter(t.x, t.y)) continue;
    if (!best || dist(t, s.pos) < dist(best, s.pos)) best = t;
  }
  return best;
}

function zombieById(world: World, id: number | null): Zombie | undefined {
  return id === null ? undefined : world.zombieById(id);
}

function faceTo(world: World, p: Vec): void {
  const s = world.survivor;
  s.facing = Math.atan2(p.y - s.pos.y, p.x - s.pos.x);
}

function houseCenter(world: World, id: number): Vec {
  const h = world.houses.find((x) => x.id === id);
  return h ? { x: h.rect.x + h.rect.w / 2, y: h.rect.y + h.rect.h / 2 } : { x: 0, y: 0 };
}

// ───────────────────────── acciones ─────────────────────────

/** Explorar: ir a una casa no visitada (o cazar / recorrer la calle si ya las vio todas). */
const explore: ActionDef = {
  id: 'explore',
  score(ctx): Scored {
    const s = ctx.world.survivor;
    if (ctx.world.interventions.posture === 'refuge') {
      // Refugio: buscar la casa más cercana con puerta; adentro, quedarse.
      const c = { refugio: s.building < 0 ? 1 : 0, seguridad: safety(ctx.nearestDist, 3) };
      return { raw: C.explore.base * c.refugio * c.seguridad, c };
    }
    const unexplored = ctx.world.houses.filter((h) => !s.enteredHouses.has(h.id));
    const c = {
      objetivo: unexplored.length > 0 ? 1 : C.explore.noUnexploredFactor,
      inquietud:
        C.explore.restlessMin + (1 - C.explore.restlessMin) * ctx.world.refuge.restlessness,
      seguridad: safety(ctx.nearestDist, C.explore.safeDistance),
    };
    return { raw: C.explore.base * c.objetivo * c.inquietud * c.seguridad, c };
  },
  start(ctx) {
    const { world } = ctx;
    const s = world.survivor;
    if (world.interventions.posture === 'refuge') {
      const houses = [...world.houses]
        .filter((h) => h.doors.length > 0 && h.interior.length > 0)
        .sort(
          (a, b) => dist(s.pos, houseCenter(world, a.id)) - dist(s.pos, houseCenter(world, b.id)),
        );
      for (const h of houses) {
        const goal = world.rng.pick(h.interior);
        const path = pathTo(world, goal, ctx.visible);
        if (path) {
          s.path = path;
          return newExec('explore', { targetHouse: h.id, targetPos: goal });
        }
      }
      return null;
    }
    const unexplored = world.houses
      .filter((h) => !s.enteredHouses.has(h.id) && h.id !== s.building)
      .sort(
        (a, b) =>
          dist(s.pos, houseCenter(world, a.id)) - dist(s.pos, houseCenter(world, b.id)) ||
          a.id - b.id,
      );
    for (const h of unexplored) {
      const goal = world.rng.pick(h.interior);
      const path = pathTo(world, goal, ctx.visible);
      if (path) {
        s.path = path;
        return newExec('explore', { targetHouse: h.id, targetPos: goal });
      }
    }
    // Ya conoce todas las casas: cazar (agresivo) o recorrer la cuadra.
    let goal: Vec | null = null;
    if (ctx.directives.aggression >= aiData.hunt.aggressionThreshold) {
      let best: { pos: Vec; time: number } | null = null;
      for (const seen of s.ai.lastSeen.values()) {
        if (world.time - seen.time <= aiData.hunt.memorySeconds && (!best || seen.time > best.time))
          best = seen;
      }
      if (best) goal = tileOf(best.pos);
    }
    for (let i = 0; i < 8 && !goal; i++) {
      const t = {
        x: world.rng.int(2, world.grid.width - 3),
        y: world.rng.int(2, world.grid.height - 3),
      };
      if (world.grid.isWalkable(t.x, t.y) && dist(t, s.pos) > 8) goal = t;
    }
    if (!goal) return null;
    const path = pathTo(world, goal, ctx.visible);
    if (!path) return null;
    s.path = path;
    return newExec('explore', { targetPos: goal });
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    move(world, dt, false);
    if (exec.targetHouse !== null && s.building === exec.targetHouse) return 'done';
    return s.path.length === 0 ? 'done' : 'running';
  },
};

function nearestKnownLoot(world: World) {
  const s = world.survivor;
  const known = knownLoot(world);
  known.sort((a, b) => dist(s.pos, a.pos) - dist(s.pos, b.pos) || a.id - b.id);
  return known[0] ?? null;
}

/** Saquear: ir a un punto de loot conocido y revisarlo. */
const loot: ActionDef = {
  id: 'loot',
  score(ctx): Scored {
    const { world } = ctx;
    const s = world.survivor;
    const point = nearestKnownLoot(world);
    if (!point) return { raw: 0, c: { conocido: 0 } };
    const d = dist(s.pos, point.pos);
    const near = world.zombies.filter(
      (z) => z.state !== 'dead' && dist(z.pos, point.pos) <= C.loot.zombieRadius,
    ).length;
    const ammoCap = s.firearms.reduce((n, f) => n + (f.def.magazine ?? 0) * 2, 0);
    const need = ammoCap > 0 ? 1 - clamp01(s.totalAmmo / ammoCap) : 0.5;
    const c = {
      distancia: 1 - (C.loot.distanceFactor * Math.min(d, C.loot.maxDistance)) / C.loot.maxDistance,
      zombiesCerca: 1 / (1 + near),
      necesidad: 1 - C.loot.needAmmoBoost + C.loot.needAmmoBoost * need,
      seguridad: safety(ctx.nearestDist, C.loot.safeDistance),
    };
    return { raw: C.loot.base * c.distancia * c.zombiesCerca * c.necesidad * c.seguridad, c };
  },
  start(ctx) {
    const { world } = ctx;
    const point = nearestKnownLoot(world);
    if (!point) return null;
    const spot = approachTile(world, point.pos);
    if (!spot) return null;
    const path = pathTo(world, spot, ctx.visible);
    if (!path) return null;
    world.survivor.path = path;
    return newExec('loot', {
      targetLoot: point.id,
      targetPos: point.pos,
      targetHouse: point.houseId,
    });
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    const point = world.loot[exec.targetLoot ?? -1];
    if (!point || point.looted) return 'done';
    if (exec.phase === 'move') {
      move(world, dt, false);
      if (s.path.length > 0) return 'running';
      exec.phase = 'work';
      exec.timer =
        lootData.searchSeconds * s.traits.handsMultiplier +
        (point.upstairs ? mapData.upstairsClimbSeconds : 0);
    }
    s.running = false;
    faceTo(world, point.pos);
    // Arriba en la casa de dos pisos no lo ven desde afuera.
    if (point.upstairs) s.hidden = true;
    exec.timer -= dt;
    if (exec.timer > 0) return 'running';
    collectLoot(world, point);
    return 'done';
  },
};

function shootTarget(ctx: AiContext): Zombie | null {
  const gun = chooseFirearm(ctx.world, true);
  if (!gun) return null;
  const s = ctx.world.survivor;
  const inRange = ctx.visible
    .filter((z) => z.state !== 'dead' && dist(z.pos, s.pos) <= gun.def.range)
    .sort((a, b) => dist(a.pos, s.pos) - dist(b.pos, s.pos) || a.id - b.id);
  return inRange[0] ?? null;
}

/** Disparar: zombie visible a distancia media con munición en el cargador. */
const shoot: ActionDef = {
  id: 'shoot',
  score(ctx): Scored {
    const target = shootTarget(ctx);
    if (!target) return { raw: 0, c: { objetivo: 0 } };
    const d = dist(target.pos, ctx.world.survivor.pos);
    const c = {
      // Un zombie activo a punto de lunge: disparar es arriesgado (uno aturdido no).
      distancia: d < C.shoot.tooCloseDistance && target.active ? C.shoot.tooCloseFactor : 1,
      amenaza: 0.5 + 0.5 * clamp01(ctx.visible.length / C.shoot.threatCount),
    };
    return { raw: C.shoot.base * c.distancia * c.amenaza, c };
  },
  start(ctx) {
    const target = shootTarget(ctx);
    if (!target) return null;
    ctx.world.survivor.path = [];
    return newExec('shoot', { targetZombie: target.id, phase: 'work' });
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    s.running = false;
    const z = zombieById(world, exec.targetZombie);
    const gun = chooseFirearm(world, true);
    if (!z || z.state === 'dead' || !gun) return 'done';
    if (dist(z.pos, s.pos) > gun.def.range || !hasLineOfSight(world.grid, s.pos, z.pos))
      return 'done';
    faceTo(world, z.pos);
    exec.timer -= dt;
    if (exec.timer > 0) return 'running';
    exec.timer = gun.def.intervalSeconds;
    fireAt(world, gun, z);
    return isDead(z) ? 'done' : 'running';
  },
};

function meleeTarget(ctx: AiContext): Zombie | null {
  const s = ctx.world.survivor;
  const close = ctx.visible
    .filter(
      (z) =>
        z.state !== 'dead' && z.state !== 'grapple' && dist(z.pos, s.pos) <= C.melee.maxDistance,
    )
    .sort((a, b) => dist(a.pos, s.pos) - dist(b.pos, s.pos) || a.id - b.id);
  return close[0] ?? null;
}

/** Cuerpo a cuerpo: zombie solo a 1–2 tiles, sin otros cerca. */
const melee: ActionDef = {
  id: 'melee',
  score(ctx): Scored {
    const target = meleeTarget(ctx);
    if (!target) return { raw: 0, c: { objetivo: 0 } };
    const others = ctx.visible.filter(
      (z) => z !== target && z.state !== 'dead' && dist(z.pos, target.pos) <= C.melee.aloneRadius,
    ).length;
    const c = { solo: 1 / (1 + C.melee.othersPenalty * others) };
    return { raw: C.melee.base * c.solo, c };
  },
  start(ctx) {
    const target = meleeTarget(ctx);
    if (!target) return null;
    ctx.world.survivor.path = [];
    return newExec('melee', { targetZombie: target.id, phase: 'work' });
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    s.running = false;
    const z = zombieById(world, exec.targetZombie);
    if (!z || z.state === 'dead') return 'done';
    const d = dist(z.pos, s.pos);
    if (d > C.melee.maxDistance + 1) return 'done';
    const weapon = s.melee;
    exec.timer -= dt;
    if (d > weapon.range) {
      s.movedThisTick += stepToward(
        s,
        world.grid.survivorCanEnter,
        z.pos,
        s.derived.walkSpeed * dt,
      );
      return 'running';
    }
    faceTo(world, z.pos);
    if (exec.timer > 0) return 'running';
    exec.timer = weapon.intervalSeconds;
    meleeHit(world, weapon, z);
    return isDead(z) ? 'done' : 'running';
  },
};

function fleeThreats(ctx: AiContext): Zombie[] {
  const s = ctx.world.survivor;
  return ctx.world.zombies.filter(
    (z) =>
      z.state !== 'dead' &&
      z.state !== 'knockdown' &&
      (ctx.visible.includes(z) ||
        ((z.state === 'chase' || z.state === 'lunge') &&
          dist(z.pos, s.pos) < C.flee.triggerDistance)),
  );
}

/** Fracción de tiles transitables alrededor (0–1): bajo en rincones y callejones. */
function openness(world: World, t: Vec): number {
  const r = aiData.flee.opennessRadius;
  let open = 0;
  let total = 0;
  for (let y = t.y - r; y <= t.y + r; y++) {
    for (let x = t.x - r; x <= t.x + r; x++) {
      total++;
      if (world.grid.survivorCanEnter(x, y)) open++;
    }
  }
  return open / total;
}

function planFlee(world: World, threats: readonly Zombie[], exec: ExecState): void {
  const s = world.survivor;
  const F = aiData.flee;
  exec.repathTimer = F.repathSeconds;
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
  exec.escapeDir = away;
  let best: { tile: Vec; score: number } | null = null;
  for (let i = 0; i < F.candidates; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const d = world.rng.range(F.minDistance, F.maxDistance);
    const tile = tileOf({ x: s.pos.x + Math.cos(a) * d, y: s.pos.y + Math.sin(a) * d });
    if (!world.grid.isWalkable(tile.x, tile.y)) continue;
    const clearance = threats.reduce((m, z) => Math.min(m, dist(tile, z.pos)), Infinity);
    // Evitar callejones sin salida (apertura) y preferir refugios con puerta (se cierra detrás).
    const refuge = world.grid.isInterior(tile.x, tile.y) ? F.refugeBonus : 0;
    const score =
      clearance +
      F.directionWeight * Math.cos(a - away) * d +
      F.opennessWeight * openness(world, tile) +
      refuge;
    if (!best || score > best.score) best = { tile, score };
  }
  if (!best) return;
  const path = pathTo(world, best.tile, threats);
  if (path) s.path = path;
}

/** Huir: corre lejos del grupo más grande de zombies. */
const flee: ActionDef = {
  id: 'flee',
  score(ctx): Scored {
    const threats = fleeThreats(ctx);
    const s = ctx.world.survivor;
    const nearest = threats.reduce((m, z) => Math.min(m, dist(z.pos, s.pos)), Infinity);
    const trigger = C.flee.triggerDistance + postureFleeBonus(ctx.world);
    if (threats.length === 0 || nearest >= trigger) return { raw: 0, c: { amenaza: 0 } };
    const span = trigger - C.flee.panicDistance;
    const c = {
      cantidad: Math.min(1, C.flee.countBase + C.flee.countPerZombie * threats.length),
      cercania: clamp01(1 - (nearest - C.flee.panicDistance) / span),
      herida: s.woundTimer > 0 ? C.flee.woundedBoost : 1,
    };
    return { raw: Math.min(1, C.flee.base * c.cantidad * c.cercania * c.herida), c };
  },
  start(ctx) {
    const exec = newExec('flee');
    planFlee(ctx.world, fleeThreats(ctx), exec);
    return exec;
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    exec.repathTimer -= dt;
    if (s.path.length === 0 || exec.repathTimer <= 0) {
      const threats = world.zombies.filter(
        (z) =>
          (z.state === 'chase' || z.state === 'lunge') &&
          dist(z.pos, s.pos) < aiData.flee.maxDistance,
      );
      if (threats.length > 0) planFlee(world, threats, exec);
    }
    maybeThrowDistraction(world, exec.escapeDir);
    move(world, dt, true);
    return 'running';
  },
};

/** Tile cercano fuera de la línea de visión de todos los zombies visibles. */
function findCover(world: World, visible: readonly Zombie[]): Vec | null {
  const s = world.survivor;
  const from = tileOf(s.pos);
  const r = C.hide.coverSearchRadius;
  let best: { t: Vec; score: number } | null = null;
  for (let y = from.y - r; y <= from.y + r; y++) {
    for (let x = from.x - r; x <= from.x + r; x++) {
      if (!world.grid.isWalkable(x, y)) continue;
      const t = { x, y };
      const d = dist(t, from);
      if (d > r) continue;
      if (visible.some((z) => hasLineOfSight(world.grid, z.pos, t))) continue;
      const clearance = visible.reduce((m, z) => Math.min(m, dist(t, z.pos)), Infinity);
      const score = clearance - d * 0.5 + (world.grid.isInterior(x, y) ? 2 : 0);
      if (!best || score > best.score) best = { t, score };
    }
  }
  return best?.t ?? null;
}

/** Esconderse: zombies que aún no lo han visto y cobertura cerca. */
const hide: ActionDef = {
  id: 'hide',
  score(ctx): Scored {
    const s = ctx.world.survivor;
    const exec = s.ai.exec;
    // Ya escondido: mantenerlo mientras haya zombies conocidos cerca.
    if (exec?.id === 'hide' && exec.phase === 'hold') {
      const keep =
        ctx.aware.length === 0 && ctx.knownWithin(C.hide.releaseDistance) > 0 && exec.timer > 0;
      return { raw: keep ? C.hide.base : 0, c: { escondido: keep ? 1 : 0 } };
    }
    if (ctx.visible.length === 0) return { raw: 0, c: { visibles: 0 } };
    const c = {
      noLoVen: ctx.aware.length === 0 ? 1 : 0,
      distancia:
        ctx.nearestDist >= C.hide.minDistance && ctx.nearestDist <= C.hide.maxDistance ? 1 : 0,
    };
    if (c.noLoVen * c.distancia === 0) return { raw: 0, c };
    const cover = findCover(ctx.world, ctx.visible);
    const c2 = { ...c, cobertura: cover ? 1 : 0 };
    return { raw: C.hide.base * c2.cobertura, c: c2 };
  },
  start(ctx) {
    const cover = findCover(ctx.world, ctx.visible);
    if (!cover) return null;
    const path = pathTo(ctx.world, cover, ctx.visible);
    if (!path) return null;
    ctx.world.survivor.path = path;
    return newExec('hide', { targetPos: cover });
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    if (exec.phase === 'move') {
      move(world, dt, false);
      if (s.path.length > 0) return 'running';
      exec.phase = 'hold';
      exec.timer = C.hide.holdSeconds;
    }
    s.running = false;
    exec.timer -= dt;
    return exec.timer > 0 ? 'running' : 'done';
  },
};

/** Tile interior junto a la puerta (para trabajar desde adentro). */
function insideOfDoor(world: World, door: Vec, houseId: number): Vec | null {
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const t = { x: door.x + dx, y: door.y + dy };
    if (world.grid.isInterior(t.x, t.y) && world.grid.buildingAt(t.x, t.y) === houseId) return t;
  }
  return null;
}

/** Barricar: en una casa con puerta abierta y cinta o muebles. */
const barricade: ActionDef = {
  id: 'barricade',
  score(ctx): Scored {
    const { world } = ctx;
    const s = world.survivor;
    if (s.building < 0) return { raw: 0, c: { enCasa: 0 } };
    const doors = openDoors(world, s.building);
    const material = barricadeMaterial(world, s.building);
    if (doors.length === 0 || !material)
      return { raw: 0, c: { puerta: doors.length ? 1 : 0, material: material ? 1 : 0 } };
    const known = Math.max(ctx.visible.length, ctx.knownWithin(C.barricade.pressureRadius));
    const c = {
      presion: 0.4 + 0.6 * clamp01(known / C.barricade.pressureCount),
      sinPeligroInmediato: ctx.nearestDist < 2 ? 0.3 : 1,
    };
    return { raw: C.barricade.base * c.presion * c.sinPeligroInmediato, c };
  },
  start(ctx) {
    const { world } = ctx;
    const s = world.survivor;
    const doors = openDoors(world, s.building).sort((a, b) => dist(s.pos, a) - dist(s.pos, b));
    for (const door of doors) {
      const spot = insideOfDoor(world, door, s.building);
      if (!spot) continue;
      const path = pathTo(world, spot, ctx.visible);
      if (!path) continue;
      s.path = path;
      return newExec('barricade', { targetPos: door, targetHouse: s.building });
    }
    return null;
  },
  tick(world, exec, dt) {
    const s = world.survivor;
    if (exec.phase === 'move') {
      move(world, dt, false);
      if (s.path.length > 0) return 'running';
      exec.phase = 'work';
      exec.timer = C.barricade.workSeconds * s.traits.handsMultiplier;
    }
    s.running = false;
    if (exec.targetPos) faceTo(world, exec.targetPos);
    exec.timer -= dt;
    if (exec.timer > 0) return 'running';
    const ok =
      exec.targetPos &&
      exec.targetHouse !== null &&
      buildBarricade(world, exec.targetPos, exec.targetHouse);
    return ok ? 'done' : 'failed';
  },
};

/** Recargar: cargador vacío (o bajo) y sin zombies a menos de 4 tiles. */
const reloadAction: ActionDef = {
  id: 'reload',
  score(ctx): Scored {
    const gun = chooseFirearm(ctx.world, false);
    if (!gun || gun.reserve <= 0 || gun.mag >= (gun.def.magazine ?? 0))
      return { raw: 0, c: { necesidad: 0 } };
    const mag = gun.def.magazine ?? 1;
    const c = {
      necesidad: gun.mag === 0 ? 1 : C.reload.partialFactor * (1 - gun.mag / mag),
      seguridad: ctx.nearestDist > C.reload.safeDistance ? 1 : 0,
    };
    return { raw: C.reload.base * c.necesidad * c.seguridad, c };
  },
  start(ctx) {
    const gun = chooseFirearm(ctx.world, false);
    if (!gun) return null;
    const s = ctx.world.survivor;
    s.path = [];
    return newExec('reload', {
      phase: 'work',
      timer: (gun.def.reloadSeconds ?? 1) * s.traits.handsMultiplier,
    });
  },
  tick(world, exec, dt) {
    world.survivor.running = false;
    exec.timer -= dt;
    if (exec.timer > 0) return 'running';
    const gun = chooseFirearm(world, false);
    if (gun) reload(world, gun);
    return 'done';
  },
};

/** Descansar: aguante bajo en zona segura. */
const rest: ActionDef = {
  id: 'rest',
  score(ctx): Scored {
    const s = ctx.world.survivor;
    const th = C.rest.threshold;
    if (s.stamina >= th && !(s.ai.current === 'rest' && s.stamina < 0.95))
      return { raw: 0, c: { cansancio: 0 } };
    const c = {
      cansancio: clamp01((1 - s.stamina) / (1 - Math.min(th, 0.99))),
      seguridad: ctx.visible.length === 0 ? 1 : 0,
    };
    return { raw: C.rest.base * Math.min(1, c.cansancio) * c.seguridad, c };
  },
  start(ctx) {
    ctx.world.survivor.path = [];
    return newExec('rest', { phase: 'hold' });
  },
  tick(world) {
    const s = world.survivor;
    s.running = false;
    s.resting = true;
    return s.stamina >= 0.95 ? 'done' : 'running';
  },
};

/** Ir a señal: el milagro Señal del jugador (llega en M4). */
const goToSignal: ActionDef = {
  id: 'goToSignal',
  score(ctx): Scored {
    const sig = ctx.world.signal;
    return sig ? { raw: C.goToSignal.base, c: { senal: 1 } } : { raw: 0, c: { senal: 0 } };
  },
  start(ctx) {
    const sig = ctx.world.signal;
    if (!sig) return null;
    const path = pathTo(ctx.world, tileOf(sig), ctx.visible);
    if (!path) return null;
    ctx.world.survivor.path = path;
    return newExec('goToSignal', { targetPos: sig });
  },
  tick(world, _exec, dt) {
    move(world, dt, false);
    if (world.survivor.path.length > 0) return 'running';
    world.signal = null;
    return 'done';
  },
};

export const ACTIONS: readonly ActionDef[] = [
  explore,
  loot,
  shoot,
  melee,
  flee,
  hide,
  barricade,
  reloadAction,
  rest,
  goToSignal,
];
