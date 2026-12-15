import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/sim/events';
import { MATCH_DURATION, TICK_DT, World } from '../../src/sim/World';
import { openMap } from './helpers';

function snapshot(w: World) {
  return {
    tick: w.tick,
    outcome: w.outcome,
    survivor: { ...w.survivor.pos, mode: w.survivor.mode },
    zombies: w.zombies.map((z) => [z.id, z.pos.x, z.pos.y, z.state]),
  };
}

describe('World', () => {
  it('avanza con paso fijo de 20 Hz', () => {
    const world = new World({ seed: 1 });
    expect(TICK_DT).toBeCloseTo(0.05);
    for (let i = 0; i < 20; i++) world.step();
    expect(world.tick).toBe(20);
    expect(world.time).toBeCloseTo(1);
  });

  it('misma semilla = misma partida', () => {
    const a = new World({ seed: 1234 });
    const b = new World({ seed: 1234 });
    for (let i = 0; i < 1500; i++) {
      a.step();
      b.step();
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('semillas distintas = partidas distintas', () => {
    const a = new World({ seed: 1 });
    const b = new World({ seed: 2 });
    for (let i = 0; i < 200; i++) {
      a.step();
      b.step();
    }
    expect(snapshot(a)).not.toEqual(snapshot(b));
  });

  it('sin zombies, la partida termina en supervivencia a los 5:00', () => {
    const world = new World({
      seed: 1,
      map: openMap(20, 20),
      survivorStart: { x: 10, y: 10 },
      noSpawns: true,
    });
    const ended = vi.fn();
    world.events.on('matchEnded', ended);
    const outcome = world.runToEnd();
    expect(outcome?.result).toBe('survived');
    expect(outcome?.time).toBeCloseTo(MATCH_DURATION);
    expect(ended).toHaveBeenCalledOnce();
    world.step();
    expect(world.tick).toBe(Math.round(MATCH_DURATION / TICK_DT));
  });

  it('gate M1: partidas completas terminan solas (supervivencia o muerte)', () => {
    const results = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const outcome = new World({ seed, density: 'low' }).runToEnd();
      expect(outcome).not.toBeNull();
      expect(outcome!.time).toBeLessThanOrEqual(MATCH_DURATION + 1e-6);
      results.add(outcome!.result);
    }
    expect(results).toEqual(new Set(['survived', 'died']));
  });
});

describe('EventBus', () => {
  it('entrega eventos a los suscriptores y permite desuscribirse', () => {
    const bus = new EventBus<{ ping: number }>();
    const handler = vi.fn();
    const off = bus.on('ping', handler);
    bus.emit('ping', 1);
    off();
    bus.emit('ping', 2);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(1);
  });
});
