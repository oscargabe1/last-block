import scoringData from '../../data/scoring.json';
import type { MatchConfig } from '../config';
import type { MatchResult, ScoreCategory } from '../events';
import type { World } from '../World';
import { finalScore, modifiersMultiplier } from './score';

export interface MatchSummary {
  config: MatchConfig;
  characterName: string;
  result: MatchResult;
  /** Segundo de la partida en que terminó. */
  time: number;
  kills: number;
  meleeKills: number;
  firearmKills: number;
  housesLooted: number;
  lootPoints: number;
  shots: number;
  hits: number;
  headshots: number;
  miraclesUsed: number;
  breakdown: { category: ScoreCategory; count: number; points: number }[];
  rawScore: number;
  modifiers: { label: string; multiplier: number }[];
  modifiersMultiplier: number;
  finalScore: number;
}

const ORDER: ScoreCategory[] = [
  'survived',
  'houseFirstEntry',
  'lootPoint',
  'firearmKill',
  'meleeKill',
  'headshotBonus',
  'grappleEscaped',
];

/** Datos de la pantalla de resultados. */
export function matchSummary(world: World): MatchSummary {
  const s = world.survivor;
  const st = s.stats;
  const modifiers: { label: string; multiplier: number }[] = [];
  if (world.density === 'high')
    modifiers.push({ label: 'Densidad alta', multiplier: scoringData.modifiers.highDensity });
  if (world.scarceAmmo)
    modifiers.push({ label: 'Munición escasa', multiplier: scoringData.modifiers.scarceAmmo });
  return {
    config: world.config,
    characterName: s.character.fullName,
    result: world.outcome?.result ?? 'died',
    time: world.outcome?.time ?? world.time,
    kills: st.meleeKills + st.firearmKills,
    meleeKills: st.meleeKills,
    firearmKills: st.firearmKills,
    housesLooted: st.housesLooted.size,
    lootPoints: st.lootPoints,
    shots: st.shots,
    hits: st.hits,
    headshots: st.headshots,
    miraclesUsed: world.interventions.miraclesUsed,
    breakdown: ORDER.flatMap((category) => {
      const b = world.score.breakdown[category];
      return b ? [{ category, ...b }] : [];
    }),
    rawScore: world.score.raw,
    modifiers,
    modifiersMultiplier: modifiersMultiplier(world),
    finalScore: finalScore(world),
  };
}
