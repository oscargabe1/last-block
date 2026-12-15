/** Suelo de un tile. */
export type GroundKind = 'street' | 'sidewalk' | 'grass' | 'alley' | 'wood' | 'tile';
/** Lo que ocupa el tile encima del suelo. */
export type StructureKind = 'none' | 'wall' | 'window' | 'door' | 'fence' | 'obstacle';
/** Vista combinada (compatibilidad): la estructura si hay, si no el suelo ('floor' = interior). */
export type TileKind =
  | 'street'
  | 'sidewalk'
  | 'grass'
  | 'alley'
  | 'floor'
  | 'wall'
  | 'window'
  | 'door'
  | 'fence'
  | 'obstacle';

export type CanEnter = (x: number, y: number) => boolean;

export interface Barricade {
  x: number;
  y: number;
  houseId: number;
  /** 1 = intacta, 0 = rota. */
  hp: number;
}

export interface DoorState {
  x: number;
  y: number;
  houseId: number;
  open: boolean;
  /** Quién la abrió (el personaje la cierra al pasar; la que fuerzan los zombies queda abierta). */
  openedBy: 'start' | 'survivor' | 'zombie' | null;
  /** Avance de los zombies empujándola (0–1). */
  progress: number;
  closeTimer: number;
}

export interface WindowState {
  x: number;
  y: number;
  houseId: number;
  broken: boolean;
  progress: number;
}

const OUTDOOR_GROUND: ReadonlySet<GroundKind> = new Set(['street', 'sidewalk', 'grass', 'alley']);
const STRUCTURES: ReadonlySet<string> = new Set(['wall', 'window', 'door', 'fence', 'obstacle']);

/** Grilla ortogonal en coordenadas de tile. (0,0) es la esquina superior del rombo en pantalla. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly ground: GroundKind[];
  private readonly structure: StructureKind[];
  /** Obstáculos que además tapan la vista (autos, contenedores). */
  private readonly opaque: Uint8Array;
  private readonly buildings: Int16Array;
  /** Barricadas activas por índice de tile (solo sobre puertas). */
  readonly barricades = new Map<number, Barricade>();
  readonly doors = new Map<number, DoorState>();
  readonly windows = new Map<number, WindowState>();
  /** Parkour (Cruz): salta vallas y entra por ventanas sin romperlas. */
  parkour = false;

  constructor(width: number, height: number, fill: TileKind) {
    this.width = width;
    this.height = height;
    const n = width * height;
    this.ground = new Array<GroundKind>(n).fill('grass');
    this.structure = new Array<StructureKind>(n).fill('none');
    this.opaque = new Uint8Array(n);
    this.buildings = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) this.setIndex(i, fill);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private idx(x: number, y: number): number {
    if (!this.inBounds(x, y)) throw new RangeError(`Tile fuera de la grilla: (${x}, ${y})`);
    return y * this.width + x;
  }

  get(x: number, y: number): TileKind {
    const i = this.idx(x, y);
    const s = this.structure[i] as StructureKind;
    if (s !== 'none') return s;
    const g = this.ground[i] as GroundKind;
    return g === 'wood' || g === 'tile' ? 'floor' : g;
  }

  groundAt(x: number, y: number): GroundKind {
    return this.ground[this.idx(x, y)] as GroundKind;
  }

  structureAt(x: number, y: number): StructureKind {
    return this.inBounds(x, y) ? (this.structure[this.idx(x, y)] as StructureKind) : 'wall';
  }

  /** Atajo de compatibilidad: estructuras o suelos ('floor' = madera). */
  set(x: number, y: number, kind: TileKind): void {
    this.setIndex(this.idx(x, y), kind);
  }

  private setIndex(i: number, kind: TileKind): void {
    const x = i % this.width;
    const y = (i - x) / this.width;
    if (STRUCTURES.has(kind)) {
      this.structure[i] = kind as StructureKind;
      if (kind === 'door' && !this.doors.has(i)) {
        // Por defecto abiertas (mapas de prueba); el mapa real decide con la semilla.
        this.doors.set(i, {
          x,
          y,
          houseId: this.buildings[i] ?? -1,
          open: true,
          openedBy: 'start',
          progress: 0,
          closeTimer: 0,
        });
      }
      if (kind === 'window' && !this.windows.has(i)) {
        this.windows.set(i, { x, y, houseId: this.buildings[i] ?? -1, broken: false, progress: 0 });
      }
      return;
    }
    this.structure[i] = 'none';
    this.ground[i] = kind === 'floor' ? 'wood' : (kind as GroundKind);
  }

  setGround(x: number, y: number, g: GroundKind): void {
    this.ground[this.idx(x, y)] = g;
  }

  setObstacle(x: number, y: number, opaque: boolean): void {
    const i = this.idx(x, y);
    this.structure[i] = 'obstacle';
    this.opaque[i] = opaque ? 1 : 0;
  }

  door(x: number, y: number): DoorState | undefined {
    return this.inBounds(x, y) ? this.doors.get(y * this.width + x) : undefined;
  }

  window(x: number, y: number): WindowState | undefined {
    return this.inBounds(x, y) ? this.windows.get(y * this.width + x) : undefined;
  }

  /** Edificio al que pertenece el tile (interior, muros y puertas) o -1. */
  buildingAt(x: number, y: number): number {
    if (!this.inBounds(x, y)) return -1;
    return this.buildings[y * this.width + x] ?? -1;
  }

  setBuilding(x: number, y: number, id: number): void {
    const i = y * this.width + x;
    this.buildings[i] = id;
    const d = this.doors.get(i);
    if (d) d.houseId = id;
    const w = this.windows.get(i);
    if (w) w.houseId = id;
  }

  isBlocked(x: number, y: number): boolean {
    return !this.isWalkable(x, y);
  }

  /** Transitable sin habilidades: suelo libre, puertas (el personaje las abre) o ventanas rotas. */
  isWalkable(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const s = this.structure[y * this.width + x];
    return s === 'none' || s === 'door' || (s === 'window' && this.window(x, y)?.broken === true);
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
    const d = this.door(x, y);
    if (d) {
      d.open = false;
      d.openedBy = null;
      d.progress = 0;
    }
    return b;
  }

  removeBarricade(x: number, y: number): void {
    this.barricades.delete(y * this.width + x);
  }

  /** El personaje abre puertas y pasa por sus propias barricadas; con Parkour, vallas y ventanas. */
  readonly survivorCanEnter: CanEnter = (x, y) => {
    if (this.isWalkable(x, y)) return true;
    const s = this.structureAt(x, y);
    return this.parkour && (s === 'fence' || s === 'window');
  };

  /** Los zombies solo pasan por puertas abiertas sin barricada y ventanas rotas. */
  readonly zombieCanEnter: CanEnter = (x, y) => {
    if (!this.inBounds(x, y)) return false;
    const s = this.structure[y * this.width + x];
    if (s === 'none') return true;
    if (s === 'door') return this.door(x, y)?.open === true && !this.isBarricaded(x, y);
    if (s === 'window') return this.window(x, y)?.broken === true;
    return false;
  };

  /** Lo que un zombie puede atacar para abrirse paso: puerta cerrada, barricada, ventana intacta. */
  isZombieBreakable(x: number, y: number): boolean {
    const s = this.structureAt(x, y);
    if (s === 'door') return !this.zombieCanEnter(x, y);
    if (s === 'window') return this.window(x, y)?.broken === false;
    return false;
  }

  /** Tiles que entran en la ruta de un zombie (los rompibles con costo extra). */
  readonly zombiePathable: CanEnter = (x, y) =>
    this.zombieCanEnter(x, y) || this.isZombieBreakable(x, y);

  blocksVision(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    const i = y * this.width + x;
    const s = this.structure[i];
    if (s === 'wall') return true;
    if (s === 'obstacle') return this.opaque[i] === 1;
    if (s === 'door') return this.door(x, y)?.open !== true;
    return false;
  }

  isOutdoor(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = y * this.width + x;
    return this.structure[i] === 'none' && OUTDOOR_GROUND.has(this.ground[i] as GroundKind);
  }

  isInterior(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = y * this.width + x;
    const g = this.ground[i];
    return (
      this.structure[i] === 'none' &&
      (g === 'wood' || g === 'tile') &&
      (this.buildings[i] ?? -1) >= 0
    );
  }
}
