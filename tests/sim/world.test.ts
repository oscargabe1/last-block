import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/sim/events';
import { TICK_DT, World } from '../../src/sim/World';

describe('World', () => {
  it('avanza con paso fijo de 20 Hz', () => {
    const world = new World();
    expect(TICK_DT).toBeCloseTo(0.05);
    for (let i = 0; i < 20; i++) world.step();
    expect(world.tick).toBe(20);
    expect(world.elapsedSeconds).toBeCloseTo(1);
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
