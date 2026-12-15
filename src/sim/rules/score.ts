import scoringData from '../../data/scoring.json';
import type { ScoreCategory } from '../events';
import type { World } from '../World';

const P = scoringData.points;
const ST = scoringData.streak;

export interface ScoreState {
  /** Puntos acumulados (ya con racha), antes de modificadores. */
  raw: number;
  /** Multiplicador de racha actual (1.0–2.0). */
  streak: number;
  sinceLastPoints: number;
  breakdown: Partial<Record<ScoreCategory, { count: number; points: number }>>;
}

export function createScoreState(): ScoreState {
  return { raw: 0, streak: 1, sinceLastPoints: 0, breakdown: {} };
}

/** Multiplicador por modificadores difíciles (densidad alta ×1.5, munición escasa ×1.3). */
export function modifiersMultiplier(world: World): number {
  let m = 1;
  if (world.density === 'high') m *= scoringData.modifiers.highDensity;
  if (world.scarceAmmo) m *= scoringData.modifiers.scarceAmmo;
  return m;
}

export function finalScore(world: World): number {
  return Math.round(world.score.raw * modifiersMultiplier(world));
}

/**
 * Suma puntos con el multiplicador de racha actual y sube la racha 0.1 (máx ×2.0).
 * La supervivencia no usa racha.
 */
export function award(world: World, category: ScoreCategory, base: number): void {
  if (base <= 0) return;
  const sc = world.score;
  const useStreak = category !== 'survived';
  const multiplier = useStreak ? sc.streak : 1;
  const points = Math.round(base * multiplier);
  sc.raw += points;
  const b = (sc.breakdown[category] ??= { count: 0, points: 0 });
  b.count++;
  b.points += points;
  if (useStreak) {
    sc.streak = Math.min(ST.max, Math.round((sc.streak + ST.increment) * 100) / 100);
    sc.sinceLastPoints = 0;
  }
  world.events.emit('scoreAwarded', { category, points, multiplier });
}

/** 20 s sin sumar puntos regresa la racha a ×1.0. */
export function updateStreak(world: World, dt: number): void {
  const sc = world.score;
  sc.sinceLastPoints += dt;
  if (sc.sinceLastPoints >= ST.resetSeconds) sc.streak = 1;
}

/** Conecta los eventos de la simulación con el puntaje. */
export function attachScoring(world: World): void {
  const ev = world.events;
  ev.on('houseEntered', (e) => {
    if (e.first) award(world, 'houseFirstEntry', P.houseFirstEntry);
  });
  ev.on('grappleEnded', () => award(world, 'grappleEscaped', P.grappleEscaped));
  ev.on('zombieKilled', (e) => {
    if (e.cause === 'firearm') award(world, 'firearmKill', P.firearmKill);
    else award(world, 'meleeKill', P.meleeKill);
    if (e.headshot) award(world, 'headshotBonus', P.headshotBonus);
  });
  ev.on('lootCollected', () => award(world, 'lootPoint', P.lootPoint));
  ev.on('matchEnded', (e) => {
    if (e.result === 'survived') award(world, 'survived', P.survived);
  });
}
