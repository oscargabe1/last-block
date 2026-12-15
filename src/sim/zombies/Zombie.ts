import type { Vec } from '../math';

export type ZombieState =
  'wander' | 'investigate' | 'chase' | 'lunge' | 'grapple' | 'knockdown' | 'dead';

export class Zombie {
  readonly id: number;
  pos: Vec;
  prev: Vec;
  facing: number;
  state: ZombieState = 'wander';
  path: Vec[] = [];
  /** Destino de investigar / última posición conocida del personaje. */
  target: Vec | null = null;
  /** Temporizador genérico del estado (espera al deambular, derribo, etc.). */
  timer = 0;
  seesSurvivor = false;
  unseenTimer = 0;
  moanTimer = 0;
  repathTimer = 0;
  lungeCooldown = 0;
  lungeRemaining = 0;
  lungeDir = 0;

  constructor(id: number, pos: Vec, facing: number) {
    this.id = id;
    this.pos = { ...pos };
    this.prev = { ...pos };
    this.facing = facing;
  }

  /** Puede moverse, percibir y agarrar. */
  get active(): boolean {
    return this.state !== 'dead' && this.state !== 'knockdown' && this.state !== 'grapple';
  }
}
