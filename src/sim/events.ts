import type { Vec } from './math';

export type NoiseKind =
  | 'walk'
  | 'run'
  | 'grapple'
  | 'moan'
  | 'shot'
  | 'melee'
  | 'loot'
  | 'trail'
  | 'barricade'
  | 'distraction';

export interface Noise {
  pos: Vec;
  radius: number;
  kind: NoiseKind;
  /** Id del zombie que lo emitió (gemido) o null si viene del personaje o del mundo. */
  sourceId: number | null;
}

export type ActionId =
  | 'explore'
  | 'loot'
  | 'shoot'
  | 'melee'
  | 'flee'
  | 'hide'
  | 'barricade'
  | 'reload'
  | 'rest'
  | 'goToSignal';

export type MatchResult = 'survived' | 'died';
export type ScoreCategory =
  | 'survived'
  | 'houseFirstEntry'
  | 'grappleEscaped'
  | 'meleeKill'
  | 'firearmKill'
  | 'lootPoint'
  | 'headshotBonus';
export type KillCause = 'firearm' | 'melee' | 'finisher';

/** Eventos que emite la simulación; el render (log, sonido, puntaje) se suscribe. */
export interface SimEventMap {
  noise: Noise;
  zombieSpawned: { id: number; pos: Vec; wave: number | null };
  waveSpawned: { wave: number; count: number; targetHouse: number | null };
  zombieSawSurvivor: { id: number };
  zombieLostSurvivor: { id: number };
  actionChanged: {
    action: ActionId;
    prev: ActionId | null;
    visible: number;
    targetHouse: number | null;
    panic: boolean;
  };
  houseEntered: { houseId: number; first: boolean };
  grappleStarted: { zombieId: number; duration: number; medkit: boolean };
  grappleEnded: { zombieId: number; finished: boolean; woundSeconds: number };
  shotFired: { weapon: string; targetId: number; hit: boolean; headshot: boolean };
  meleeHit: { weapon: string; targetId: number };
  zombieKilled: { id: number; cause: KillCause; headshot: boolean; weapon: string };
  reloaded: { weapon: string; rounds: number };
  lootCollected: { pointId: number; houseId: number; items: string[]; fumbled: boolean };
  itemUsed: { item: string };
  itemThrown: { item: string; pos: Vec };
  radioCalled: { pos: Vec; contents: string };
  barricadeBuilt: { houseId: number; pos: Vec; material: 'tape' | 'furniture' };
  barricadeBroken: { houseId: number; pos: Vec };
  doorOpened: { pos: Vec; by: 'survivor' | 'zombie' };
  windowBroken: { houseId: number; pos: Vec };
  trailStarted: { houseId: number };
  panicStarted: Record<string, never>;
  postureChanged: { posture: string | null };
  miracleCast: { miracle: string; pos: Vec | null };
  scoreAwarded: { category: ScoreCategory; points: number; multiplier: number };
  survivorDied: { zombieId: number; time: number };
  matchEnded: { result: MatchResult; time: number };
}

type Handler<T> = (payload: T) => void;

export class EventBus<M extends object = SimEventMap> {
  private readonly handlers = new Map<keyof M, Set<Handler<never>>>();

  on<K extends keyof M>(type: K, handler: Handler<M[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(type, handler);
  }

  off<K extends keyof M>(type: K, handler: Handler<M[K]>): void {
    this.handlers.get(type)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    this.handlers.get(type)?.forEach((h) => (h as Handler<M[K]>)(payload));
  }

  clear(): void {
    this.handlers.clear();
  }
}
