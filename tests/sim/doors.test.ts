import { describe, expect, it } from 'vitest';
import { hasLineOfSight } from '../../src/sim/grid/los';
import type { MatchConfig } from '../../src/sim/config';
import { updateObstacles } from '../../src/sim/rules/obstacles';
import { TICK_DT, World } from '../../src/sim/World';
import { zombieCanSeeSurvivor } from '../../src/sim/zombies/perception';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { asciiMap } from './helpers';

// Casa con puerta (3,4) y ventana (5,2); valla en x=8.
const MAP = [
  '........#..',
  '.#####..#..',
  '.#fffW..#..',
  '.#fff#..#..',
  '.##d##..#..',
  '........#..',
];

function setup(config: Partial<MatchConfig> = {}, start = { x: 3, y: 2 }) {
  const map = asciiMap(MAP.map((r) => r.replace(/#(?=\.\.$)/, 'F')));
  // Valla en la columna 8.
  for (let y = 0; y < 6; y++) map.grid.set(8, y, 'fence');
  map.grid.set(5, 2, 'window');
  map.grid.setBuilding(5, 2, 0);
  const w = new World({ seed: 1, ...config }, { map, survivorStart: start, noSpawns: true });
  // Estado conocido (sin las variaciones por semilla).
  w.grid.window(5, 2)!.broken = false;
  const door = w.grid.door(3, 4)!;
  door.open = false;
  door.openedBy = null;
  return { w, door };
}

function attacker(w: World, x: number, y: number, target: { x: number; y: number }) {
  const z = new Zombie(w.nextZombieId++, { x, y }, 0);
  z.state = 'chase';
  z.path = [target];
  w.zombies.push(z);
  return z;
}

function run(w: World, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += TICK_DT) updateObstacles(w, TICK_DT);
}

describe('puertas', () => {
  it('una puerta cerrada bloquea zombies y vista; el personaje la abre al pasar y la cierra detrás', () => {
    const { w, door } = setup();
    expect(w.grid.zombieCanEnter(3, 4)).toBe(false);
    expect(w.grid.survivorCanEnter(3, 4)).toBe(true);
    expect(hasLineOfSight(w.grid, { x: 3, y: 3 }, { x: 3, y: 5 })).toBe(false);
    w.survivor.pos = { x: 3, y: 4 };
    run(w, TICK_DT);
    expect(door.open).toBe(true);
    w.survivor.pos = { x: 3, y: 2 };
    run(w, 1.1);
    expect(door.open).toBe(false);
  });

  it('un zombie la empuja en 3 s y queda abierta; tres juntos, más rápido', () => {
    for (const [n, expected] of [
      [1, 3],
      [3, 1.2],
    ] as const) {
      const { w, door } = setup({}, { x: 3, y: 2 });
      for (let i = 0; i < n; i++) attacker(w, 3 - 0.3 + i * 0.3, 5, { x: 3, y: 4 });
      let t = 0;
      while (!door.open && t < 10) {
        updateObstacles(w, TICK_DT);
        t += TICK_DT;
      }
      expect(t).toBeCloseTo(expected, 0);
      expect(door.openedBy).toBe('zombie');
      expect(w.grid.zombieCanEnter(3, 4)).toBe(true);
    }
  });
});

describe('ventanas', () => {
  it('un zombie rompe una ventana en 4 s con ruido de radio 6; luego se puede pasar', () => {
    const { w } = setup();
    attacker(w, 6, 2, { x: 5, y: 2 });
    expect(w.grid.zombieCanEnter(5, 2)).toBe(false);
    run(w, 3.9);
    expect(w.grid.window(5, 2)?.broken).toBe(false);
    run(w, 0.2);
    expect(w.grid.window(5, 2)?.broken).toBe(true);
    expect(w.noiseQueue.some((n) => n.radius === 6)).toBe(true);
    expect(w.grid.zombieCanEnter(5, 2)).toBe(true);
  });

  it('las ventanas intactas no tapan la vista', () => {
    const { w } = setup();
    expect(hasLineOfSight(w.grid, { x: 4, y: 2 }, { x: 7, y: 2 })).toBe(true);
  });
});

describe('Parkour de Cruz', () => {
  it('Cruz salta vallas y entra por ventanas sin romperlas; los demás no', () => {
    const cruz = setup({ characterId: 'cruz' }).w;
    const brooks = setup({ characterId: 'brooks' }).w;
    expect(cruz.grid.survivorCanEnter(8, 3)).toBe(true);
    expect(cruz.grid.survivorCanEnter(5, 2)).toBe(true);
    expect(cruz.grid.window(5, 2)?.broken).toBe(false);
    expect(brooks.grid.survivorCanEnter(8, 3)).toBe(false);
    expect(brooks.grid.survivorCanEnter(5, 2)).toBe(false);
    // Los zombies nunca usan vallas.
    expect(cruz.grid.zombieCanEnter(8, 3)).toBe(false);
  });
});

describe('luces y escalera', () => {
  it('bajo un poste los zombies lo ven a 7 tiles; lejos, solo a 4', () => {
    const w = new World({ seed: 1 }, { noSpawns: true });
    const lamp = w.lights.find((l) => l.kind === 'lamp')!;
    const near = { x: Math.round(lamp.pos.x) + 1, y: Math.round(lamp.pos.y) };
    w.survivor.pos = { ...near };
    w.survivor.facing = Math.PI; // linterna hacia el otro lado
    const z = new Zombie(w.nextZombieId++, { x: near.x + 6, y: near.y }, Math.PI);
    w.zombies.push(z);
    if (w.grid.isWalkable(near.x + 6, near.y)) expect(zombieCanSeeSurvivor(w, z)).toBe(true);
    w.lights.length = 0;
    expect(zombieCanSeeSurvivor(w, z)).toBe(false);
  });

  it('arriba en la casa de dos pisos no lo ven', () => {
    const w = new World({ seed: 1 }, { noSpawns: true, survivorStart: { x: 12, y: 30 } });
    const z = new Zombie(w.nextZombieId++, { x: 14, y: 30 }, Math.PI);
    w.zombies.push(z);
    expect(zombieCanSeeSurvivor(w, z)).toBe(true);
    w.survivor.hidden = true;
    expect(zombieCanSeeSurvivor(w, z)).toBe(false);
  });
});
