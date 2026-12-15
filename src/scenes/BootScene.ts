import Phaser from 'phaser';
import audioConfig from '../data/audio.json';
import { createPlaceholderTextures } from '../render/placeholders';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.audio(audioConfig.musicKey, audioConfig.musicPath);
  }

  create(): void {
    createPlaceholderTextures(this);
    this.scene.start('Game');
  }
}
