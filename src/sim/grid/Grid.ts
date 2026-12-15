export type TileKind = 'street' | 'sidewalk' | 'grass' | 'wall' | 'floor' | 'door';

const OUTDOOR: ReadonlySet<TileKind> = new Set(['street', 'sidewalk', 'grass']);

/** Grilla ortogonal en coordenadas de tile. (0,0) es la esquina superior del rombo en pantalla. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly tiles: TileKind[];
  private readonly buildings: Int16Array;

  constructor(width: number, height: number, fill: TileKind) {
    this.width = width;
    this.height = height;
    this.tiles = new Array<TileKind>(width * height).fill(fill);
    this.buildings = new Int16Array(width * height).fill(-1);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): TileKind {
    if (!this.inBounds(x, y)) throw new RangeError(`Tile fuera de la grilla: (${x}, ${y})`);
    return this.tiles[y * this.width + x] as TileKind;
  }

  set(x: number, y: number, kind: TileKind): void {
    if (!this.inBounds(x, y)) throw new RangeError(`Tile fuera de la grilla: (${x}, ${y})`);
    this.tiles[y * this.width + x] = kind;
  }

  /** Edificio al que pertenece el tile (interior, muros y puertas) o -1. */
  buildingAt(x: number, y: number): number {
    if (!this.inBounds(x, y)) return -1;
    return this.buildings[y * this.width + x] ?? -1;
  }

  setBuilding(x: number, y: number, id: number): void {
    this.buildings[y * this.width + x] = id;
  }

  isBlocked(x: number, y: number): boolean {
    return !this.inBounds(x, y) || this.get(x, y) === 'wall';
  }

  isWalkable(x: number, y: number): boolean {
    return !this.isBlocked(x, y);
  }

  blocksVision(x: number, y: number): boolean {
    return this.isBlocked(x, y);
  }

  isOutdoor(x: number, y: number): boolean {
    return this.inBounds(x, y) && OUTDOOR.has(this.get(x, y));
  }

  isInterior(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.get(x, y) === 'floor';
  }
}
