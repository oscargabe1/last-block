import Phaser from 'phaser';
import audioConfig from '../data/audio.json';
import { FONT, MAP_KEY, MAP_PATH, SFX, SHEETS } from '../render/assets';
import { createLightTextures } from '../render/Lighting';
import { createSheetAnims, preloadSheets } from '../render/sprites';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // La música pesa ~7 MB: mostrar progreso mientras carga.
    const { width, height } = this.scale;
    const label = this.add
      .text(width / 2, height / 2, 'Cargando… 0%', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#9a968c',
      })
      .setOrigin(0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) =>
      label.setText(`Cargando… ${Math.round(p * 100)}%`),
    );
    this.load.audio(audioConfig.musicKey, audioConfig.musicPath);
    this.load.json(MAP_KEY, MAP_PATH);
    this.load.bitmapFont(FONT, `assets/sprites/${FONT}.png`, `assets/sprites/${FONT}.xml`);
    preloadSheets(this, SHEETS);
    for (const k of SFX) this.load.audio(`sfx-${k}`, `assets/audio/sfx/${k}.wav`);
  }

  create(): void {
    createSheetAnims(this, SHEETS);
    createLightTextures(this);
    this.scene.start('Select');
  }
}
