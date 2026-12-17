import { Grid, type GroundKind } from '../grid/Grid';
import type { CarSlot, GameMap, House, LightSource, LootSpotDef } from '../grid/testMap';
import type { Vec } from '../math';

/**
 * Parser puro (sin Phaser) del mapa de Tiled isométrico generado por scripts/build-map.ts.
 * Devuelve el mapa de la simulación y la información visual que usa el render.
 * Coordenadas de objetos: 1 tile = tileheight px en ambos ejes (convención de Tiled iso).
 */

interface TiledProp {
  name: string;
  value: string | number | boolean;
}
interface TiledTileset {
  firstgid: number;
  name: string;
  tiles?: { id: number; properties?: TiledProp[] }[];
}
interface TiledObject {
  id: number;
  name: string;
  type?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  gid?: number;
  properties?: TiledProp[];
}
interface TiledLayer {
  name: string;
  type: 'tilelayer' | 'objectgroup' | 'group';
  data?: number[];
  objects?: TiledObject[];
  layers?: TiledLayer[];
  properties?: TiledProp[];
}
export interface TiledMapJson {
  width: number;
  height: number;
  tileheight: number;
  tilesets: TiledTileset[];
  layers: TiledLayer[];
}

export interface WallVisual {
  x: number;
  y: number;
  sheet: string;
  material: string;
  kind: 'wall' | 'window' | 'door';
  face: 'L' | 'R' | null;
  front: boolean;
  buildingId: number;
}
export interface ObjectVisual {
  frame: string;
  kind: string;
  center: Vec;
  tiles: Vec[];
}
export interface MapVisual {
  floors: string[];
  walls: WallVisual[];
  objects: ObjectVisual[];
  roofs: { buildingId: number; floors: number; cells: Vec[] }[];
}

const prop = (props: TiledProp[] | undefined, name: string) =>
  props?.find((p) => p.name === name)?.value;
const tilesProp = (v: unknown): Vec[] =>
  String(v ?? '')
    .split(';')
    .filter(Boolean)
    .map((s) => {
      const [x, y] = s.split(',').map(Number);
      return { x: x ?? 0, y: y ?? 0 };
    });

function flatten(layers: TiledLayer[]): TiledLayer[] {
  return layers.flatMap((l) => (l.type === 'group' ? [l, ...flatten(l.layers ?? [])] : [l]));
}

/** Objetos que bloquean el paso y si además tapan la vista. */
const OBSTACLE_OPAQUE: Record<string, boolean> = {
  car: true,
  fireCar: true,
  dumpster: true,
  lamp: false,
  policeBarricade: false,
  furniture: false,
  lootFurniture: false,
  stairs: false,
};

export function parseTiledMap(json: TiledMapJson): { map: GameMap; visual: MapVisual } {
  const { width: W, height: H } = json;
  const unit = json.tileheight;
  const frameOf = (gid: number): { sheet: string; frame: string } | null => {
    if (!gid) return null;
    const ts = [...json.tilesets]
      .sort((a, b) => b.firstgid - a.firstgid)
      .find((t) => gid >= t.firstgid);
    if (!ts) return null;
    const tile = ts.tiles?.find((t) => t.id === gid - ts.firstgid);
    return { sheet: ts.name, frame: String(prop(tile?.properties, 'frame') ?? '') };
  };
  const layers = flatten(json.layers);
  const layer = (name: string) => layers.find((l) => l.name === name);

  const grid = new Grid(W, H, 'grass');
  const visual: MapVisual = { floors: [], walls: [], objects: [], roofs: [] };

  // Zonas → edificios.
  const zones = layer('Zonas')?.objects ?? [];
  const houses: House[] = zones.map((z) => {
    const id = Number(prop(z.properties, 'buildingId'));
    return {
      id,
      name: z.name,
      floors: Number(prop(z.properties, 'floors') ?? 1),
      material: String(prop(z.properties, 'material') ?? ''),
      rect: {
        x: Math.round(z.x / unit),
        y: Math.round(z.y / unit),
        w: Math.round((z.width ?? 0) / unit),
        h: Math.round((z.height ?? 0) / unit),
      },
      doors: [],
      interior: [],
      lootSpots: [],
    };
  });
  const houseAt = (x: number, y: number) =>
    houses.find(
      (h) => x >= h.rect.x && x < h.rect.x + h.rect.w && y >= h.rect.y && y < h.rect.y + h.rect.h,
    );

  // Suelo.
  const suelo = layer('Suelo')?.data ?? [];
  for (let i = 0; i < W * H; i++) {
    const x = i % W;
    const y = (i - x) / W;
    const f = frameOf(suelo[i] ?? 0)?.frame ?? 'grass';
    visual.floors.push(f);
    grid.setGround(
      x,
      y,
      (['street', 'sidewalk', 'grass', 'alley', 'wood', 'tile'].includes(f)
        ? f
        : 'grass') as GroundKind,
    );
    const h = houseAt(x, y);
    if (h) grid.setBuilding(x, y, h.id);
  }

  // Muros (y frontales, que se desvanecen).
  for (const [name, front] of [
    ['Muros', false],
    ['MurosFrontales', true],
  ] as const) {
    const data = layer(name)?.data ?? [];
    data.forEach((gid, i) => {
      const fr = frameOf(gid);
      if (!fr) return;
      const x = i % W;
      const y = (i - x) / W;
      const [material, variant = 'plain'] = fr.frame.split('-');
      const kind = variant.startsWith('door')
        ? 'door'
        : variant.startsWith('window')
          ? 'window'
          : 'wall';
      const face = variant === 'plain' ? null : (variant.slice(-1) as 'L' | 'R');
      grid.set(x, y, kind);
      const h = houseAt(x, y);
      if (h) grid.setBuilding(x, y, h.id);
      if (kind === 'door' && h) h.doors.push({ x, y });
      visual.walls.push({
        x,
        y,
        sheet: fr.sheet,
        material: material ?? '',
        kind,
        face,
        front,
        buildingId: h?.id ?? -1,
      });
    });
  }
  // Las puertas del mapa real empiezan cerradas; la semilla abre algunas.
  for (const d of grid.doors.values()) {
    d.open = false;
    d.openedBy = null;
  }

  // Objetos → obstáculos y vallas.
  for (const o of layer('Objetos')?.objects ?? []) {
    const kind = String(prop(o.properties, 'kind') ?? o.type ?? '');
    const frame = String(prop(o.properties, 'frame') ?? frameOf(o.gid ?? 0)?.frame ?? '');
    const tiles = tilesProp(prop(o.properties, 'tiles'));
    visual.objects.push({
      frame,
      kind,
      center: { x: o.x / unit - 0.5, y: o.y / unit - 0.5 },
      tiles,
    });
    for (const t of tiles) {
      if (kind === 'fence') grid.set(t.x, t.y, 'fence');
      else grid.setObstacle(t.x, t.y, OBSTACLE_OPAQUE[kind] ?? false);
    }
  }

  const cars = visual.objects
    .filter((o) => o.kind === 'car' || o.kind === 'fireCar')
    .map((o) => ({ ...o.center }));

  // Techos.
  for (const l of layers) {
    const bid = prop(l.properties, 'buildingId');
    if (l.type !== 'tilelayer' || bid === undefined) continue;
    const cells: Vec[] = [];
    (l.data ?? []).forEach((gid, i) => {
      if (gid) cells.push({ x: i % W, y: Math.floor(i / W) });
    });
    visual.roofs.push({
      buildingId: Number(bid),
      floors: Number(prop(l.properties, 'floors') ?? 1),
      cells,
    });
  }

  // Puntos.
  const lights: LightSource[] = [];
  const carSlots: CarSlot[] = [];
  const spawnPoints: Vec[] = [];
  for (const o of layer('Puntos')?.objects ?? []) {
    const tile = { x: Math.floor(o.x / unit), y: Math.floor(o.y / unit) };
    const center = { x: o.x / unit - 0.5, y: o.y / unit - 0.5 };
    if (o.type === 'light') {
      lights.push({
        pos: center,
        radius: Number(prop(o.properties, 'radius') ?? 4),
        kind: prop(o.properties, 'light') === 'fire' ? 'fire' : 'lamp',
      });
    } else if (o.type === 'carSlot') {
      carSlots.push({
        tiles: tilesProp(prop(o.properties, 'tiles')),
        axis: prop(o.properties, 'axis') === 'Y' ? 'Y' : 'X',
        center,
      });
    } else if (o.type === 'survivorSpawn') {
      spawnPoints.push(tile);
    } else if (o.type === 'loot') {
      const h = houseAt(tile.x, tile.y);
      const spot: LootSpotDef = {
        x: tile.x,
        y: tile.y,
        kind: String(prop(o.properties, 'kind') ?? 'cajón'),
        upstairs: prop(o.properties, 'upstairs') === true,
      };
      h?.lootSpots.push(spot);
    }
  }

  for (const h of houses) {
    for (let y = h.rect.y; y < h.rect.y + h.rect.h; y++) {
      for (let x = h.rect.x; x < h.rect.x + h.rect.w; x++) {
        if (grid.isInterior(x, y)) h.interior.push({ x, y });
      }
    }
  }
  return { map: { grid, houses, lights, carSlots, spawnPoints, cars }, visual };
}
