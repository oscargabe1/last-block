import { Grid } from '../../src/sim/grid/Grid';
import type { GameMap } from '../../src/sim/grid/testMap';

/**
 * Mapa ASCII para tests: '.' calle, '#' muro, 'f' piso interior, 'd' puerta.
 * Edificio 0 para todo 'f'/'d'.
 */
export function asciiMap(rows: string[]): GameMap {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const grid = new Grid(w, h, 'street');
  const interior: { x: number; y: number }[] = [];
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '#') grid.set(x, y, 'wall');
      if (c === 'f' || c === 'd') {
        grid.set(x, y, c === 'f' ? 'floor' : 'door');
        grid.setBuilding(x, y, 0);
        if (c === 'f') interior.push({ x, y });
      }
    });
  });
  const doors: { x: number; y: number }[] = [];
  rows.forEach((row, y) => [...row].forEach((c, x) => c === 'd' && doors.push({ x, y })));
  return {
    grid,
    houses: interior.length
      ? [
          {
            id: 0,
            name: 'casa de prueba',
            lootSpots: [],
            rect: { x: 0, y: 0, w, h },
            doors,
            interior,
          },
        ]
      : [],
  };
}

export function openMap(w: number, h: number): GameMap {
  return asciiMap(Array.from({ length: h }, () => '.'.repeat(w)));
}
