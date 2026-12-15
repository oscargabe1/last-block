import Phaser from 'phaser';
import { DebugScene } from './debug/DebugScene';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { ResultsScene } from './scenes/ResultsScene';
import { SelectScene } from './scenes/SelectScene';
import { StylePreviewScene } from './scenes/StylePreviewScene';
import './ui/styles.css';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  pixelArt: true,
  backgroundColor: '#0b0d10',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  // ?preview=style abre la validación de estilo de M3 en lugar del juego.
  scene:
    new URLSearchParams(window.location.search).get('preview') === 'style'
      ? [StylePreviewScene]
      : [BootScene, SelectScene, GameScene, HudScene, DebugScene, ResultsScene],
});
