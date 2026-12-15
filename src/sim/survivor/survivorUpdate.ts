import aiData from '../../data/ai.json';
import survivorData from '../../data/survivor.json';
import type { World } from '../World';

const N = survivorData.noise;

/** Antes de ejecutar la acción: temporizadores y banderas del tick. */
export function preUpdateSurvivor(world: World, dt: number): void {
  const s = world.survivor;
  s.movedThisTick = 0;
  s.resting = false;
  s.hidden = false;
  if (s.woundTimer > 0) s.woundTimer = Math.max(0, s.woundTimer - dt);
  const ai = s.ai;
  if (ai.throwCooldown > 0) ai.throwCooldown = Math.max(0, ai.throwCooldown - dt);
  if (ai.impulseTimer > 0) ai.impulseTimer = Math.max(0, ai.impulseTimer - dt);
  if (ai.impulseCheckTimer > 0) ai.impulseCheckTimer = Math.max(0, ai.impulseCheckTimer - dt);
}

/** Después de la acción: aguante, ruido de pasos y entrada a casas. */
export function postUpdateSurvivor(world: World, dt: number): void {
  const s = world.survivor;
  if (!s.alive) return;
  if (s.mode === 'grappled') s.running = false;

  if (s.running) {
    s.stamina = Math.max(0, s.stamina - dt / s.derived.sprintSeconds);
    if (s.stamina === 0) s.running = false;
  } else {
    const regen = s.resting ? aiData.considerations.rest.regenMultiplier : 1;
    s.stamina = Math.min(1, s.stamina + (regen * dt) / s.derived.recoverSeconds);
  }

  // Ruido al moverse (cada 0.5 s mientras camina/corre).
  s.noiseTimer -= dt;
  if (s.movedThisTick > 0 && s.noiseTimer <= 0) {
    s.noiseTimer = N.emitIntervalSeconds;
    world.emitNoise({
      pos: { ...s.pos },
      radius: s.running ? N.runRadius : s.derived.walkNoiseRadius,
      kind: s.running ? 'run' : 'walk',
      sourceId: null,
    });
  }

  // Entrada a casas.
  const tx = Math.round(s.pos.x);
  const ty = Math.round(s.pos.y);
  const b = world.grid.isInterior(tx, ty) ? world.grid.buildingAt(tx, ty) : -1;
  if (b !== s.building) {
    s.building = b;
    if (b >= 0) {
      const first = !s.enteredHouses.has(b);
      s.enteredHouses.add(b);
      world.events.emit('houseEntered', { houseId: b, first });
    }
  }
}
