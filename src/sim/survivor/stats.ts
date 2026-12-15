import survivorData from '../../data/survivor.json';

export interface Stats {
  aim: number;
  strength: number;
  speed: number;
  stealth: number;
  perception: number;
  stamina: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  stats: Stats;
  hasMeleeWeapon: boolean;
}

export interface DerivedStats {
  walkSpeed: number;
  runSpeed: number;
  sprintSeconds: number;
  recoverSeconds: number;
  visionRadius: number;
  walkNoiseRadius: number;
}

const D = survivorData;

/** Traduce los stats 1–10 a valores físicos (tiles/s, segundos, radios). */
export function deriveStats(s: Stats): DerivedStats {
  const walkSpeed = D.movement.walkBase + D.movement.walkPerSpeedPoint * s.speed;
  return {
    walkSpeed,
    runSpeed: walkSpeed * D.movement.runMultiplier,
    sprintSeconds: D.stamina.sprintBaseSeconds + D.stamina.sprintPerStaminaPoint * s.stamina,
    recoverSeconds: Math.max(
      1,
      D.stamina.recoverBaseSeconds + D.stamina.recoverPerStaminaPoint * s.stamina,
    ),
    visionRadius: D.perception.visionBase + D.perception.visionPerPerceptionPoint * s.perception,
    walkNoiseRadius: (D.noise.walkMaxRadius * (10 - s.stealth)) / 9,
  };
}

export const DEFAULT_CHARACTER: CharacterDef = D.character;
