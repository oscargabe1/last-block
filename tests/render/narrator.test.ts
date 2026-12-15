import { describe, expect, it } from 'vitest';
import { narrate, type NarratorWorld } from '../../src/render/narrator';

const w: NarratorWorld = {
  survivor: { character: { name: 'Kane' } },
  houseName: (id) => ['casa azul', 'casa roja'][id] ?? '?',
};

describe('narrador', () => {
  it('cuenta las decisiones con contexto', () => {
    expect(
      narrate(w, 'actionChanged', {
        action: 'flee',
        prev: 'explore',
        visible: 3,
        targetHouse: null,
        panic: false,
      }),
    ).toBe('Kane vio 3 zombies y decidió huir');
    expect(
      narrate(w, 'actionChanged', {
        action: 'explore',
        prev: null,
        visible: 0,
        targetHouse: 0,
        panic: false,
      }),
    ).toBe('Kane va a explorar casa azul');
  });

  it('traduce objetos y omite eventos sin interés', () => {
    expect(
      narrate(w, 'lootCollected', { pointId: 0, houseId: 1, items: ['medkit'], fumbled: true }),
    ).toBe('Kane encuentra botiquín — ¡tira algo y hace ruido!');
    expect(narrate(w, 'houseEntered', { houseId: 1, first: false })).toBeNull();
    expect(
      narrate(w, 'noise', { pos: { x: 0, y: 0 }, radius: 1, kind: 'walk', sourceId: null }),
    ).toBeNull();
  });
});
