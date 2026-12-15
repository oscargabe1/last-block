export type TileKind = 'street' | 'sidewalk' | 'grass' | 'wall';

/** Grilla ortogonal en coordenadas de tile. (0,0) es la esquina superior del rombo en pantalla. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly tiles: TileKind[];

  constructor(width: number, height: number, fill: TileKind) {
    this.width = width;
    this.height = height;
    this.tiles = new Array<TileKind>(width * height).fill(fill);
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

  isBlocked(x: number, y: number): boolean {
    return !this.inBounds(x, y) || this.get(x, y) === 'wall';
  }
}
