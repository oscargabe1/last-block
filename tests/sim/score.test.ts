import { describe, expect, it } from 'vitest';
import { award, finalScore, modifiersMultiplier, updateStreak } from '../../src/sim/rules/score';
import { World } from '../../src/sim/World';
import { openMap } from './helpers';

const make = (config: object = {}) =>
  new World(
    { seed: 1, ...config },
    { map: openMap(10, 10), survivorStart: { x: 5, y: 5 }, noSpawns: true },
  );

describe('puntaje', () => {
  it('cada evento con puntos sube la racha 0.1 hasta ×2.0', () => {
    const w = make();
    award(w, 'firearmKill', 10); // ×1.0
    award(w, 'firearmKill', 10); // ×1.1
    expect(w.score.raw).toBe(10 + 11);
    for (let i = 0; i < 20; i++) award(w, 'lootPoint', 10);
    expect(w.score.streak).toBe(2);
  });

  it('20 s sin sumar puntos regresa la racha a ×1.0', () => {
    const w = make();
    award(w, 'meleeKill', 15);
    award(w, 'meleeKill', 15);
    expect(w.score.streak).toBeCloseTo(1.2);
    updateStreak(w, 19.9);
    expect(w.score.streak).toBeCloseTo(1.2);
    updateStreak(w, 0.2);
    expect(w.score.streak).toBe(1);
  });

  it('sobrevivir da 300 sin racha y la muerte no', () => {
    const survived = make();
    award(survived, 'lootPoint', 10);
    survived.end('survived');
    expect(survived.score.breakdown.survived?.points).toBe(300);

    const died = make();
    died.end('died');
    expect(died.score.breakdown.survived).toBeUndefined();
  });

  it('eventos → puntos: casa nueva 50, headshot +5, liberarse 20', () => {
    const w = make();
    w.events.emit('houseEntered', { houseId: 0, first: true });
    w.events.emit('houseEntered', { houseId: 0, first: false });
    w.events.emit('zombieKilled', { id: 1, cause: 'firearm', headshot: true, weapon: 'pistol' });
    w.events.emit('grappleEnded', { zombieId: 2, finished: false, woundSeconds: 1 });
    const b = w.score.breakdown;
    expect(b.houseFirstEntry?.count).toBe(1);
    expect(b.firearmKill?.count).toBe(1);
    expect(b.headshotBonus?.count).toBe(1);
    expect(b.grappleEscaped?.count).toBe(1);
  });

  it('modificadores: densidad alta ×1.5 y munición escasa ×1.3 sobre el total', () => {
    expect(modifiersMultiplier(make())).toBe(1);
    const hard = make({ density: 'high', scarceAmmo: true });
    expect(modifiersMultiplier(hard)).toBeCloseTo(1.95);
    award(hard, 'lootPoint', 100);
    expect(finalScore(hard)).toBe(195);
  });
});
