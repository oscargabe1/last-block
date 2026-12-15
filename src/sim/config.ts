import charactersData from '../data/characters.json';
import directivesData from '../data/directives.json';
import itemsData from '../data/items.json';
import spawnData from '../data/spawn.json';
import traitsData from '../data/traits.json';
import weaponsData from '../data/weapons.json';

export type Density = keyof typeof spawnData.densities;

export interface Stats {
  aim: number;
  strength: number;
  speed: number;
  stealth: number;
  perception: number;
  stamina: number;
}

export type AbilityId = 'steelArms' | 'policeRadio' | 'headshot' | 'parkour';

export interface CharacterDef {
  id: string;
  name: string;
  fullName: string;
  role: string;
  color: string;
  stats: Stats;
  kit: string[];
  ability: AbilityId;
  abilityName: string;
  abilityText: string;
}

export interface WeaponDef {
  id: string;
  name: string;
  kind: 'firearm' | 'melee';
  damage: number;
  intervalSeconds: number;
  range: number;
  noise: number;
  magazine?: number;
  reserve?: number;
  reloadSeconds?: number;
}

export interface TraitEffects {
  sprintMultiplier?: number;
  visionBonus?: number;
  handsMultiplier?: number;
  silentWalk?: boolean;
  noPanic?: boolean;
  extraLootPerHouse?: number;
  fumbleChance?: number;
  nervousAimMultiplier?: number;
  impulsive?: boolean;
}

export interface TraitDef {
  id: string;
  name: string;
  kind: 'positive' | 'negative';
  text: string;
  effects: TraitEffects;
}

export type ItemId = 'medkit' | 'firecracker' | 'flare' | 'tape' | 'extraAmmo';

export interface Directives {
  aggression: number;
  weaponsUse: number;
  exploration: number;
  risk: number;
}

/** Todo lo que el jugador prepara antes de la partida. Misma config + semilla = misma partida. */
export interface MatchConfig {
  seed: number;
  characterId: string;
  /** 2 positivos + 1 negativo. */
  traits: string[];
  /** Arma secundaria del loadout (id de secondaryOptions) o null. */
  secondary: string | null;
  /** Objeto utilitario o null. */
  item: ItemId | null;
  directives: Directives;
  density: Density;
  scarceAmmo: boolean;
}

export const CHARACTERS = charactersData.characters as CharacterDef[];
export const TRAITS = traitsData.traits as TraitDef[];
export const WEAPONS = weaponsData.weapons as WeaponDef[];
export const UNARMED = weaponsData.unarmed as WeaponDef;
export const SECONDARY_OPTIONS = weaponsData.secondaryOptions;
export const ITEMS = itemsData.items as { id: ItemId; name: string; text: string }[];
export const PRESETS = directivesData.presets;

export function getCharacter(id: string): CharacterDef {
  const c = CHARACTERS.find((x) => x.id === id);
  if (!c) throw new Error(`Personaje desconocido: ${id}`);
  return c;
}

export function getWeapon(id: string): WeaponDef {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) throw new Error(`Arma desconocida: ${id}`);
  return w;
}

export function getTrait(id: string): TraitDef {
  const t = TRAITS.find((x) => x.id === id);
  if (!t) throw new Error(`Rasgo desconocido: ${id}`);
  return t;
}

export function presetDirectives(presetId: string): Directives {
  const p = PRESETS.find((x) => x.id === presetId);
  if (!p) throw new Error(`Preset desconocido: ${presetId}`);
  return { ...p.values };
}

/** Combina los efectos de los rasgos elegidos (multiplicadores se multiplican, bonos se suman). */
export function combineTraitEffects(traitIds: readonly string[]): Required<TraitEffects> {
  const out: Required<TraitEffects> = {
    sprintMultiplier: 1,
    visionBonus: 0,
    handsMultiplier: 1,
    silentWalk: false,
    noPanic: false,
    extraLootPerHouse: 0,
    fumbleChance: 0,
    nervousAimMultiplier: 1,
    impulsive: false,
  };
  for (const id of traitIds) {
    const e = getTrait(id).effects;
    out.sprintMultiplier *= e.sprintMultiplier ?? 1;
    out.visionBonus += e.visionBonus ?? 0;
    out.handsMultiplier *= e.handsMultiplier ?? 1;
    out.silentWalk ||= e.silentWalk ?? false;
    out.noPanic ||= e.noPanic ?? false;
    out.extraLootPerHouse += e.extraLootPerHouse ?? 0;
    out.fumbleChance = Math.max(out.fumbleChance, e.fumbleChance ?? 0);
    out.nervousAimMultiplier *= e.nervousAimMultiplier ?? 1;
    out.impulsive ||= e.impulsive ?? false;
  }
  return out;
}

/** Devuelve la lista de problemas de la configuración (vacía si es válida). */
export function validateMatchConfig(c: MatchConfig): string[] {
  const errors: string[] = [];
  if (!CHARACTERS.some((x) => x.id === c.characterId)) errors.push('Personaje inválido');
  const traits = c.traits.map((id) => TRAITS.find((t) => t.id === id));
  if (traits.some((t) => !t)) errors.push('Rasgo inválido');
  if (new Set(c.traits).size !== c.traits.length) errors.push('Rasgos repetidos');
  const pos = traits.filter((t) => t?.kind === 'positive').length;
  const neg = traits.filter((t) => t?.kind === 'negative').length;
  if (pos !== 2 || neg !== 1) errors.push('Elige 2 rasgos positivos y 1 negativo');
  if (c.secondary !== null && !SECONDARY_OPTIONS.includes(c.secondary))
    errors.push('Arma secundaria inválida');
  if (c.item !== null && !ITEMS.some((i) => i.id === c.item)) errors.push('Objeto inválido');
  for (const v of Object.values(c.directives)) {
    if (!(v >= 0 && v <= 100)) errors.push('Directiva fuera de rango');
  }
  if (!(c.density in spawnData.densities)) errors.push('Densidad inválida');
  return errors;
}

export function defaultMatchConfig(seed: number): MatchConfig {
  return {
    seed,
    characterId: 'brooks',
    traits: ['hawk_eye', 'quick_hands', 'clumsy'],
    secondary: 'knife',
    item: 'medkit',
    directives: { ...directivesData.default },
    density: spawnData.defaultDensity as Density,
    scarceAmmo: false,
  };
}
