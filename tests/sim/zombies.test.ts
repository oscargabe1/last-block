import { describe, expect, it } from 'vitest';
import zombieData from '../../src/data/zombies.json';
import { deliverNoises } from '../../src/sim/rules/noise';
import { TICK_DT, World } from '../../src/sim/World';
import { zombieCanSeeSurvivor } from '../../src/sim/zombies/perception';
import { updateZombie, zombieSpeed } from '../../src/sim/zombies/zombieAi';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { asciiMap, openMap } from './helpers';

function setup(map = openMap(30, 30), start = { x: 15, y: 15 }) {
  const world = new World(
    { seed: 3, characterId: 'brooks' },
    { map, survivorStart: start, noSpawns: true },
  );
  const add = (x: number, y: number, facing: number) => {
    const z = new Zombie(world.nextZombieId++, { x, y }, facing);
    world.zombies.push(z);
    return z;
  };
  return { world, add };
}

const WEST = Math.PI;
const EAST = 0;

describe('percepción de zombies', () => {
  it('ve al personaje en su cono de 120° a 4 tiles', () => {
    const { world, add } = setup();
    world.survivor.facing = WEST; // linterna hacia el zombie: no cambia nada a 3.5
    expect(zombieCanSeeSurvivor(world, add(18.5, 15, WEST))).toBe(true);
  });

  it('no ve al personaje a su espalda', () => {
    const { world, add } = setup();
    expect(zombieCanSeeSurvivor(world, add(17, 15, EAST))).toBe(false);
  });

  it('a 6 tiles solo lo ve si la linterna apunta hacia él', () => {
    const { world, add } = setup();
    const z = add(21, 15, WEST);
    world.survivor.facing = Math.PI / 2; // linterna hacia otro lado
    expect(zombieCanSeeSurvivor(world, z)).toBe(false);
    world.survivor.facing = EAST; // linterna hacia el zombie
    expect(zombieCanSeeSurvivor(world, z)).toBe(true);
    const far = add(23, 15, WEST); // 8 tiles: fuera incluso con linterna
    expect(zombieCanSeeSurvivor(world, far)).toBe(false);
  });

  it('los muros bloquean la visión', () => {
    const map = asciiMap(['.......', '...#...', '.......']);
    const { world, add } = setup(map, { x: 1, y: 1 });
    expect(zombieCanSeeSurvivor(world, add(5, 1, WEST))).toBe(false);
  });
});

describe('máquina de estados de zombies', () => {
  it('camina al 55% de la velocidad de caminar del personaje', () => {
    const { world } = setup();
    expect(zombieSpeed(world)).toBeCloseTo(world.survivor.derived.walkSpeed * 0.55);
  });

  it('deambular → perseguir al verlo', () => {
    const { world, add } = setup();
    const z = add(18, 15, WEST);
    updateZombie(world, z, TICK_DT);
    expect(z.state).toBe('chase');
  });

  it('sin verlo por 4 s va a la última posición conocida', () => {
    const { world, add } = setup();
    const z = add(18, 15, WEST);
    updateZombie(world, z, TICK_DT);
    const lastSeen = { ...world.survivor.pos };
    world.survivor.pos = { x: 2, y: 28 }; // desaparece de su vista
    let t = 0;
    while (t < zombieData.memorySeconds - 0.2) {
      updateZombie(world, z, TICK_DT);
      t += TICK_DT;
    }
    expect(z.state).toBe('chase');
    for (let i = 0; i < 10; i++) updateZombie(world, z, TICK_DT);
    expect(z.state).toBe('investigate');
    expect(z.target).toEqual(lastSeen);
  });

  it('un ruido dentro del radio lo pone a investigar; fuera no', () => {
    const { world, add } = setup();
    const near = add(5, 5, EAST);
    const far = add(25, 25, EAST);
    world.emitNoise({ pos: { x: 8, y: 5 }, radius: 4, kind: 'walk', sourceId: null });
    deliverNoises(world);
    expect(near.state).toBe('investigate');
    expect(near.target).toEqual({ x: 8, y: 5 });
    expect(far.state).toBe('wander');
  });

  it('el gemido de un perseguidor contagia a los cercanos', () => {
    const { world, add } = setup();
    const chaser = add(18, 15, WEST);
    const near = add(18, 19, EAST); // a 4 tiles del que gime, no ve al personaje
    const far = add(18, 22, EAST); // a 7 tiles
    updateZombie(world, chaser, TICK_DT);
    expect(chaser.state).toBe('chase');
    expect(world.noiseQueue.some((n) => n.kind === 'moan' && n.sourceId === chaser.id)).toBe(true);
    deliverNoises(world);
    expect(near.state).toBe('investigate');
    expect(far.state).toBe('wander');
  });

  it('hace un lunge de 1 tile al estar a 1.5 tiles', () => {
    const { world, add } = setup();
    const z = add(16.4, 15, WEST);
    updateZombie(world, z, TICK_DT);
    expect(z.state).toBe('lunge');
    // 1 tile a 5 tiles/s = 0.2 s = 4 ticks (el primero ya ocurrió).
    for (let i = 0; i < 3; i++) updateZombie(world, z, TICK_DT);
    expect(z.pos.x).toBeCloseTo(15.4, 5);
    expect(z.state).toBe('chase');
    expect(z.lungeCooldown).toBeGreaterThan(0);
  });

  it('derribado no se mueve y luego vuelve a deambular', () => {
    const { world, add } = setup();
    const z = add(25, 25, EAST);
    z.state = 'knockdown';
    z.timer = 1.5;
    for (let i = 0; i < 29; i++) updateZombie(world, z, TICK_DT);
    expect(z.state).toBe('knockdown');
    expect(z.pos).toEqual({ x: 25, y: 25 });
    for (let i = 0; i < 2; i++) updateZombie(world, z, TICK_DT);
    expect(z.state).toBe('wander');
  });
});
