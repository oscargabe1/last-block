/**
 * Acumulador de paso fijo: convierte el delta variable de cada frame en N ticks de simulación
 * y una fracción `alpha` (0–1) para interpolar el dibujo entre el tick anterior y el actual.
 * Sin Phaser, para poder testearlo.
 */
export class FixedStepper {
  private acc = 0;

  constructor(
    private readonly dtSeconds: number,
    private readonly maxStepsPerFrame: number,
  ) {}

  /** Devuelve cuántos ticks correr este frame. */
  advance(deltaMs: number, speed = 1): number {
    this.acc += (deltaMs / 1000) * speed;
    let steps = Math.floor(this.acc / this.dtSeconds + 1e-9);
    if (steps > this.maxStepsPerFrame) {
      // Evita la "espiral de la muerte" tras una pausa larga del navegador.
      steps = this.maxStepsPerFrame;
      this.acc = 0;
    } else {
      this.acc -= steps * this.dtSeconds;
    }
    return steps;
  }

  get alpha(): number {
    return Math.min(1, Math.max(0, this.acc / this.dtSeconds));
  }

  reset(): void {
    this.acc = 0;
  }
}
