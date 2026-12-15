import { describe, expect, it } from 'vitest';
import { callPoliceRadio, collectLoot, knownLoot } from '../../src/sim/rules/loot';
import { World } from '../../src/sim/World';

const make = (config: object = {}) => new World({ seed: 11, ...config }, { noSpawns: true });

describe('loot', () => {
  it('los puntos de loot del mapa tienen contenido según la semilla', () => {
    const a = make().loot.map((p) => p.contents);
    const b = make().loot.map((p) => p.contents);
    const c = new World({ seed: 12 }, { noSpawns: true }).loot.map((p) => p.contents);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(make().loot.length).toBe(12);
    expect(make().loot.filter((p) => p.upstairs)).toHaveLength(1);
  });

  it('munición escasa: la mitad de balas en el loot', () => {
    const sum = (w: World) =>
      w.loot.reduce(
        (n, p) => n + p.contents.reduce((m, it) => m + (it.item === 'ammo' ? it.rounds : 0), 0),
        0,
      );
    const normal = sum(make());
    const scarce = sum(make({ scarceAmmo: true }));
    expect(scarce).toBeGreaterThan(0);
    expect(scarce).toBeLessThan(normal * 0.7);
  });

  it('solo conoce el loot de casas en las que entró', () => {
    const w = make();
    expect(knownLoot(w)).toHaveLength(0);
    w.survivor.enteredHouses.add(1);
    expect(knownLoot(w).every((p) => p.houseId === 1)).toBe(true);
    expect(knownLoot(w)).toHaveLength(3);
  });

  it('saquear da objetos; Carroñero +1 por casa', () => {
    const plain = make({ traits: ['hawk_eye', 'quick_hands', 'myopic'] });
    const scav = make({ traits: ['scavenger', 'quick_hands', 'myopic'] });
    const items: string[][] = [];
    for (const w of [plain, scav]) {
      w.events.on('lootCollected', (e) => items.push(e.items));
      collectLoot(w, w.loot[0]!);
      collectLoot(w, w.loot[1]!); // misma casa: sin extra
    }
    expect(items[0]).toHaveLength(1);
    expect(items[2]).toHaveLength(2);
    expect(items[3]).toHaveLength(1);
    expect(scav.survivor.stats.housesLooted.size).toBe(1);
  });

  it('Torpe: a veces hace ruido al saquear', () => {
    const w = make({ traits: ['hawk_eye', 'quick_hands', 'clumsy'] });
    w.survivor.traits.fumbleChance = 1;
    collectLoot(w, w.loot[0]!);
    expect(w.noiseQueue.some((n) => n.kind === 'loot')).toBe(true);
  });

  it('Radio policial de Brooks: una sola caja en la calle', () => {
    const w = make({ characterId: 'brooks' });
    const crate = callPoliceRadio(w);
    expect(crate).not.toBeNull();
    expect(['street', 'sidewalk']).toContain(w.grid.get(crate!.pos.x, crate!.pos.y));
    expect(knownLoot(w)).toContain(crate);
    expect(callPoliceRadio(w)).toBeNull();
    expect(callPoliceRadio(make({ characterId: 'kane' }))).toBeNull();
  });
});
