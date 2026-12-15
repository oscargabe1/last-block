import survivorData from '../../data/survivor.json';
import { followPath } from '../movement';
import { woundSpeedMultiplier } from '../rules/grapple';
import type { World } from '../World';

const N = survivorData.noise;
const ST = survivorData.stamina;

/** Ejecuta la acción elegida: movimiento, aguante, herida, ruido y entrada a casas. */
export function updateSurvivor(world: World, dt: number): void {
  const s = world.survivor;
  if (!s.alive) return;
  if (s.woundTimer > 0) s.woundTimer = Math.max(0, s.woundTimer - dt);
  if (s.ai.lingerTimer > 0) s.ai.lingerTimer = Math.max(0, s.ai.lingerTimer - dt);

  if (s.mode === 'grappled') {
    s.stamina = Math.min(1, s.stamina + dt / s.derived.recoverSeconds);
    return;
  }

  // Correr solo al huir y con aguante.
  const wantsRun = s.mode === 'flee' && s.path.length > 0;
  if (wantsRun && (s.running ? s.stamina > 0 : s.stamina >= ST.minStaminaToStartRun)) {
    s.running = true;
  } else {
    s.running = false;
  }

  const base = s.running ? s.derived.runSpeed : s.derived.walkSpeed;
  const moved = followPath(s, base * woundSpeedMultiplier(s.woundTimer), dt);

  if (s.running) s.stamina = Math.max(0, s.stamina - dt / s.derived.sprintSeconds);
  else s.stamina = Math.min(1, s.stamina + dt / s.derived.recoverSeconds);
  if (s.stamina === 0) s.running = false;

  // Ruido al moverse (cada 0.5 s mientras camina/corre).
  s.noiseTimer -= dt;
  if (moved > 0 && s.noiseTimer <= 0) {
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
