import itemsData from '../../data/items.json';
import {
  combineTraitEffects,
  getCharacter,
  getWeapon,
  UNARMED,
  type CharacterDef,
  type Directives,
  type ItemId,
  type MatchConfig,
  type TraitEffects,
  type WeaponDef,
} from '../config';
import type { Vec } from '../math';
import type { AiState } from './ai/types';
import { createAiState } from './ai/types';
import { type DerivedStats, deriveStats } from './stats';

export type SurvivorMode = 'active' | 'grappled' | 'dead';

export interface GrappleState {
  zombieId: number;
  duration: number;
  remaining: number;
  noiseTimer: number;
}

export interface FirearmState {
  def: WeaponDef;
  mag: number;
  reserve: number;
}

export type Inventory = Record<Exclude<ItemId, 'extraAmmo'>, number>;

export interface SurvivorStats {
  shots: number;
  hits: number;
  headshots: number;
  meleeKills: number;
  firearmKills: number;
  lootPoints: number;
  housesLooted: Set<number>;
  itemsUsed: number;
}

export class Survivor {
  readonly character: CharacterDef;
  readonly traitIds: readonly string[];
  readonly traits: Required<TraitEffects>;
  readonly derived: DerivedStats;
  readonly directives: Directives;
  readonly firearms: FirearmState[];
  readonly melee: WeaponDef;
  readonly inventory: Inventory = { medkit: 0, firecracker: 0, flare: 0, tape: 0 };
  pos: Vec;
  prev: Vec;
  facing = 0;
  path: Vec[] = [];
  mode: SurvivorMode = 'active';
  running = false;
  /** Arriba en la casa de dos pisos: los zombies no lo ven. */
  hidden = false;
  /** Descansando (recupera aguante más rápido). */
  resting = false;
  /** Distancia recorrida en el tick actual (para el ruido de pasos). */
  movedThisTick = 0;
  /** Aguante del sprint, 0–1. */
  stamina = 1;
  woundTimer = 0;
  grapple: GrappleState | null = null;
  /** Ventana de gracia tras liberarse: ese zombie no puede volver a agarrarlo. */
  grace: { zombieId: number; remaining: number } | null = null;
  decisionTimer = 0;
  noiseTimer = 0;
  /** Edificio en el que está (piso interior), o -1. */
  building = -1;
  enteredHouses = new Set<number>();
  radioUsed = false;
  readonly stats: SurvivorStats = {
    shots: 0,
    hits: 0,
    headshots: 0,
    meleeKills: 0,
    firearmKills: 0,
    lootPoints: 0,
    housesLooted: new Set(),
    itemsUsed: 0,
  };
  readonly ai: AiState = createAiState();

  constructor(
    config: Pick<MatchConfig, 'characterId' | 'traits' | 'secondary' | 'item' | 'directives'>,
    pos: Vec,
  ) {
    this.character = getCharacter(config.characterId);
    this.traitIds = [...config.traits];
    this.traits = combineTraitEffects(config.traits);
    this.derived = deriveStats(this.character.stats, this.traits);
    this.directives = { ...config.directives };
    this.pos = { ...pos };
    this.prev = { ...pos };

    const ids = [...this.character.kit];
    if (config.secondary && !ids.includes(config.secondary)) ids.push(config.secondary);
    const weapons = ids.map(getWeapon);
    this.firearms = weapons
      .filter((w) => w.kind === 'firearm')
      .map((def) => ({ def, mag: def.magazine ?? 0, reserve: def.reserve ?? 0 }));
    const melees = weapons.filter((w) => w.kind === 'melee');
    this.melee =
      melees.sort((a, b) => b.damage - a.damage || a.intervalSeconds - b.intervalSeconds)[0] ??
      UNARMED;

    if (config.item === 'extraAmmo') {
      const primary = this.firearms[0];
      if (primary) primary.reserve += (primary.def.magazine ?? 0) * itemsData.extraAmmoMagazines;
    } else if (config.item) {
      this.inventory[config.item] += 1;
    }
  }

  get alive(): boolean {
    return this.mode !== 'dead';
  }

  get hasMeleeWeapon(): boolean {
    return this.melee !== UNARMED;
  }

  /** Total de balas (cargadores + reserva) de todas las armas de fuego. */
  get totalAmmo(): number {
    return this.firearms.reduce((n, f) => n + f.mag + f.reserve, 0);
  }
}
