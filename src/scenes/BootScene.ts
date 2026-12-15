import Phaser from 'phaser';
import { createPlaceholderTextures } from '../render/placeholders';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createPlaceholderTextures(this);
    this.scene.start('Game');
  }
}
