import { describe, expect, it } from 'vitest';
import {
  barricadeBreakSeconds,
  barricadeMaterial,
  buildBarricade,
} from '../../src/sim/rules/barricade';
import { updateObstacles } from '../../src/sim/rules/obstacles';
import { TICK_DT, World } from '../../src/sim/World';
import { zombiePath } from '../../src/sim/zombies/zombieAi';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { asciiMap } from './helpers';

const MAP = ['.......', '.#####.', '.#fff#.', '.#fff#.', '.##d##.', '.......'];

function setup(item: 'tape' | null = null) {
  const w = new World(
    { seed: 1, item },
    { map: asciiMap(MAP), survivorStart: { x: 3, y: 2 }, noSpawns: true },
  );
  return w;
}

function attacker(w: World, n: number) {
  for (let i = 0; i < n; i++) {
    const z = new Zombie(w.nextZombieId++, { x: 3 - 0.2 + i * 0.2, y: 5 }, -Math.PI / 2);
    z.state = 'chase';
    z.path = [{ x: 3, y: 4 }];
    w.zombies.push(z);
  }
}

describe('barricadas', () => {
  it('10 s con un zombie, 7 con dos, 4 con tres o más', () => {
    expect(barricadeBreakSeconds(1)).toBe(10);
    expect(barricadeBreakSeconds(2)).toBe(7);
    expect(barricadeBreakSeconds(3)).toBe(4);
    expect(barricadeBreakSeconds(6)).toBe(4);
  });

  it('usa cinta primero y luego un mueble por casa', () => {
    const w = setup('tape');
    expect(barricadeMaterial(w, 0)).toBe('tape');
    expect(buildBarricade(w, { x: 3, y: 4 }, 0)).toBe(true);
    expect(w.survivor.inventory.tape).toBe(0);
    w.grid.removeBarricade(3, 4);
    expect(barricadeMaterial(w, 0)).toBe('furniture');
    buildBarricade(w, { x: 3, y: 4 }, 0);
    w.grid.removeBarricade(3, 4);
    expect(barricadeMaterial(w, 0)).toBeNull();
  });

  it('bloquea a los zombies pero no al personaje', () => {
    const w = setup();
    buildBarricade(w, { x: 3, y: 4 }, 0);
    expect(w.grid.zombieCanEnter(3, 4)).toBe(false);
    expect(w.grid.survivorCanEnter(3, 4)).toBe(true);
    // La ruta del zombie pasa por la barricada (costo extra) para atacarla.
    const path = zombiePath(w, { x: 3, y: 5 }, { x: 3, y: 2 });
    expect(path?.some((p) => p.x === 3 && p.y === 4)).toBe(true);
  });

  for (const [n, seconds] of [
    [1, 10],
    [3, 4],
  ] as const) {
    it(`${n} zombie(s) la rompen en ~${seconds} s`, () => {
      const w = setup();
      buildBarricade(w, { x: 3, y: 4 }, 0);
      attacker(w, n);
      let t = 0;
      while (w.grid.isBarricaded(3, 4) && t < 20) {
        updateObstacles(w, TICK_DT);
        t += TICK_DT;
      }
      expect(t).toBeCloseTo(seconds, 0);
    });
  }
});
