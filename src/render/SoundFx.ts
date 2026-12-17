import Phaser from 'phaser';
import audioConfig from '../data/audio.json';
import interventionsData from '../data/interventions.json';
import { dist, type Vec } from '../sim/math';
import type { World } from '../sim/World';
import type { SfxKey } from './assets';
import { tileToScreen } from './iso';

const A = audioConfig;
const WEAPON_SFX: Record<string, SfxKey> = {
  pistol: 'pistol',
  compactPistol: 'pistol',
  silencedPistols: 'silenced',
  assaultRifle: 'rifle',
  shotgun: 'shotgun',
};

/**
 * Efectos de sonido de la partida: escucha los eventos de la simulación y los reproduce con
 * volumen según la distancia al personaje y paneo según la posición en pantalla.
 */
export class SoundFx {
  private lastMoan = -Infinity;
  private moanToggle = false;
  private time = 0;
  private alarms: Phaser.Sound.BaseSound[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
  ) {
    const ev = world.events;
    const at = (p: Vec | null | undefined) => p ?? world.survivor.pos;
    ev.on('shotFired', (e) => this.play(WEAPON_SFX[e.weapon] ?? 'pistol', at(null)));
    ev.on('meleeHit', () => this.play('melee', at(null)));
    ev.on('noise', (n) => {
      if (n.kind !== 'moan' || this.time - this.lastMoan < A.moanMinIntervalSeconds) return;
      this.lastMoan = this.time;
      this.moanToggle = !this.moanToggle;
      this.play(this.moanToggle ? 'moan' : 'moan2', n.pos, 0.7);
    });
    ev.on('grappleStarted', () => this.play('grapple', at(null)));
    ev.on('doorOpened', (e) => this.play(e.by === 'zombie' ? 'doorBang' : 'doorOpen', e.pos));
    ev.on('windowBroken', (e) => this.play('windowBreak', e.pos));
    ev.on('barricadeBuilt', (e) => this.play('hammer', e.pos));
    ev.on('barricadeBroken', (e) => this.play('doorBang', e.pos));
    ev.on('lootCollected', () => this.play('pickup', at(null), 0.6));
    ev.on('radioCalled', () => this.play('miracle', at(null), 0.6));
    ev.on('postureChanged', () => this.play('click', at(null), 0.8, false));
    ev.on('miracleCast', (e) => {
      this.play('miracle', at(null), 0.8, false);
      if (e.miracle === 'carAlarm' && e.pos) this.startAlarm(e.pos);
    });
    ev.on('survivorDied', () => this.play('death', at(null), 1, false));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stopAll());
  }

  update(deltaMs: number): void {
    this.time += deltaMs / 1000;
  }

  /** Volumen por distancia al personaje y paneo por posición en pantalla. */
  private play(key: SfxKey, pos: Vec, gain = 1, spatial = true): void {
    const d = spatial ? dist(pos, this.world.survivor.pos) : 0;
    const vol = A.sfxVolume * gain * Math.max(0, 1 - d / A.sfxMaxDistance);
    if (vol <= 0.01) return;
    const cam = this.scene.cameras.main;
    const sp = tileToScreen(pos.x, pos.y);
    const pan = spatial
      ? Phaser.Math.Clamp((sp.x - cam.midPoint.x) / (cam.worldView.width / 2 || 1), -1, 1)
      : 0;
    this.scene.sound.play(`sfx-${key}`, { volume: vol, pan, rate: 0.95 + Math.random() * 0.1 });
  }

  private startAlarm(pos: Vec): void {
    const d = dist(pos, this.world.survivor.pos);
    const vol = A.sfxVolume * 0.7 * Math.max(0.15, 1 - d / A.sfxMaxDistance);
    const s = this.scene.sound.add('sfx-carAlarm', { loop: true, volume: vol });
    s.play();
    this.alarms.push(s);
    this.scene.time.delayedCall(interventionsData.miracles.carAlarm.durationSeconds * 1000, () => {
      s.stop();
      s.destroy();
      this.alarms = this.alarms.filter((x) => x !== s);
    });
  }

  /** Pausa (o reanuda) las alarmas con la partida. */
  setPaused(paused: boolean): void {
    for (const a of this.alarms) {
      if (paused) a.pause();
      else a.resume();
    }
  }

  private stopAll(): void {
    for (const a of this.alarms) a.destroy();
    this.alarms = [];
  }
}
