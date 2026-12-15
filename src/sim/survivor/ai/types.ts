import type { ActionId } from '../../events';
import type { Vec } from '../../math';

export interface ActionScore {
  id: ActionId;
  /** Producto de las consideraciones (0–1). */
  raw: number;
  /** Producto de pesos (directivas × stats × rasgos × postura). */
  weight: number;
  final: number;
  considerations: Record<string, number>;
}

/** Estado de ejecución de la acción elegida (máquina de estados pequeña). */
export interface ExecState {
  id: ActionId;
  phase: 'move' | 'work' | 'hold';
  timer: number;
  repathTimer: number;
  targetZombie: number | null;
  targetPos: Vec | null;
  targetHouse: number | null;
  targetLoot: number | null;
  escapeDir: number;
}

export interface AiState {
  current: ActionId | null;
  exec: ExecState | null;
  scores: ActionScore[];
  visibleIds: number[];
  /** Última posición vista de cada zombie y cuándo (para cazar y para esconderse). */
  lastSeen: Map<number, { pos: Vec; time: number }>;
  panic: boolean;
  impulseTimer: number;
  impulseCheckTimer: number;
  throwCooldown: number;
}

export function createAiState(): AiState {
  return {
    current: null,
    exec: null,
    scores: [],
    visibleIds: [],
    lastSeen: new Map(),
    panic: false,
    impulseTimer: 0,
    impulseCheckTimer: 0,
    throwCooldown: 0,
  };
}

export function newExec(id: ActionId, init: Partial<ExecState> = {}): ExecState {
  return {
    id,
    phase: 'move',
    timer: 0,
    repathTimer: 0,
    targetZombie: null,
    targetPos: null,
    targetHouse: null,
    targetLoot: null,
    escapeDir: 0,
    ...init,
  };
}
