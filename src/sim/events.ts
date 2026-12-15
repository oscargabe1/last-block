/**
 * Bus de eventos de la simulación. El render (log, sonidos, puntaje) se suscribe;
 * la simulación solo emite. Los eventos concretos se agregan a SimEventMap desde M1.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SimEventMap {}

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
