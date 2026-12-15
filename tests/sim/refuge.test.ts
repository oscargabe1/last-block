import { describe, expect, it } from 'vitest';
import { restlessGrowth, trailRadius, updateRefuge } from '../../src/sim/rules/refuge';
import { TICK_DT, World } from '../../src/sim/World';
import { updateWaves } from '../../src/sim/zombies/spawner';

function run(w: World, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += TICK_DT) updateRefuge(w, TICK_DT);
}

describe('presión contra el refugio', () => {
  it('rastro tras 40 s en el mismo edificio, +2 tiles cada 10 s', () => {
    expect(trailRadius(39.9)).toBe(0);
    expect(trailRadius(40)).toBe(2);
    expect(trailRadius(50)).toBe(4);
    expect(trailRadius(69)).toBe(6);
  });

  it('quedarse en una casa emite el rastro y la marca como refugio', () => {
    const w = new World({ seed: 1 }, { noSpawns: true, survivorStart: { x: 12, y: 12 } });
    w.survivor.building = 0;
    run(w, 39);
    expect(w.noiseQueue.some((n) => n.kind === 'trail')).toBe(false);
    expect(w.refuge.lastRefuge).toBe(0);
    run(w, 1.1);
    expect(w.noiseQueue.some((n) => n.kind === 'trail' && n.radius === 2)).toBe(true);
  });

  it('las oleadas caminan hacia el último refugio', () => {
    const w = new World({ seed: 1 }, { survivorStart: { x: 12, y: 12 } });
    w.refuge.lastRefuge = 0;
    const before = w.zombies.length;
    updateWaves(w, 30);
    const wave = w.zombies.slice(before);
    expect(wave.length).toBeGreaterThan(0);
    for (const z of wave) {
      expect(z.state).toBe('investigate');
      expect(w.grid.buildingAt(z.target!.x, z.target!.y)).toBe(0);
    }
  });

  it('la inquietud crece quieto y más rápido con Exploración alta', () => {
    expect(restlessGrowth(100)).toBeGreaterThan(restlessGrowth(0));
    expect(restlessGrowth(0)).toBeGreaterThan(0); // Atrincherado la reduce, no la elimina
    const w = new World({ seed: 1 }, { noSpawns: true, survivorStart: { x: 24, y: 2 } });
    run(w, 10);
    const r10 = w.refuge.restlessness;
    expect(r10).toBeGreaterThan(0);
    w.survivor.pos = { x: 40, y: 2 }; // se mueve: se reinicia
    run(w, TICK_DT);
    expect(w.refuge.restlessness).toBe(0);
  });
});
