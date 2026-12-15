import type { Vec } from '../math';

export type ZombieState =
  'wander' | 'investigate' | 'chase' | 'lunge' | 'grapple' | 'knockdown' | 'stunned' | 'dead';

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
  /** Puntos de vida (balance en weapons.json). */
  health: number;
  /** Alguna vez vio al personaje (habilidad Headshot de Moreau). */
  hasSeenSurvivor = false;
  /** Ya recibió un disparo. */
  wasShot = false;

  constructor(id: number, pos: Vec, facing: number, health = 11) {
    this.id = id;
    this.health = health;
    this.pos = { ...pos };
    this.prev = { ...pos };
    this.facing = facing;
  }

  /** Puede moverse, percibir y agarrar. */
  get active(): boolean {
    return (
      this.state !== 'dead' &&
      this.state !== 'knockdown' &&
      this.state !== 'stunned' &&
      this.state !== 'grapple'
    );
  }
}
