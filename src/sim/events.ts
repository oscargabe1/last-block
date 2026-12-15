import type { Vec } from './math';

export type NoiseKind = 'walk' | 'run' | 'grapple' | 'moan';

export interface Noise {
  pos: Vec;
  radius: number;
  kind: NoiseKind;
  /** Id del zombie que lo emitió (gemido) o null si viene del personaje. */
  sourceId: number | null;
}

export type SurvivorAction = 'explore' | 'flee';
export type MatchResult = 'survived' | 'died';

/** Eventos que emite la simulación; el render (log, sonido, puntaje) se suscribe. */
export interface SimEventMap {
  noise: Noise;
  zombieSpawned: { id: number; pos: Vec; wave: number | null };
  waveSpawned: { wave: number; count: number };
  zombieSawSurvivor: { id: number };
  zombieLostSurvivor: { id: number };
  survivorDecision: { action: SurvivorAction; reason: string };
  houseEntered: { houseId: number; first: boolean };
  houseExplored: { houseId: number };
  grappleStarted: { zombieId: number; duration: number };
  grappleEnded: { zombieId: number; finished: boolean; woundSeconds: number };
  zombieKilled: { id: number; cause: 'finisher' };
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
