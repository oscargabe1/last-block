import { describe, expect, it } from 'vitest';
import spawnData from '../../src/data/spawn.json';
import { dist } from '../../src/sim/math';
import { World } from '../../src/sim/World';
import { updateWaves, waveSize } from '../../src/sim/zombies/spawner';
import { Zombie } from '../../src/sim/zombies/Zombie';

describe('spawn inicial', () => {
  for (const seed of [1, 2, 3, 99]) {
    it(`semilla ${seed}: 20 zombies, 70% calle / 30% casas, nunca a menos de 8 tiles`, () => {
      const world = new World({ seed });
      const zs = world.zombies;
      expect(zs).toHaveLength(spawnData.densities.medium.initial);
      const inside = zs.filter((z) => world.grid.isInterior(z.pos.x, z.pos.y)).length;
      const outside = zs.filter((z) => world.grid.isOutdoor(z.pos.x, z.pos.y)).length;
      expect(inside).toBe(6);
      expect(outside).toBe(14);
      for (const z of zs) {
        expect(dist(z.pos, world.survivor.pos)).toBeGreaterThanOrEqual(8);
      }
      const tiles = new Set(zs.map((z) => `${z.pos.x},${z.pos.y}`));
      expect(tiles.size).toBe(zs.length);
    });
  }

  it('la densidad cambia la cantidad inicial', () => {
    expect(new World({ seed: 1, density: 'low' }).zombies).toHaveLength(12);
    expect(new World({ seed: 1, density: 'high' }).zombies).toHaveLength(30);
  });
});

describe('oleadas', () => {
  it('cada 30 s, +2 zombies por oleada en densidad media, desde los bordes', () => {
    expect([1, 2, 3].map((n) => waveSize('medium', n))).toEqual([2, 4, 6]);
    const world = new World({ seed: 5 });
    const before = world.zombies.length;
    updateWaves(world, 29.9);
    expect(world.zombies.length).toBe(before);
    updateWaves(world, 0.1);
    expect(world.zombies.length).toBe(before + 2);
    const wave = world.zombies.slice(before);
    for (const z of wave) {
      const { x, y } = z.pos;
      const g = world.grid;
      expect(x === 0 || y === 0 || x === g.width - 1 || y === g.height - 1).toBe(true);
      expect(dist(z.pos, world.survivor.pos)).toBeGreaterThanOrEqual(8);
      expect(z.state).toBe('investigate');
    }
    updateWaves(world, 30);
    expect(world.zombies.length).toBe(before + 2 + 4);
  });

  it('respeta el límite de zombies vivos', () => {
    const world = new World({ seed: 5 });
    const cap = spawnData.densities.medium.maxAlive;
    while (world.zombies.length < cap - 1) {
      world.zombies.push(new Zombie(world.nextZombieId++, { x: 24, y: 24 }, 0));
    }
    updateWaves(world, 30);
    expect(world.zombies.length).toBe(cap);
    updateWaves(world, 30);
    expect(world.zombies.length).toBe(cap);
  });
});
