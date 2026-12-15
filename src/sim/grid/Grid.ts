export type TileKind = 'street' | 'sidewalk' | 'grass' | 'wall' | 'floor' | 'door';

export type CanEnter = (x: number, y: number) => boolean;

export interface Barricade {
  x: number;
  y: number;
  houseId: number;
  /** 1 = intacta, 0 = rota. */
  hp: number;
}

const OUTDOOR: ReadonlySet<TileKind> = new Set(['street', 'sidewalk', 'grass']);

/** Grilla ortogonal en coordenadas de tile. (0,0) es la esquina superior del rombo en pantalla. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly tiles: TileKind[];
  private readonly buildings: Int16Array;
  /** Barricadas activas por índice de tile (solo sobre puertas). */
  readonly barricades = new Map<number, Barricade>();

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

  isBarricaded(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.barricades.has(y * this.width + x);
  }

  barricadeAt(x: number, y: number): Barricade | undefined {
    return this.inBounds(x, y) ? this.barricades.get(y * this.width + x) : undefined;
  }

  addBarricade(x: number, y: number): Barricade {
    const b: Barricade = { x, y, houseId: this.buildingAt(x, y), hp: 1 };
    this.barricades.set(y * this.width + x, b);
    return b;
  }

  removeBarricade(x: number, y: number): void {
    this.barricades.delete(y * this.width + x);
  }

  /** El personaje pasa por sus propias barricadas; los zombies no. */
  readonly survivorCanEnter: CanEnter = (x, y) => this.isWalkable(x, y);
  readonly zombieCanEnter: CanEnter = (x, y) => this.isWalkable(x, y) && !this.isBarricaded(x, y);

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
