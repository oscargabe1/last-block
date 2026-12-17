import type { Vec } from '../math';
import { Grid } from './Grid';

export interface RectDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LootSpotDef {
  x: number;
  y: number;
  kind: string;
  /** Escalera al piso de arriba (casa de dos pisos). */
  upstairs?: boolean;
}

export interface HouseDef extends RectDef {
  id: number;
  name: string;
  loot: LootSpotDef[];
  doors: Vec[];
  innerWalls: RectDef[];
}

export interface TestMapDef {
  width: number;
  height: number;
  streetWidth: number;
  sidewalkWidth: number;
  houses: HouseDef[];
}

export interface House {
  id: number;
  name: string;
  floors?: number;
  material?: string;
  lootSpots: LootSpotDef[];
  rect: RectDef;
  doors: Vec[];
  /** Tiles de piso interior caminables. */
  interior: Vec[];
}

export interface LightSource {
  pos: Vec;
  radius: number;
  kind: 'lamp' | 'fire';
}

export interface CarSlot {
  tiles: Vec[];
  axis: 'X' | 'Y';
  center: Vec;
}

export interface GameMap {
  grid: Grid;
  houses: House[];
  /** Postes y fuegos: iluminan (los zombies ven a 7 tiles a quien esté bajo la luz). */
  lights?: LightSource[];
  /** Lugares donde la semilla puede poner un auto. */
  carSlots?: CarSlot[];
  /** Inicios posibles del personaje. */
  spawnPoints?: Vec[];
  /** Centros de los autos (para el milagro Alarma de auto). */
  cars?: Vec[];
}

/**
 * Mapa de prueba (M0–M2): calles en los cuatro lados, banqueta, pasto en la manzana y casas
 * huecas con muros perimetrales, huecos de puerta y algún muro interior.
 * Se reemplaza por el mapa de Tiled en M3.
 */
export function buildTestMap(def: TestMapDef): GameMap {
  const grid = new Grid(def.width, def.height, 'grass');
  const sidewalkEdge = def.streetWidth + def.sidewalkWidth;

  for (let y = 0; y < def.height; y++) {
    for (let x = 0; x < def.width; x++) {
      const edgeDist = Math.min(x, y, def.width - 1 - x, def.height - 1 - y);
      if (edgeDist < def.streetWidth) grid.set(x, y, 'street');
      else if (edgeDist < sidewalkEdge) grid.set(x, y, 'sidewalk');
    }
  }

  const houses: House[] = def.houses.map((h) => {
    for (let y = h.y; y < h.y + h.h; y++) {
      for (let x = h.x; x < h.x + h.w; x++) {
        const edge = x === h.x || y === h.y || x === h.x + h.w - 1 || y === h.y + h.h - 1;
        grid.set(x, y, edge ? 'wall' : 'floor');
        grid.setBuilding(x, y, h.id);
      }
    }
    for (const w of h.innerWalls) {
      for (let y = w.y; y < w.y + w.h; y++) {
        for (let x = w.x; x < w.x + w.w; x++) grid.set(x, y, 'wall');
      }
    }
    for (const d of h.doors) grid.set(d.x, d.y, 'door');

    const interior: Vec[] = [];
    for (let y = h.y + 1; y < h.y + h.h - 1; y++) {
      for (let x = h.x + 1; x < h.x + h.w - 1; x++) {
        if (grid.get(x, y) === 'floor') interior.push({ x, y });
      }
    }
    return {
      id: h.id,
      name: h.name,
      lootSpots: h.loot.map((l) => ({ ...l })),
      rect: { x: h.x, y: h.y, w: h.w, h: h.h },
      doors: h.doors.map((d) => ({ ...d })),
      interior,
    };
  });

  return { grid, houses };
}
