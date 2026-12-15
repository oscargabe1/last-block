import survivorData from '../../data/survivor.json';
import type { Stats, TraitEffects } from '../config';

export interface DerivedStats {
  walkSpeed: number;
  runSpeed: number;
  sprintSeconds: number;
  recoverSeconds: number;
  visionRadius: number;
  walkNoiseRadius: number;
}

const D = survivorData;

/** Traduce los stats 1–10 (y los rasgos) a valores físicos: tiles/s, segundos, radios. */
export function deriveStats(s: Stats, traits: Required<TraitEffects>): DerivedStats {
  const walkSpeed = D.movement.walkBase + D.movement.walkPerSpeedPoint * s.speed;
  const sprint = D.stamina.sprintBaseSeconds + D.stamina.sprintPerStaminaPoint * s.stamina;
  return {
    walkSpeed,
    runSpeed: walkSpeed * D.movement.runMultiplier,
    sprintSeconds: sprint * traits.sprintMultiplier,
    recoverSeconds: Math.max(
      1,
      D.stamina.recoverBaseSeconds + D.stamina.recoverPerStaminaPoint * s.stamina,
    ),
    visionRadius: Math.max(
      1,
      D.perception.visionBase +
        D.perception.visionPerPerceptionPoint * s.perception +
        traits.visionBonus,
    ),
    walkNoiseRadius: traits.silentWalk ? 0 : (D.noise.walkMaxRadius * (10 - s.stealth)) / 9,
  };
}
