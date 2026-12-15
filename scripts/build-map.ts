/**
 * build-map: convierte el layout de texto art-src/maps/block01.txt en un mapa de Tiled
 * isométrico (public/assets/maps/block01.json) que se puede abrir y editar en Tiled.
 *
 * Capas (spec, sección "Mapa"): Suelo, Muros, MurosFrontales (fadeable), Objetos,
 * Techos (un grupo por edificio con buildingId), Colisión, Zonas, Puntos.
 * Coordenadas de objetos en mapas isométricos de Tiled: 1 tile = tileheight (32) en ambos ejes.
 *
 *   npm run map   (requiere haber corrido antes npm run sprites)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SPRITES = join(ROOT, 'public', 'assets', 'sprites');
const TILE = 32; // unidad de objetos en Tiled iso

interface Meta {
  key: string;
  frameWidth: number;
  frameHeight: number;
  frames: string[];
}
interface Building {
  id: number;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  material: string;
  floors: number;
}
type Prop = {
  name: string;
  type: 'string' | 'int' | 'bool' | 'float';
  value: string | number | boolean;
};

const meta = (n: string) => JSON.parse(readFileSync(join(SPRITES, `${n}.json`), 'utf8')) as Meta;
const prop = (name: string, value: string | number | boolean): Prop => ({
  name,
  type:
    typeof value === 'boolean'
      ? 'bool'
      : typeof value === 'number'
        ? Number.isInteger(value)
          ? 'int'
          : 'float'
        : 'string',
  value,
});

function parseLayout(src: string) {
  const buildings: Building[] = [];
  let lootKinds: string[] = [];
  const rows: string[] = [];
  let inMap = false;
  for (const raw of src.split(/\r?\n/)) {
    if (inMap) {
      if (raw.trim()) rows.push(raw);
      continue;
    }
    if (raw.startsWith('#') || !raw.trim()) continue;
    const m = /^building (\d+) "([^"]+)" (\d+) (\d+) (\d+) (\d+) (\w+) (\d+)$/.exec(raw);
    if (m) {
      buildings.push({
        id: Number(m[1]),
        name: m[2]!,
        x0: Number(m[3]),
        y0: Number(m[4]),
        x1: Number(m[5]),
        y1: Number(m[6]),
        material: m[7]!,
        floors: Number(m[8]),
      });
    } else if (raw.startsWith('loot '))
      lootKinds = raw
        .slice(5)
        .trim()
        .split(/\s+/)
        .map((k) => k.replace(/-/g, ' '));
    else if (raw.startsWith('map ')) inMap = true;
  }
  return { buildings, lootKinds, rows };
}

function main(): void {
  const { buildings, lootKinds, rows } = parseLayout(
    readFileSync(join(ROOT, 'art-src', 'maps', 'block01.txt'), 'utf8'),
  );
  const H = rows.length;
  const W = rows[0]?.length ?? 0;
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? rows[y]![x]! : ' ');
  const buildingAt = (x: number, y: number) =>
    buildings.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) ?? null;
  const isStructural = (c: string) => c === '#' || c === 'W' || c === 'D';

  // Tilesets embebidos (una sheet de build-sprites = un tileset).
  const sheets = ['floor', 'walls', 'walls2', 'objects'].map((n) => meta(n));
  let gid = 1;
  const tilesets = sheets.map((s) => {
    const ts = {
      firstgid: gid,
      name: s.key,
      image: `../sprites/${s.key}.png`,
      imagewidth: s.frameWidth * s.frames.length,
      imageheight: s.frameHeight,
      tilewidth: s.frameWidth,
      tileheight: s.frameHeight,
      tilecount: s.frames.length,
      columns: s.frames.length,
      margin: 0,
      spacing: 0,
      tiles: s.frames.map((f, id) => ({ id, properties: [prop('frame', f.replace(/-\d+$/, ''))] })),
    };
    gid += s.frames.length;
    return ts;
  });
  const gidOf = (sheet: string, frame: string): number => {
    const ts = tilesets.find((t) => t.name === sheet)!;
    const i = sheets.find((s) => s.key === sheet)!.frames.indexOf(`${frame}-0`);
    if (i < 0) throw new Error(`No existe el frame ${frame} en ${sheet}`);
    return ts.firstgid + i;
  };

  const ground = (x: number, y: number): string => {
    const c = at(x, y);
    const b = buildingAt(x, y);
    if (b) {
      const inner = rows.slice(b.y0 + 1, b.y1).join('');
      return inner.includes('t') ? 'tile' : 'wood';
    }
    if (c === '_' || ((c === 'T' || c === 'F') && x >= 22 && x <= 23)) return 'alley';
    const e = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (c === ',' || c === 'L' || c === '@') return 'sidewalk';
    if (c === '"') return 'grass';
    return e < 4 ? 'street' : e < 6 ? 'sidewalk' : 'grass';
  };

  const suelo: number[] = [];
  const muros: number[] = [];
  const frontales: number[] = [];
  const colision: number[] = [];
  const objects: Record<string, unknown>[] = [];
  const points: Record<string, unknown>[] = [];
  let objId = 1;
  let carColor = 0;
  let lootIdx = 0;
  const colors = ['red', 'blue', 'gray'];
  const blockedCell = new Set<string>();

  const tileObject = (frame: string, cx: number, cy: number, kind: string, extra: Prop[] = []) => {
    objects.push({
      id: objId++,
      gid: gidOf('objects', frame),
      name: kind,
      type: kind,
      x: cx * TILE,
      y: cy * TILE,
      width: 128,
      height: 112,
      rotation: 0,
      visible: true,
      properties: [prop('kind', kind), prop('frame', frame), ...extra],
    });
  };

  const seenCar = new Set<string>();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = at(x, y);
      suelo.push(gidOf('floor', ground(x, y)));
      let wall = 0;
      let front = false;
      if (isStructural(c)) {
        const b = buildingAt(x, y)!;
        const horizontal = isStructural(at(x - 1, y)) || isStructural(at(x + 1, y));
        const vertical = isStructural(at(x, y - 1)) || isStructural(at(x, y + 1));
        const face =
          horizontal && !vertical
            ? 'L'
            : !horizontal && vertical
              ? 'R'
              : y === b.y1 || y === b.y0
                ? 'L'
                : 'R';
        const variant = c === '#' ? 'plain' : c === 'W' ? `window${face}` : `doorClosed${face}`;
        const sheet = b.floors > 1 ? 'walls2' : 'walls';
        wall = gidOf(sheet, `${b.material}-${variant}`);
        front = y === b.y1 || x === b.x1;
        if (c !== 'D') blockedCell.add(`${x},${y}`);
      }
      muros.push(front ? 0 : wall);
      frontales.push(front ? wall : 0);

      // Objetos y puntos.
      const center = (dx = 0.5, dy = 0.5) => [x + dx, y + dy] as const;
      if (c === 'C' || c === 'K' || c === 'X') {
        const key = `${x},${y}`;
        if (seenCar.has(key)) continue;
        const horizontal = at(x + 1, y) === c;
        const x2 = horizontal ? x + 1 : x;
        const y2 = horizontal ? y : y + 1;
        seenCar.add(`${x2},${y2}`);
        const axis = horizontal ? 'X' : 'Y';
        const [cx, cy] = horizontal ? center(1, 0.5) : center(0.5, 1);
        const tiles = `${x},${y};${x2},${y2}`;
        if (c === 'X') {
          points.push({
            id: objId++,
            name: 'carSlot',
            type: 'carSlot',
            point: true,
            x: cx * TILE,
            y: cy * TILE,
            width: 0,
            height: 0,
            rotation: 0,
            visible: true,
            properties: [prop('tiles', tiles), prop('axis', axis)],
          });
        } else {
          const frame =
            c === 'K' ? `burning${axis}` : `car${axis}-${colors[carColor++ % colors.length]}`;
          tileObject(frame, cx, cy, c === 'K' ? 'fireCar' : 'car', [prop('tiles', tiles)]);
          blockedCell.add(`${x},${y}`).add(`${x2},${y2}`);
          if (c === 'K')
            points.push({
              id: objId++,
              name: 'fire',
              type: 'light',
              point: true,
              x: cx * TILE,
              y: cy * TILE,
              width: 0,
              height: 0,
              rotation: 0,
              visible: true,
              properties: [prop('light', 'fire'), prop('radius', 5)],
            });
        }
        continue;
      }
      const [cx, cy] = center();
      const simple: Record<string, [string, string]> = {
        T: ['dumpster', 'dumpster'],
        L: ['lamp', 'lamp'],
        P: ['policeBarricade', 'policeBarricade'],
      };
      if (simple[c]) {
        const [frame, kind] = simple[c]!;
        tileObject(frame, cx, cy, kind, [prop('tiles', `${x},${y}`)]);
        blockedCell.add(`${x},${y}`);
        if (c === 'L')
          points.push({
            id: objId++,
            name: 'lamp',
            type: 'light',
            point: true,
            x: cx * TILE,
            y: cy * TILE,
            width: 0,
            height: 0,
            rotation: 0,
            visible: true,
            properties: [prop('light', 'lamp'), prop('radius', 4)],
          });
      } else if (c === 'F') {
        const fx = at(x - 1, y) === 'F' || at(x + 1, y) === 'F';
        const fy = at(x, y - 1) === 'F' || at(x, y + 1) === 'F';
        tileObject(fx && fy ? 'fenceXY' : fy ? 'fenceY' : 'fenceX', cx, cy, 'fence', [
          prop('tiles', `${x},${y}`),
        ]);
      } else if (c === 'l' || c === 'm' || c === 's') {
        const b = buildingAt(x, y);
        let frame = 'table';
        let kindName = '';
        if (c === 'l') {
          kindName = lootKinds[lootIdx++] ?? 'cajón';
          frame =
            {
              cajón: 'cabinet',
              refrigerador: 'fridge',
              estante: 'shelf',
              'caja registradora': 'register',
            }[kindName] ?? 'cabinet';
        } else if (c === 's') {
          frame = 'stairs';
          kindName = 'piso de arriba';
        } else {
          frame =
            b?.material === 'concrete'
              ? at(x + 1, y) === 'm' || at(x - 1, y) === 'm'
                ? 'counter'
                : 'shelf'
              : (x + y) % 2
                ? 'sofa'
                : 'table';
        }
        tileObject(
          frame,
          cx,
          cy,
          c === 'm' ? 'furniture' : c === 's' ? 'stairs' : 'lootFurniture',
          [prop('tiles', `${x},${y}`)],
        );
        blockedCell.add(`${x},${y}`);
        if (c !== 'm')
          points.push({
            id: objId++,
            name: 'loot',
            type: 'loot',
            point: true,
            x: cx * TILE,
            y: cy * TILE,
            width: 0,
            height: 0,
            rotation: 0,
            visible: true,
            properties: [prop('kind', kindName), prop('upstairs', c === 's')],
          });
      } else if (c === '@') {
        points.push({
          id: objId++,
          name: 'spawn',
          type: 'survivorSpawn',
          point: true,
          x: cx * TILE,
          y: cy * TILE,
          width: 0,
          height: 0,
          rotation: 0,
          visible: true,
          properties: [],
        });
      }
    }
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      colision.push(blockedCell.has(`${x},${y}`) ? gidOf('floor', 'collision') : 0);

  let layerId = 1;
  const tileLayer = (name: string, data: number[], properties: Prop[] = [], visible = true) => ({
    id: layerId++,
    name,
    type: 'tilelayer',
    width: W,
    height: H,
    x: 0,
    y: 0,
    opacity: 1,
    visible,
    data,
    properties,
  });
  const roofs = buildings.map((b) => {
    const data: number[] = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        data.push(x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 ? gidOf('floor', 'roof') : 0);
    return tileLayer(`Techo ${b.name}`, data, [prop('buildingId', b.id), prop('floors', b.floors)]);
  });
  const zones = buildings.map((b) => ({
    id: objId++,
    name: b.name,
    type: 'zone',
    x: b.x0 * TILE,
    y: b.y0 * TILE,
    width: (b.x1 - b.x0 + 1) * TILE,
    height: (b.y1 - b.y0 + 1) * TILE,
    rotation: 0,
    visible: true,
    properties: [prop('buildingId', b.id), prop('material', b.material), prop('floors', b.floors)],
  }));

  const map = {
    type: 'map',
    version: '1.10',
    tiledversion: '1.11.0',
    orientation: 'isometric',
    renderorder: 'right-down',
    width: W,
    height: H,
    tilewidth: 64,
    tileheight: 32,
    infinite: false,
    compressionlevel: -1,
    nextlayerid: 0,
    nextobjectid: objId,
    properties: [prop('generatedFrom', 'art-src/maps/block01.txt')],
    tilesets,
    layers: [
      tileLayer('Suelo', suelo),
      tileLayer('Muros', muros),
      tileLayer('MurosFrontales', frontales, [prop('fadeable', true)]),
      {
        id: layerId++,
        name: 'Objetos',
        type: 'objectgroup',
        draworder: 'topdown',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        objects,
      },
      {
        id: layerId++,
        name: 'Techos',
        type: 'group',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        layers: roofs,
      },
      tileLayer('Colisión', colision, [], false),
      {
        id: layerId++,
        name: 'Zonas',
        type: 'objectgroup',
        draworder: 'topdown',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        objects: zones,
      },
      {
        id: layerId++,
        name: 'Puntos',
        type: 'objectgroup',
        draworder: 'topdown',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        objects: points,
      },
    ],
  };
  map.nextlayerid = layerId;
  writeFileSync(join(ROOT, 'public', 'assets', 'maps', 'block01.json'), JSON.stringify(map) + '\n');
  console.log(
    `✓ block01.json: ${W}x${H}, ${objects.length} objetos, ${points.length} puntos, ${buildings.length} edificios`,
  );
}

main();
