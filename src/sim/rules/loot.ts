import charactersData from '../../data/characters.json';
import lootData from '../../data/loot.json';
import traitsData from '../../data/traits.json';
import type { ItemId } from '../config';
import { dist, tileOf, type Vec } from '../math';
import type { Rng } from '../rng';
import type { World } from '../World';

export type LootItem = { item: 'ammo'; rounds: number } | { item: Exclude<ItemId, 'extraAmmo'> };

export interface LootPoint {
  id: number;
  /** Casa a la que pertenece, o -1 para cajas en la calle (radio de Brooks). */
  houseId: number;
  pos: Vec;
  kind: string;
  /** Escalera al piso de arriba: subir lleva tiempo y oculta al personaje. */
  upstairs: boolean;
  looted: boolean;
  contents: LootItem[];
}

/** Tira un objeto de la tabla de loot (contenido aleatorio por semilla). */
export function rollLootItem(rng: Rng, scarceAmmo: boolean): LootItem {
  const total = lootData.table.reduce((n, e) => n + e.weight, 0);
  let r = rng.range(0, total);
  for (const e of lootData.table) {
    r -= e.weight;
    if (r < 0) {
      if (e.item === 'ammo') {
        const rounds = rng.int(lootData.ammoRoundsMin, lootData.ammoRoundsMax);
        return {
          item: 'ammo',
          rounds: Math.max(
            1,
            Math.round(rounds * (scarceAmmo ? lootData.scarceAmmoMultiplier : 1)),
          ),
        };
      }
      return { item: e.item as Exclude<ItemId, 'extraAmmo'> };
    }
  }
  return { item: 'medkit' };
}

/** Crea los puntos de loot del mapa con contenido según la semilla. */
export function createLootPoints(world: World): LootPoint[] {
  const points: LootPoint[] = [];
  for (const h of world.houses) {
    for (const spot of h.lootSpots) {
      points.push({
        id: points.length,
        houseId: h.id,
        pos: { x: spot.x, y: spot.y },
        kind: spot.kind,
        upstairs: spot.upstairs === true,
        looted: false,
        contents: [rollLootItem(world.rng, world.scarceAmmo)],
      });
    }
  }
  return points;
}

function giveItem(world: World, it: LootItem): string {
  const s = world.survivor;
  if (it.item === 'ammo') {
    // A la arma de fuego con menos cargadores disponibles.
    const gun = [...s.firearms].sort(
      (a, b) =>
        (a.mag + a.reserve) / (a.def.magazine ?? 1) - (b.mag + b.reserve) / (b.def.magazine ?? 1),
    )[0];
    if (gun) gun.reserve += it.rounds;
    return `${it.rounds} balas`;
  }
  s.inventory[it.item] += 1;
  return it.item;
}

/** Termina de saquear un punto: objetos al inventario, Carroñero y Torpe. */
export function collectLoot(world: World, point: LootPoint): void {
  if (point.looted) return;
  const s = world.survivor;
  point.looted = true;
  const items = point.contents.map((it) => giveItem(world, it));
  const firstInHouse = point.houseId >= 0 && !s.stats.housesLooted.has(point.houseId);
  if (firstInHouse) {
    for (let i = 0; i < s.traits.extraLootPerHouse; i++) {
      items.push(giveItem(world, rollLootItem(world.rng, world.scarceAmmo)));
    }
    s.stats.housesLooted.add(point.houseId);
  }
  s.stats.lootPoints++;
  const fumbled = s.traits.fumbleChance > 0 && world.rng.chance(s.traits.fumbleChance);
  if (fumbled) {
    world.emitNoise({
      pos: { ...s.pos },
      radius: traitsData.rules.fumbleNoiseRadius,
      kind: 'loot',
      sourceId: null,
    });
  }
  world.events.emit('lootCollected', { pointId: point.id, houseId: point.houseId, items, fumbled });
}

/** Deja una caja de munición o botiquín en un tile libre a minDist–maxDist del personaje. */
export function placeCrate(
  world: World,
  minDist: number,
  maxDist: number,
  ammo: boolean,
  streetOnly = false,
): LootPoint | null {
  const s = world.survivor;
  const from = tileOf(s.pos);
  const candidates: Vec[] = [];
  for (let y = from.y - maxDist; y <= from.y + maxDist; y++) {
    for (let x = from.x - maxDist; x <= from.x + maxDist; x++) {
      const d = dist(from, { x, y });
      if (d < minDist || d > maxDist || !world.grid.isWalkable(x, y)) continue;
      if (world.grid.structureAt(x, y) !== 'none') continue;
      const kind = world.grid.get(x, y);
      if (streetOnly && kind !== 'street' && kind !== 'sidewalk') continue;
      candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return null;
  const pos = world.rng.pick(candidates);
  const contents: LootItem[] = ammo
    ? [{ item: 'ammo', rounds: (s.firearms[0]?.def.magazine ?? 10) * 2 }]
    : [{ item: 'medkit' }];
  const point: LootPoint = {
    id: world.loot.length,
    houseId: -1,
    pos,
    kind: 'caja de suministros',
    upstairs: false,
    looted: false,
    contents,
  };
  world.loot.push(point);
  return point;
}

/** Radio policial de Brooks: una caja de munición o botiquín en la calle cerca de él. */
export function callPoliceRadio(world: World): LootPoint | null {
  const s = world.survivor;
  if (s.character.ability !== 'policeRadio' || s.radioUsed) return null;
  const cfg = charactersData.abilities.policeRadio;
  const needsAmmo = s.firearms.length > 0 && s.totalAmmo <= cfg.ammoThresholdRounds;
  const point = placeCrate(world, cfg.crateMinDistance, cfg.crateMaxDistance, needsAmmo, true);
  if (!point) return null;
  s.radioUsed = true;
  point.kind = 'caja de refuerzo';
  world.events.emit('radioCalled', {
    pos: point.pos,
    contents: needsAmmo ? 'munición' : 'botiquín',
  });
  return point;
}

/** Puntos de loot que el personaje conoce: los de casas en las que ya entró y las cajas. */
export function knownLoot(world: World): LootPoint[] {
  const s = world.survivor;
  return world.loot.filter((p) => !p.looted && (p.houseId < 0 || s.enteredHouses.has(p.houseId)));
}
