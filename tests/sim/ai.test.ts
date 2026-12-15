import { describe, expect, it } from 'vitest';
import { presetDirectives, type MatchConfig } from '../../src/sim/config';
import type { ActionId } from '../../src/sim/events';
import { buildContext } from '../../src/sim/survivor/ai/context';
import type { ActionScore } from '../../src/sim/survivor/ai/types';
import { pickOrder, scoreActions } from '../../src/sim/survivor/ai/UtilityAi';
import { directiveWeight } from '../../src/sim/survivor/ai/weights';
import { World } from '../../src/sim/World';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { openMap } from './helpers';

const sc = (id: ActionId, final: number): ActionScore => ({
  id,
  raw: final,
  weight: 1,
  final,
  considerations: {},
});

describe('Utility AI: elección con histéresis', () => {
  it('cambia solo si la mejor supera a la actual por 0.1', () => {
    expect(pickOrder([sc('explore', 0.5), sc('loot', 0.55)], 'explore')).toBeNull();
    expect(pickOrder([sc('explore', 0.5), sc('loot', 0.61)], 'explore')?.[0]).toBe('loot');
  });

  it('si la actual ya no aplica (puntaje 0), cambia aunque la diferencia sea chica', () => {
    expect(pickOrder([sc('shoot', 0), sc('reload', 0.05)], 'shoot')?.[0]).toBe('reload');
  });

  it('sin acción actual elige la mejor y deja las demás como respaldo', () => {
    expect(pickOrder([sc('explore', 0.3), sc('loot', 0.6), sc('rest', 0)], null)).toEqual([
      'loot',
      'explore',
    ]);
  });
});

describe('Utility AI: pesos de directivas', () => {
  it('Exterminador favorece disparar y Fantasma esconderse', () => {
    const ext = presetDirectives('exterminator');
    const ghost = presetDirectives('ghost');
    expect(directiveWeight('shoot', ext)).toBeGreaterThan(directiveWeight('shoot', ghost) * 5);
    expect(directiveWeight('hide', ghost)).toBeGreaterThan(directiveWeight('hide', ext) * 2);
    expect(directiveWeight('flee', { ...ghost, risk: 0 })).toBeGreaterThan(
      directiveWeight('flee', { ...ghost, risk: 100 }),
    );
    expect(directiveWeight('barricade', presetDirectives('entrenched'))).toBeGreaterThan(
      directiveWeight('barricade', presetDirectives('looter')),
    );
  });
});

/** Campo abierto con un muro corto (x=19, y=14..18) que sirve de cobertura. */
function coverMap() {
  const map = openMap(40, 40);
  for (let y = 14; y <= 18; y++) map.grid.set(19, y, 'wall');
  return map;
}

function scenario(config: Partial<MatchConfig>, zombies: [number, number, Partial<Zombie>?][]) {
  const w = new World(
    { seed: 2, ...config },
    { map: coverMap(), survivorStart: { x: 20, y: 20 }, noSpawns: true },
  );
  for (const [x, y, extra] of zombies) {
    const z = new Zombie(w.nextZombieId++, { x, y }, Math.atan2(20 - y, 20 - x));
    Object.assign(z, extra);
    w.zombies.push(z);
  }
  const ctx = buildContext(w);
  const best = [...scoreActions(ctx)].sort((a, b) => b.final - a.final)[0];
  return { w, best: best?.id };
}

describe('Utility AI: situaciones', () => {
  const chase = { state: 'chase' as const, seesSurvivor: true, hasSeenSurvivor: true };

  it('Exterminador dispara a un zombie a media distancia', () => {
    const { best } = scenario(
      { characterId: 'kane', directives: presetDirectives('exterminator') },
      [[25, 20, chase]],
    );
    expect(best).toBe('shoot');
  });

  it('Fantasma huye de varios zombies que lo persiguen', () => {
    const { best } = scenario({ characterId: 'moreau', directives: presetDirectives('ghost') }, [
      [23, 20, chase],
      [20, 23, chase],
      [23, 23, chase],
    ]);
    expect(best).toBe('flee');
  });

  it('Fantasma con pistola ruidosa se esconde de zombies que aún no lo vieron', () => {
    const { best } = scenario({ characterId: 'brooks', directives: presetDirectives('ghost') }, [
      [25, 20, { facing: 0 }],
    ]);
    expect(best).toBe('hide');
  });

  it('Moreau agresivo dispara al zombie que no lo vio y es baja segura', () => {
    const { w, best } = scenario(
      { characterId: 'moreau', directives: presetDirectives('exterminator') },
      [[25, 20, { facing: 0 }]],
    );
    expect(best).toBe('shoot');
    for (let i = 0; i < 10; i++) w.step();
    expect(w.survivor.stats.headshots).toBe(1);
    expect(w.zombies).toHaveLength(0);
  });

  it('cuerpo a cuerpo contra un zombie solo y cerca', () => {
    const { best } = scenario(
      { characterId: 'kane', secondary: 'axe', directives: presetDirectives('entrenched') },
      [[21.8, 20, chase]],
    );
    expect(best).toBe('melee');
  });

  it('recarga con el cargador vacío y sin zombies cerca', () => {
    const w = new World(
      { seed: 2, characterId: 'brooks' },
      { map: openMap(40, 40), survivorStart: { x: 20, y: 20 }, noSpawns: true },
    );
    w.survivor.firearms[0]!.mag = 0;
    const best = [...scoreActions(buildContext(w))].sort((a, b) => b.final - a.final)[0];
    expect(best?.id).toBe('reload');
  });

  it('descansa con poco aguante en zona segura', () => {
    const w = new World(
      { seed: 2, characterId: 'brooks' },
      { map: openMap(40, 40), survivorStart: { x: 20, y: 20 }, noSpawns: true },
    );
    w.survivor.stamina = 0.1;
    const best = [...scoreActions(buildContext(w))].sort((a, b) => b.final - a.final)[0];
    expect(best?.id).toBe('rest');
  });
});

const MOREAU_GHOST: Partial<MatchConfig> = {
  characterId: 'moreau',
  directives: presetDirectives('ghost'),
  traits: ['light_feet', 'cold_blood', 'myopic'],
  secondary: 'knife',
  item: 'firecracker',
};
const KANE_EXT: Partial<MatchConfig> = {
  characterId: 'kane',
  directives: presetDirectives('exterminator'),
  traits: ['hawk_eye', 'quick_hands', 'nervous'],
  secondary: 'shotgun',
  item: 'extraAmmo',
};

function playSeconds(config: Partial<MatchConfig>, seed: number, seconds: number) {
  const w = new World({ seed, ...config });
  const ticks: Record<string, number> = {};
  for (let i = 0; i < seconds * 20 && !w.outcome; i++) {
    w.step();
    const a = w.survivor.ai.current ?? 'none';
    ticks[a] = (ticks[a] ?? 0) + 1;
  }
  return { w, ticks };
}

describe('determinismo y presets', () => {
  it('misma semilla + misma configuración = mismo resultado', () => {
    const a = playSeconds(KANE_EXT, 77, 120);
    const b = playSeconds(KANE_EXT, 77, 120);
    expect(a.ticks).toEqual(b.ticks);
    expect(a.w.score).toEqual(b.w.score);
    expect(a.w.survivor.pos).toEqual(b.w.survivor.pos);
    expect(a.w.zombies.map((z) => [z.id, z.pos, z.state])).toEqual(
      b.w.zombies.map((z) => [z.id, z.pos, z.state]),
    );
  });

  it('gate M2: Moreau Fantasma y Kane Exterminador se comportan distinto con la misma semilla', () => {
    let kaneShots = 0;
    let moreauShots = 0;
    let kaneAvoid = 0;
    let moreauAvoid = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const k = playSeconds(KANE_EXT, seed, 150);
      const m = playSeconds(MOREAU_GHOST, seed, 150);
      kaneShots += k.w.survivor.stats.shots;
      moreauShots += m.w.survivor.stats.shots;
      kaneAvoid += (k.ticks.flee ?? 0) + (k.ticks.hide ?? 0);
      moreauAvoid += (m.ticks.flee ?? 0) + (m.ticks.hide ?? 0);
    }
    expect(kaneShots).toBeGreaterThan(moreauShots * 5);
    expect(moreauAvoid).toBeGreaterThan(kaneAvoid * 1.5);
  });
});
