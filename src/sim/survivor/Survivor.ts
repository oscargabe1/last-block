import type { Vec } from '../math';
import { type CharacterDef, type DerivedStats, deriveStats } from './stats';

export type SurvivorMode = 'explore' | 'flee' | 'grappled' | 'dead';

export interface GrappleState {
  zombieId: number;
  duration: number;
  remaining: number;
  noiseTimer: number;
}

/** Memoria de la IA temporal de M1 (explorar / huir). */
export interface SimpleAiMemory {
  targetHouse: number | null;
  lingerTimer: number;
  visited: Set<number>;
  calmTimer: number;
  repathTimer: number;
}

export class Survivor {
  readonly character: CharacterDef;
  readonly derived: DerivedStats;
  pos: Vec;
  prev: Vec;
  facing = 0;
  path: Vec[] = [];
  mode: SurvivorMode = 'explore';
  running = false;
  /** Aguante del sprint, 0–1. */
  stamina = 1;
  woundTimer = 0;
  grapple: GrappleState | null = null;
  /** Ventana de gracia tras liberarse: ese zombie no puede volver a agarrarlo. */
  grace: { zombieId: number; remaining: number } | null = null;
  visibleZombieIds: number[] = [];
  decisionTimer = 0;
  noiseTimer = 0;
  /** Edificio en el que está (piso interior), o -1. */
  building = -1;
  enteredHouses = new Set<number>();
  ai: SimpleAiMemory = {
    targetHouse: null,
    lingerTimer: 0,
    visited: new Set(),
    calmTimer: 0,
    repathTimer: 0,
  };

  constructor(character: CharacterDef, pos: Vec) {
    this.character = character;
    this.derived = deriveStats(character.stats);
    this.pos = { ...pos };
    this.prev = { ...pos };
  }

  get alive(): boolean {
    return this.mode !== 'dead';
  }
}
