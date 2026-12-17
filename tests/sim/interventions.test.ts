import { describe, expect, it } from 'vitest';
import data from '../../src/data/interventions.json';
import { presetDirectives, type MatchConfig } from '../../src/sim/config';
import { checkContacts } from '../../src/sim/rules/grapple';
import { miracleBlocker, obedience, postureWeight } from '../../src/sim/rules/interventions';
import { TICK_DT, World } from '../../src/sim/World';
import { zombieVisionRange } from '../../src/sim/zombies/perception';
import { Zombie } from '../../src/sim/zombies/Zombie';
import { openMap } from './helpers';

const make = (config: Partial<MatchConfig> = {}) =>
  new World({ seed: 1, ...config }, { noSpawns: true });
const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) w.step();
};

describe('posturas', () => {
  it('cambian los pesos de la IA y tienen cooldown de 10 s', () => {
    const w = make();
    w.command({ type: 'posture', posture: 'combat' });
    w.step();
    expect(w.interventions.posture).toBe('combat');
    expect(postureWeight(w, 'shoot')).toBeGreaterThan(1);
    expect(postureWeight(w, 'hide')).toBeLessThan(1);
    w.command({ type: 'posture', posture: 'flee' });
    w.step();
    expect(w.interventions.posture).toBe('combat'); // en cooldown
    run(w, data.postureCooldownSeconds);
    w.command({ type: 'posture', posture: 'flee' });
    w.step();
    expect(w.interventions.posture).toBe('flee');
  });

  it('Nervioso o Impulsivo no obedecen al 100%', () => {
    const calm = make({ traits: ['hawk_eye', 'quick_hands', 'clumsy'] });
    const nervous = make({ traits: ['hawk_eye', 'quick_hands', 'nervous'] });
    expect(obedience(calm)).toBe(1);
    expect(obedience(nervous)).toBeLessThan(1);
    for (const w of [calm, nervous]) {
      w.command({ type: 'posture', posture: 'flee' });
      w.step();
    }
    expect(postureWeight(nervous, 'flee')).toBeLessThan(postureWeight(calm, 'flee'));
    expect(postureWeight(nervous, 'flee')).toBeGreaterThan(1);
  });

  it('la postura cambia lo que hace el personaje con la misma semilla', () => {
    const count = (posture: 'combat' | 'flee') => {
      const w = new World({ seed: 9, characterId: 'kane', directives: presetDirectives('looter') });
      w.command({ type: 'posture', posture });
      let shoot = 0;
      let flee = 0;
      for (let i = 0; i < 20 * 120 && !w.outcome; i++) {
        w.step();
        if (w.survivor.ai.current === 'shoot') shoot++;
        if (w.survivor.ai.current === 'flee') flee++;
      }
      return { shoot, flee };
    };
    const combat = count('combat');
    const flee = count('flee');
    expect(combat.shoot).toBeGreaterThan(flee.shoot);
    expect(flee.flee).toBeGreaterThan(combat.flee);
  });
});

describe('milagros e Influencia', () => {
  it('empieza con 3, +1 cada 60 s, máximo 5', () => {
    const w = new World(
      { seed: 1 },
      { map: openMap(10, 10), noSpawns: true, survivorStart: { x: 5, y: 5 } },
    );
    expect(w.interventions.influence).toBe(3);
    run(w, 60);
    expect(w.interventions.influence).toBe(4);
    run(w, 180);
    expect(w.interventions.influence).toBe(5);
  });

  it('Señal (0): el personaje considera ir ahí', () => {
    const w = make();
    const target = { x: w.survivor.pos.x + 3, y: w.survivor.pos.y };
    w.command({ type: 'miracle', miracle: 'signal', target });
    w.step();
    expect(w.signal).not.toBeNull();
    expect(w.interventions.influence).toBe(3);
    expect(w.survivor.ai.scores.find((s) => s.id === 'goToSignal')?.final).toBeGreaterThan(0);
  });

  it('Alarma de auto (1): suena 8 s y atrae zombies en 12 tiles', () => {
    const w = make();
    const noises: number[] = [];
    w.events.on('noise', (n) => n.kind === 'distraction' && noises.push(n.radius));
    const car = w.cars[0]!;
    expect(miracleBlocker(w, 'carAlarm', { x: car.x + 10, y: car.y + 10 })).not.toBeNull();
    w.command({ type: 'miracle', miracle: 'carAlarm', target: car });
    w.step();
    expect(w.interventions.influence).toBe(2);
    expect(noises).toContain(12);
    run(w, 8.1);
    expect(w.interventions.alarms).toHaveLength(0);
  });

  it('Suministros (2): cae una caja cerca del personaje', () => {
    const w = make();
    const before = w.loot.length;
    w.command({ type: 'miracle', miracle: 'supplies' });
    w.step();
    expect(w.loot.length).toBe(before + 1);
    expect(w.interventions.influence).toBe(1);
  });

  it('Empujón (2): solo durante un forcejeo, y lo termina al instante', () => {
    const w = new World(
      { seed: 1 },
      { map: openMap(20, 20), noSpawns: true, survivorStart: { x: 10, y: 10 } },
    );
    expect(miracleBlocker(w, 'push')).toBe('solo durante un forcejeo');
    const z = new Zombie(w.nextZombieId++, { x: 10.4, y: 10 }, Math.PI);
    z.state = 'chase';
    w.zombies.push(z);
    checkContacts(w);
    expect(w.survivor.grapple).not.toBeNull();
    w.command({ type: 'miracle', miracle: 'push' });
    w.step();
    expect(w.survivor.grapple).toBeNull();
    expect(z.state).toBe('knockdown');
  });

  it('Niebla (3): 15 s con la visión de los zombies a la mitad', () => {
    // Campo abierto sin postes; el zombie lejos de la linterna.
    const w = new World(
      { seed: 1 },
      { map: openMap(40, 40), noSpawns: true, survivorStart: { x: 30, y: 30 } },
    );
    const z = new Zombie(w.nextZombieId++, { x: 0, y: 0 }, 0);
    const normal = zombieVisionRange(w, z);
    w.command({ type: 'miracle', miracle: 'fog' });
    w.step();
    expect(zombieVisionRange(w, z)).toBeCloseTo(normal * 0.5);
    run(w, 15.1);
    expect(zombieVisionRange(w, z)).toBeCloseTo(normal);
  });

  it('sin Influencia suficiente no hace nada', () => {
    const w = make();
    w.command({ type: 'miracle', miracle: 'fog' }); // 3 → 0
    w.step();
    w.command({ type: 'miracle', miracle: 'supplies' });
    w.step();
    expect(w.interventions.influence).toBe(0);
    expect(w.interventions.miraclesUsed).toBe(1);
  });

  it('los comandos son deterministas: mismos comandos en el mismo tick = misma partida', () => {
    const play = () => {
      const w = new World({ seed: 33 });
      for (let i = 0; i < 1200; i++) {
        if (i === 100) w.command({ type: 'posture', posture: 'combat' });
        if (i === 400) w.command({ type: 'miracle', miracle: 'fog' });
        w.step();
      }
      return [w.survivor.pos, w.zombies.map((z) => z.pos), w.score.raw];
    };
    expect(play()).toEqual(play());
  });
});
