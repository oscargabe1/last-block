import Phaser from 'phaser';
import { DebugScene } from './debug/DebugScene';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { ResultsScene } from './scenes/ResultsScene';
import { SelectScene } from './scenes/SelectScene';
import './ui/styles.css';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  pixelArt: true,
  backgroundColor: '#0b0d10',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [BootScene, SelectScene, GameScene, HudScene, DebugScene, ResultsScene],
});

// Solo en desarrollo: acceso desde la consola para depurar (window.__lastBlock.scene.getScene('Game')).
if (import.meta.env.DEV) (window as unknown as { __lastBlock: Phaser.Game }).__lastBlock = game;
