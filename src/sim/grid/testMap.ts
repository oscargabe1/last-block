import { Grid } from './Grid';

export interface RectDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TestMapDef {
  width: number;
  height: number;
  streetWidth: number;
  sidewalkWidth: number;
  houses: RectDef[];
}

/**
 * Mapa de prueba de M0: calles en los cuatro lados, banqueta, la manzana central de pasto
 * y casas como bloques sólidos de muro. Se reemplaza por el mapa de Tiled en M3.
 */
export function buildTestMap(def: TestMapDef): Grid {
  const grid = new Grid(def.width, def.height, 'grass');
  const sidewalkEdge = def.streetWidth + def.sidewalkWidth;

  for (let y = 0; y < def.height; y++) {
    for (let x = 0; x < def.width; x++) {
      const edgeDist = Math.min(x, y, def.width - 1 - x, def.height - 1 - y);
      if (edgeDist < def.streetWidth) grid.set(x, y, 'street');
      else if (edgeDist < sidewalkEdge) grid.set(x, y, 'sidewalk');
    }
  }

  for (const house of def.houses) {
    for (let y = house.y; y < house.y + house.h; y++) {
      for (let x = house.x; x < house.x + house.w; x++) {
        grid.set(x, y, 'wall');
      }
    }
  }

  return grid;
}
