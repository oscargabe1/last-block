import { describe, expect, it } from 'vitest';
import block01 from '../../public/assets/maps/block01.json';
import { findPath } from '../../src/sim/grid/astar';
import { parseTiledMap, type TiledMapJson } from '../../src/sim/map/tiledMap';
import { World } from '../../src/sim/World';

const parse = () => parseTiledMap(block01 as unknown as TiledMapJson);

describe('mapa de Tiled (block01)', () => {
  it('tiene las capas de la spec', () => {
    const names = (block01.layers as { name: string; layers?: { name: string }[] }[]).map(
      (l) => l.name,
    );
    expect(names).toEqual(
      expect.arrayContaining([
        'Suelo',
        'Muros',
        'MurosFrontales',
        'Objetos',
        'Techos',
        'Colisión',
        'Zonas',
        'Puntos',
      ]),
    );
    expect(block01.orientation).toBe('isometric');
  });

  it('4 casas: 2 de un piso, una de dos pisos con escalera y la tienda', () => {
    const { map } = parse();
    expect(map.houses.map((h) => h.name)).toEqual([
      'casa azul',
      'casa roja',
      'casa grande',
      'la tienda',
    ]);
    expect(map.houses.find((h) => h.name === 'casa grande')?.floors).toBe(2);
    expect(map.houses.flatMap((h) => h.lootSpots).filter((l) => l.upstairs)).toHaveLength(1);
    for (const h of map.houses) {
      expect(h.doors.length).toBeGreaterThan(0);
      expect(h.interior.length).toBeGreaterThan(20);
    }
  });

  it('postes, fuego, lugares opcionales de autos e inicios', () => {
    const { map } = parse();
    expect(map.lights?.filter((l) => l.kind === 'lamp')).toHaveLength(8);
    expect(map.lights?.filter((l) => l.kind === 'fire')).toHaveLength(1);
    expect(map.carSlots?.length).toBeGreaterThanOrEqual(3);
    expect(map.spawnPoints?.length).toBeGreaterThan(4);
  });

  it('el callejón trasero es estrecho y sin salida al norte', () => {
    const { map } = parse();
    const g = map.grid;
    expect(g.groundAt(22, 30)).toBe('alley');
    expect(g.get(21, 30)).toBe('fence');
    expect(g.get(24, 30)).toBe('fence');
    expect(g.get(22, 21)).toBe('fence');
  });

  it('todo el interior es alcanzable desde la calle por las puertas', () => {
    const { map } = parse();
    for (const h of map.houses) {
      for (const t of h.interior) {
        expect(
          findPath(map.grid, { x: 0, y: 0 }, t, { walkable: map.grid.survivorCanEnter }),
        ).not.toBeNull();
      }
    }
  });
});

describe('variaciones por semilla', () => {
  const state = (seed: number) => {
    const w = new World({ seed }, { noSpawns: true });
    return {
      doors: [...w.grid.doors.values()].map((d) => d.open),
      windows: [...w.grid.windows.values()].map((x) => x.broken),
      cars: w.slotCars.map((c) => c.slot.center),
      start: w.survivor.pos,
    };
  };

  it('misma semilla = mismas puertas, ventanas, autos e inicio', () => {
    expect(state(5)).toEqual(state(5));
  });

  it('semillas distintas cambian puertas, ventanas rotas, 2–3 autos e inicio', () => {
    const all = [1, 2, 3, 4, 5, 6].map(state);
    expect(new Set(all.map((s) => JSON.stringify(s.doors))).size).toBeGreaterThan(1);
    expect(new Set(all.map((s) => JSON.stringify(s.windows))).size).toBeGreaterThan(1);
    expect(new Set(all.map((s) => JSON.stringify(s.cars))).size).toBeGreaterThan(1);
    expect(new Set(all.map((s) => JSON.stringify(s.start))).size).toBeGreaterThan(1);
    for (const s of all) expect([2, 3]).toContain(s.cars.length);
  });
});
