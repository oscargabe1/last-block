import Phaser from 'phaser';
import cameraConfig from '../data/camera.json';

type Bounds = { x: number; y: number; width: number; height: number };

/**
 * Cámara libre: WASD con aceleración suave (velocidad en píxeles de pantalla, así se siente
 * igual en cualquier zoom), límites del mapa y zoom con la rueda en pasos enteros.
 */
export class CameraController {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly keys: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private readonly velocity = new Phaser.Math.Vector2(0, 0);
  private zoomIndex: number;

  constructor(scene: Phaser.Scene, bounds: Bounds) {
    this.cam = scene.cameras.main;
    const pad = cameraConfig.boundsPadding;
    this.cam.setBounds(
      bounds.x - pad,
      bounds.y - pad,
      bounds.width + pad * 2,
      bounds.height + pad * 2,
    );

    const keyboard = scene.input.keyboard;
    if (!keyboard) throw new Error('Se requiere teclado para la cámara.');
    this.keys = keyboard.addKeys('W,A,S,D') as CameraController['keys'];

    const levels = cameraConfig.zoomLevels;
    this.zoomIndex = Math.max(0, levels.indexOf(cameraConfig.initialZoom));
    this.applyZoom();

    scene.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        if (dy !== 0) this.zoomStep(dy < 0 ? 1 : -1);
      },
    );
  }

  /** Zoom en pasos enteros (1×, 2×, 3×). */
  zoomStep(dir: 1 | -1): void {
    this.zoomIndex = Phaser.Math.Clamp(this.zoomIndex + dir, 0, cameraConfig.zoomLevels.length - 1);
    this.applyZoom();
  }

  /** Arrastre (táctil o mouse): mueve la cámara en píxeles de pantalla. */
  panBy(dxScreen: number, dyScreen: number): void {
    this.velocity.set(0, 0);
    const x = this.cam.clampX(this.cam.scrollX - dxScreen / this.cam.zoom);
    const y = this.cam.clampY(this.cam.scrollY - dyScreen / this.cam.zoom);
    this.cam.setScroll(x, y);
  }

  get zoom(): number {
    return this.cam.zoom;
  }

  centerOn(x: number, y: number): void {
    this.cam.centerOn(x, y);
  }

  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    const input = new Phaser.Math.Vector2(
      (this.keys.D.isDown ? 1 : 0) - (this.keys.A.isDown ? 1 : 0),
      (this.keys.S.isDown ? 1 : 0) - (this.keys.W.isDown ? 1 : 0),
    );

    if (input.lengthSq() > 0) {
      input.normalize();
      this.velocity.x += input.x * cameraConfig.acceleration * dt;
      this.velocity.y += input.y * cameraConfig.acceleration * dt;
      // Frenar más rápido en el eje que no se está pulsando (o que va en sentido contrario).
      if (input.x === 0)
        this.velocity.x = approachZero(this.velocity.x, cameraConfig.deceleration * dt);
      if (input.y === 0)
        this.velocity.y = approachZero(this.velocity.y, cameraConfig.deceleration * dt);
      if (this.velocity.length() > cameraConfig.maxSpeed)
        this.velocity.setLength(cameraConfig.maxSpeed);
    } else {
      const speed = this.velocity.length();
      const next = Math.max(0, speed - cameraConfig.deceleration * dt);
      if (next === 0) this.velocity.set(0, 0);
      else this.velocity.setLength(next);
    }

    if (this.velocity.x === 0 && this.velocity.y === 0) return;

    const wantX = this.cam.scrollX + (this.velocity.x * dt) / this.cam.zoom;
    const wantY = this.cam.scrollY + (this.velocity.y * dt) / this.cam.zoom;
    const x = this.cam.clampX(wantX);
    const y = this.cam.clampY(wantY);
    // Al chocar con el límite del mapa, anular la velocidad de ese eje (sin rebote).
    if (x !== wantX) this.velocity.x = 0;
    if (y !== wantY) this.velocity.y = 0;
    this.cam.setScroll(x, y);
  }

  private applyZoom(): void {
    const level = cameraConfig.zoomLevels[this.zoomIndex] ?? 1;
    this.cam.setZoom(level);
  }
}

function approachZero(v: number, amount: number): number {
  if (v > 0) return Math.max(0, v - amount);
  if (v < 0) return Math.min(0, v + amount);
  return 0;
}
