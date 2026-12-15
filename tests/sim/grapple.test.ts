import { describe, expect, it } from 'vitest';
import grappleData from '../../src/data/grapple.json';
import {
  checkContacts,
  grappleDuration,
  updateGrapple,
  woundDuration,
  woundSpeedMultiplier,
} from '../../src/sim/rules/grapple';
import type { MatchConfig } from '../../src/sim/config';
import { TICK_DT, World } from '../../src/sim/World';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { openMap } from './helpers';

function setup(config: Partial<MatchConfig> = {}) {
  const world = new World(
    { seed: 1, characterId: 'brooks', secondary: null, item: null, ...config },
    { map: openMap(20, 20), survivorStart: { x: 10, y: 10 }, noSpawns: true },
  );
  const add = (x: number, y: number) => {
    const z = new Zombie(world.nextZombieId++, { x, y }, Math.PI);
    z.state = 'chase';
    world.zombies.push(z);
    return z;
  };
  return { world, add };
}

function runGrapple(world: World, seconds: number) {
  for (let t = 0; t < seconds; t += TICK_DT) updateGrapple(world, TICK_DT);
}

describe('forcejeo', () => {
  it('dura 3.0 s menos 0.15 s por punto de Fuerza arriba de 5', () => {
    expect(grappleDuration(5)).toBeCloseTo(3.0);
    expect(grappleDuration(9)).toBeCloseTo(2.4); // Kane
    expect(grappleDuration(6)).toBeCloseTo(2.85); // Brooks
    expect(grappleDuration(4)).toBeCloseTo(3.15); // Cruz
  });

  it('la herida dura 2.0 s menos 0.2 s por punto de Fuerza arriba de 5 y frena 40%', () => {
    expect(woundDuration(9)).toBeCloseTo(1.2);
    expect(woundDuration(6)).toBeCloseTo(1.8);
    expect(woundDuration(5)).toBeCloseTo(2.0);
    expect(woundDuration(4)).toBeCloseTo(2.2);
    expect(woundSpeedMultiplier(1)).toBeCloseTo(0.6);
    expect(woundSpeedMultiplier(0)).toBe(1);
  });

  it('un zombie que toca al personaje lo inmoviliza y hace ruido', () => {
    const { world, add } = setup();
    const z = add(10.4, 10);
    checkContacts(world);
    expect(world.survivor.grapple?.zombieId).toBe(z.id);
    expect(world.survivor.mode).toBe('grappled');
    expect(z.state).toBe('grapple');
    expect(world.noiseQueue).toContainEqual(
      expect.objectContaining({ kind: 'grapple', radius: grappleData.noiseRadius }),
    );
  });

  it('un segundo contacto durante el forcejeo es muerte', () => {
    const { world, add } = setup();
    add(10.4, 10);
    checkContacts(world);
    add(9.6, 10);
    checkContacts(world);
    expect(world.survivor.mode).toBe('dead');
    expect(world.outcome?.result).toBe('died');
  });

  it('al terminar: derribo 1.5 s con empujón, herida y gracia', () => {
    const { world, add } = setup();
    const z = add(10.4, 10);
    checkContacts(world);
    runGrapple(world, grappleDuration(6) + 0.01);
    const s = world.survivor;
    expect(s.grapple).toBeNull();
    expect(z.state).toBe('knockdown');
    expect(z.timer).toBeCloseTo(grappleData.knockdownSeconds);
    expect(z.pos.x).toBeGreaterThan(11);
    expect(s.woundTimer).toBeCloseTo(1.8);
    expect(s.grace?.zombieId).toBe(z.id);
  });

  it('la ventana de gracia evita que el mismo zombie lo agarre al instante', () => {
    const { world, add } = setup();
    const z = add(10.4, 10);
    checkContacts(world);
    runGrapple(world, 3);
    z.state = 'chase';
    z.pos = { x: 10.3, y: 10 };
    checkContacts(world);
    expect(world.survivor.grapple).toBeNull();
    runGrapple(world, grappleData.graceSeconds + 0.05);
    checkContacts(world);
    expect(world.survivor.grapple?.zombieId).toBe(z.id);
  });

  it('con arma cuerpo a cuerpo y Fuerza ≥ 7 remata al zombie (Kane con hacha)', () => {
    const { world, add } = setup({ characterId: 'kane', secondary: 'axe' });
    const z = add(10.4, 10);
    checkContacts(world);
    runGrapple(world, 2.5);
    expect(z.state).toBe('dead');
    expect(world.survivor.stats.meleeKills).toBe(1);
  });

  it('sin arma no remata aunque tenga Fuerza alta (Kane solo con rifle)', () => {
    const { world, add } = setup({ characterId: 'kane', secondary: null });
    const z = add(10.4, 10);
    checkContacts(world);
    runGrapple(world, 2.5);
    expect(z.state).toBe('knockdown');
  });

  it('Brazos de acero: Kane se libera 40% más rápido', () => {
    const { world, add } = setup({ characterId: 'kane' });
    add(10.4, 10);
    checkContacts(world);
    expect(world.survivor.grapple?.duration).toBeCloseTo(2.4 * 0.6);
  });

  it('el botiquín acorta el forcejeo una vez', () => {
    const { world, add } = setup({ item: 'medkit' });
    add(10.4, 10);
    checkContacts(world);
    expect(world.survivor.grapple?.duration).toBeCloseTo(2.85 * 0.5);
    expect(world.survivor.inventory.medkit).toBe(0);
  });

  it('el ruido del forcejeo se repite mientras dura', () => {
    const { world, add } = setup();
    add(10.4, 10);
    checkContacts(world);
    world.noiseQueue = [];
    runGrapple(world, 2.2);
    expect(world.noiseQueue.filter((n) => n.kind === 'grapple').length).toBe(2);
  });
});
