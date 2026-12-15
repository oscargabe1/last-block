import { describe, expect, it } from 'vitest';
import type { MatchConfig } from '../../src/sim/config';
import { getWeapon } from '../../src/sim/config';
import {
  chooseFirearm,
  fireAt,
  headshotChance,
  hitChance,
  meleeHit,
  reload,
} from '../../src/sim/rules/combat';
import { World } from '../../src/sim/World';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { openMap } from './helpers';

function setup(config: Partial<MatchConfig> = {}) {
  const world = new World(
    { seed: 4, characterId: 'brooks', traits: ['hawk_eye', 'quick_hands', 'clumsy'], ...config },
    { map: openMap(30, 30), survivorStart: { x: 15, y: 15 }, noSpawns: true },
  );
  const add = (x: number, y: number, health = 11) => {
    const z = new Zombie(world.nextZombieId++, { x, y }, Math.PI, health);
    world.zombies.push(z);
    return z;
  };
  return { world, add };
}

describe('disparo', () => {
  it('la puntería sube la probabilidad de acierto y de headshot', () => {
    const brooks = setup().world;
    const moreau = setup({ characterId: 'moreau' }).world;
    const pistol = getWeapon('pistol');
    expect(hitChance(brooks, pistol, 2)).toBeCloseTo(0.35 + 0.06 * 6);
    expect(hitChance(moreau, pistol, 2)).toBeCloseTo(0.35 + 0.06 * 9);
    expect(headshotChance(moreau)).toBeGreaterThan(headshotChance(brooks));
  });

  it('el acierto cae con la distancia más allá de la mitad del alcance', () => {
    const { world } = setup();
    const pistol = getWeapon('pistol');
    expect(hitChance(world, pistol, 8)).toBeLessThan(hitChance(world, pistol, 4));
  });

  it('Nervioso: −30% de puntería con 2+ zombies cerca', () => {
    const calm = setup({ traits: ['hawk_eye', 'quick_hands', 'clumsy'] });
    const nervous = setup({ traits: ['hawk_eye', 'quick_hands', 'nervous'] });
    for (const w of [calm, nervous]) {
      w.add(16, 15);
      w.add(15, 16);
    }
    const pistol = getWeapon('pistol');
    expect(hitChance(nervous.world, pistol, 2)).toBeCloseTo(hitChance(calm.world, pistol, 2) * 0.7);
  });

  it('cada disparo gasta una bala y hace ruido', () => {
    const { world, add } = setup();
    const gun = world.survivor.firearms[0]!;
    fireAt(world, gun, add(18, 15));
    expect(gun.mag).toBe(11);
    expect(world.survivor.stats.shots).toBe(1);
    expect(world.noiseQueue.some((n) => n.kind === 'shot' && n.radius === 10)).toBe(true);
  });

  it('al cuerpo: aturde y 2–3 tiros lo matan (vida 10 → 2, vida 12 → 3)', () => {
    for (const [health, expected] of [
      [10, 2],
      [12, 3],
    ] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        const { world, add } = setup({ seed });
        const gun = world.survivor.firearms[0]!;
        gun.mag = 99;
        const z = add(16, 15, health);
        let firstHit = true;
        const state = () => z.state as string;
        while (state() !== 'dead') {
          z.state = 'chase';
          const hit = fireAt(world, gun, z);
          if (hit && firstHit && state() !== 'dead') {
            expect(state()).toBe('stunned');
            firstHit = false;
          }
        }
        const st = world.survivor.stats;
        if (st.headshots === 0) expect(st.hits).toBe(expected);
        else expect(st.hits).toBeLessThanOrEqual(expected);
      }
    }
  });

  it('Headshot de Moreau: el primer disparo a un zombie que no lo vio mata seguro', () => {
    const { world, add } = setup({ characterId: 'moreau' });
    const z = add(20, 15);
    const gun = world.survivor.firearms[0]!;
    expect(fireAt(world, gun, z)).toBe(true);
    expect(z.state).toBe('dead');
    expect(world.survivor.stats.headshots).toBe(1);
    // Un zombie que ya lo vio no cuenta: con mala suerte falla.
    let misses = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const t = setup({ characterId: 'moreau', seed });
      const seen = t.add(21, 15);
      seen.hasSeenSurvivor = true;
      if (!fireAt(t.world, t.world.survivor.firearms[0]!, seen)) misses++;
    }
    expect(misses).toBeGreaterThan(0);
  });
});

describe('cuerpo a cuerpo', () => {
  it('2 golpes con arma', () => {
    const { world, add } = setup();
    const z = add(16, 15, 12);
    meleeHit(world, world.survivor.melee, z);
    expect(z.state).toBe('stunned');
    meleeHit(world, world.survivor.melee, z);
    expect(z.state).toBe('dead');
    expect(world.survivor.stats.meleeKills).toBe(1);
  });

  it('4 golpes sin arma', () => {
    const { world, add } = setup({ characterId: 'kane', secondary: null });
    const z = add(16, 15, 12);
    for (let i = 0; i < 3; i++) meleeHit(world, world.survivor.melee, z);
    expect(z.state).toBe('stunned');
    meleeHit(world, world.survivor.melee, z);
    expect(z.state).toBe('dead');
  });

  it('hace ruido de radio 3', () => {
    const { world, add } = setup();
    meleeHit(world, world.survivor.melee, add(16, 15));
    expect(world.noiseQueue).toContainEqual(expect.objectContaining({ kind: 'melee', radius: 3 }));
  });
});

describe('munición', () => {
  it('recargar pasa balas de la reserva al cargador', () => {
    const { world } = setup();
    const gun = world.survivor.firearms[0]!;
    gun.mag = 2;
    expect(reload(world, gun)).toBe(10);
    expect(gun.mag).toBe(12);
    expect(gun.reserve).toBe(14);
  });

  it('con Uso de armas bajo prefiere el arma más silenciosa', () => {
    const quiet = setup({
      secondary: 'shotgun',
      directives: { aggression: 50, weaponsUse: 10, exploration: 50, risk: 50 },
    }).world;
    const loud = setup({
      secondary: 'shotgun',
      directives: { aggression: 50, weaponsUse: 90, exploration: 50, risk: 50 },
    }).world;
    expect(chooseFirearm(quiet, true)?.def.id).toBe('pistol');
    expect(chooseFirearm(loud, true)?.def.id).toBe('pistol'); // más alcance que la escopeta
    quiet.survivor.firearms[0]!.mag = 0;
    expect(chooseFirearm(quiet, true)?.def.id).toBe('shotgun');
  });
});
