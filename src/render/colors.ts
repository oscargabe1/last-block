import Phaser from 'phaser';

export const hex = (c: string): number => Phaser.Display.Color.HexStringToColor(c).color;
