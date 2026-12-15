import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  combineTraitEffects,
  defaultMatchConfig,
  presetDirectives,
  validateMatchConfig,
} from '../../src/sim/config';
import { Survivor } from '../../src/sim/survivor/Survivor';

describe('configuración de partida', () => {
  it('los 4 personajes suman 35 puntos de stats', () => {
    expect(CHARACTERS).toHaveLength(4);
    for (const c of CHARACTERS) {
      expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBe(35);
    }
  });

  it('exige 2 rasgos positivos y 1 negativo', () => {
    const ok = defaultMatchConfig(1);
    expect(validateMatchConfig(ok)).toEqual([]);
    expect(validateMatchConfig({ ...ok, traits: ['hawk_eye', 'quick_hands'] })).not.toEqual([]);
    expect(
      validateMatchConfig({ ...ok, traits: ['hawk_eye', 'quick_hands', 'cold_blood'] }),
    ).not.toEqual([]);
    expect(validateMatchConfig({ ...ok, traits: ['hawk_eye', 'hawk_eye', 'myopic'] })).not.toEqual(
      [],
    );
  });

  it('los presets llenan las 4 directivas', () => {
    expect(presetDirectives('ghost').aggression).toBeLessThan(30);
    expect(presetDirectives('exterminator').weaponsUse).toBe(100);
    expect(presetDirectives('entrenched').exploration).toBeLessThan(20);
    expect(presetDirectives('looter').exploration).toBeGreaterThan(80);
  });

  it('los efectos de rasgos se combinan', () => {
    const e = combineTraitEffects(['natural_runner', 'hawk_eye', 'asthmatic']);
    expect(e.sprintMultiplier).toBeCloseTo(1.2 * 0.6);
    expect(e.visionBonus).toBe(2);
  });
});

describe('rasgos y loadout sobre el personaje', () => {
  const make = (traits: string[], extra: object = {}) =>
    new Survivor(
      { ...defaultMatchConfig(1), characterId: 'brooks', traits, ...extra },
      { x: 0, y: 0 },
    );

  it('Ojo de halcón +2 y Miope −2 tiles de visión', () => {
    const base = make(['quick_hands', 'cold_blood', 'clumsy']).derived.visionRadius;
    expect(make(['hawk_eye', 'cold_blood', 'clumsy']).derived.visionRadius).toBe(base + 2);
    expect(make(['quick_hands', 'cold_blood', 'myopic']).derived.visionRadius).toBe(base - 2);
  });

  it('Pies ligeros: caminar no hace ruido', () => {
    expect(make(['light_feet', 'cold_blood', 'clumsy']).derived.walkNoiseRadius).toBe(0);
    expect(make(['hawk_eye', 'cold_blood', 'clumsy']).derived.walkNoiseRadius).toBeGreaterThan(0);
  });

  it('Corredor nato +20% y Asmático −40% de sprint', () => {
    const base = make(['hawk_eye', 'cold_blood', 'clumsy']).derived.sprintSeconds;
    expect(make(['natural_runner', 'cold_blood', 'clumsy']).derived.sprintSeconds).toBeCloseTo(
      base * 1.2,
    );
    expect(make(['hawk_eye', 'cold_blood', 'asthmatic']).derived.sprintSeconds).toBeCloseTo(
      base * 0.6,
    );
  });

  it('kit + arma secundaria + objeto', () => {
    const s = make(['hawk_eye', 'cold_blood', 'clumsy'], { secondary: 'shotgun', item: 'tape' });
    expect(s.firearms.map((f) => f.def.id)).toEqual(['pistol', 'shotgun']);
    expect(s.melee.id).toBe('baton');
    expect(s.inventory.tape).toBe(1);
  });

  it('munición extra: +2 cargadores al arma principal', () => {
    const s = make(['hawk_eye', 'cold_blood', 'clumsy'], { item: 'extraAmmo' });
    expect(s.firearms[0]?.reserve).toBe(24 + 2 * 12);
  });

  it('Kane sin arma cuerpo a cuerpo pelea a puños', () => {
    const k = new Survivor(
      { ...defaultMatchConfig(1), characterId: 'kane', secondary: null },
      { x: 0, y: 0 },
    );
    expect(k.hasMeleeWeapon).toBe(false);
    expect(k.melee.id).toBe('unarmed');
  });
});
