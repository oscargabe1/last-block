import Phaser from 'phaser';
import renderConfig from '../data/render.json';
import { FONT } from '../render/assets';
import { formatClock } from '../render/format';
import { NARRATED_EVENTS, narrate } from '../render/narrator';
import { frameIndex } from '../render/sprites';
import interventionsData from '../data/interventions.json';
import { ITEMS } from '../sim/config';
import {
  MIRACLES,
  miracleBlocker,
  miracleCost,
  POSTURES,
  type MiracleId,
  type PostureId,
} from '../sim/rules/interventions';
import type { ActionId, SimEventMap } from '../sim/events';
import type { GameScene } from './GameScene';

export const HUD_SCENE_KEY = 'Hud';

const ACTION_LABELS: Record<ActionId, string> = {
  explore: 'Explorar',
  loot: 'Saquear',
  shoot: 'Disparar',
  melee: 'Cuerpo a cuerpo',
  flee: 'Huir',
  hide: 'Esconderse',
  barricade: 'Barricar',
  reload: 'Recargar',
  rest: 'Descansar',
  goToSignal: 'Ir a señal',
};
const PAD = 6;
const MIRACLE_ICON: Record<MiracleId, string> = {
  signal: 'signal',
  carAlarm: 'm-carAlarm',
  supplies: 'm-supplies',
  push: 'm-push',
  fog: 'm-fog',
};

interface Button {
  panel: Phaser.GameObjects.NineSlice;
  label: Phaser.GameObjects.BitmapText;
  icon?: Phaser.GameObjects.Image;
}

/**
 * HUD final: timer arriba al centro; retrato, nombre, intención, aguante, munición, postura y
 * puntaje arriba a la izquierda; log narrado a la derecha (Tab). Fuente bitmap propia y marcos
 * 9-slice del arte, a escala entera. Escena paralela para no heredar el zoom de la cámara.
 */
export class HudScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private timerPanel!: Phaser.GameObjects.NineSlice;
  private timer!: Phaser.GameObjects.BitmapText;
  private statusPanel!: Phaser.GameObjects.NineSlice;
  private portrait!: Phaser.GameObjects.Image;
  private name!: Phaser.GameObjects.BitmapText;
  private intentIcon!: Phaser.GameObjects.Image;
  private status!: Phaser.GameObjects.BitmapText;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private logPanel!: Phaser.GameObjects.NineSlice;
  private logText!: Phaser.GameObjects.BitmapText;
  private endText!: Phaser.GameObjects.BitmapText;
  private log: string[] = [];
  private logVisible = true;
  /** Escala entera del HUD (1 en pantallas angostas). */
  private S = 2;
  private postureButtons = new Map<PostureId, Button>();
  private miracleButtons = new Map<MiracleId, Button>();
  private influence!: Phaser.GameObjects.Graphics;
  private influenceLabel!: Phaser.GameObjects.BitmapText;
  private hint!: Phaser.GameObjects.BitmapText;
  private overlay!: Phaser.GameObjects.BitmapText;
  private speedText!: Phaser.GameObjects.BitmapText;
  private arrow!: Phaser.GameObjects.Graphics;

  constructor() {
    super(HUD_SCENE_KEY);
  }

  init(data: { game: GameScene }): void {
    this.gameScene = data.game;
    this.log = [];
  }

  private panel(): Phaser.GameObjects.NineSlice {
    return this.add.nineslice(0, 0, 'ui', 0, 24, 24, 8, 8, 8, 8).setOrigin(0).setScale(this.S);
  }

  private text(size = 1): Phaser.GameObjects.BitmapText {
    return this.add.bitmapText(0, 0, FONT, '', 9 * this.S * size).setTint(0xe2dccb);
  }

  /** Botón de la barra inferior (sirve con mouse y con toque). */
  private button(onPress: () => void, icon?: string): Button {
    const panel = this.panel().setInteractive({ useHandCursor: true });
    panel.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, onPress);
    const label = this.text();
    const img = icon
      ? this.add
          .image(0, 0, 'icons', frameIndex(this, 'icons', `${icon}-0`))
          .setOrigin(0)
          .setScale(this.S)
      : undefined;
    return { panel, label, icon: img };
  }

  create(): void {
    this.S = this.scale.width < 760 ? 1 : 2;
    const world = this.gameScene.world;
    const s = world.survivor;
    this.timerPanel = this.panel();
    this.timer = this.text(1.5).setOrigin(0.5, 0);
    this.statusPanel = this.panel();
    this.portrait = this.add
      .image(0, 0, s.character.id, frameIndex(this, s.character.id, 'idle-down-0'))
      .setOrigin(0)
      .setScale(this.S)
      .setCrop(10, 3, 12, 14);
    this.name = this.text();
    this.intentIcon = this.add.image(0, 0, 'icons', 0).setOrigin(0).setScale(this.S);
    this.status = this.text();
    this.staminaBar = this.add.graphics();
    this.logPanel = this.panel();
    this.logText = this.text();
    this.endText = this.text(2).setOrigin(0.5).setVisible(false).setDropShadow(2, 2, 0x000000, 1);

    for (const type of NARRATED_EVENTS) {
      world.events.on(type, (e: SimEventMap[typeof type]) => {
        const line = narrate(world, type, e);
        if (!line) return;
        this.log.push(`${formatClock(world.timeLeft)} ${line}`);
        if (this.log.length > renderConfig.hud.logLines) this.log.shift();
      });
    }
    // Barra inferior: posturas (1–4) y milagros (Q/E + clic), también tocables.
    for (const id of POSTURES)
      this.postureButtons.set(
        id,
        this.button(() => this.gameScene.setPosture(id)),
      );
    for (const id of MIRACLES) {
      this.miracleButtons.set(
        id,
        this.button(() => this.gameScene.selectMiracle(id), MIRACLE_ICON[id]),
      );
    }
    this.influence = this.add.graphics();
    this.influenceLabel = this.text();
    this.hint = this.text();
    this.overlay = this.text(2).setOrigin(0.5).setDropShadow(2, 2, 0x000000, 1).setVisible(false);
    this.speedText = this.text().setOrigin(0, 0).setTint(0xf3cf6a);
    this.arrow = this.add.graphics();

    this.input.keyboard?.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'TAB', (e: KeyboardEvent) => {
      e.preventDefault();
      this.logVisible = !this.logVisible;
    });
  }

  override update(): void {
    const { width, height } = this.scale;
    const world = this.gameScene.world;
    const s = world.survivor;
    const S = this.S;
    const line = 11 * S;

    // Timer.
    this.timer.setText(formatClock(world.timeLeft));
    const tw = this.timer.width + PAD * 2 * S;
    this.timerPanel
      .setPosition(Math.round(width / 2 - tw / 2), 8)
      .setSize(tw / S, (this.timer.height + PAD * 2 * S) / S);
    this.timer.setPosition(Math.round(width / 2), 8 + PAD * S);
    this.timer.setTint(world.timeLeft <= 30 ? 0xc2453a : 0xe2dccb);

    // Panel de estado.
    const x0 = 8;
    const y0 = 8;
    const inner = x0 + PAD * S;
    this.portrait.setPosition(inner - 10 * S, y0 + PAD * S - 3 * S);
    const tx = inner + 14 * S;
    this.name.setText(s.character.fullName).setPosition(tx, y0 + PAD * S);
    const action = s.ai.current;
    const iconName = action
      ? (renderConfig.intentIconFrames as Record<string, string>)[action]
      : undefined;
    this.intentIcon.setVisible(iconName !== undefined).setPosition(tx, y0 + PAD * S + line);
    if (iconName) this.intentIcon.setFrame(frameIndex(this, 'icons', `${iconName}-0`));
    const ammo =
      s.firearms.map((f) => `${f.def.name} ${f.mag}/${f.reserve}`).join('  ') ||
      'sin armas de fuego';
    const inv = Object.entries(s.inventory)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${ITEMS.find((i) => i.id === k)?.name ?? k} ×${n}`)
      .join('  ');
    const lines = [
      `${action ? ACTION_LABELS[action] : '—'}${s.ai.panic ? ' (pánico)' : ''}${s.woundTimer > 0 ? ' · herido' : ''}`,
      'Aguante',
      ammo,
      inv || ' ',
      `Postura: ${world.interventions.posture ? interventionsData.postures[world.interventions.posture].name : '—'}`,
      `Puntos ${world.score.raw}  ×${world.score.streak.toFixed(1)}`,
    ];
    this.status
      .setText(lines.join('\n'))
      .setPosition(tx + 14 * S, y0 + PAD * S + line)
      .setLineSpacing(2 * S);
    // Barra de aguante (en la segunda línea).
    const by = y0 + PAD * S + line + this.status.height / lines.length + 2 * S;
    const bx = tx + 14 * S + 44 * S;
    const bw = 60 * S;
    this.staminaBar.clear();
    this.staminaBar.fillStyle(0x14161a).fillRect(bx, by, bw, 5 * S);
    this.staminaBar
      .fillStyle(s.stamina < 0.25 ? 0xc2453a : 0xf3cf6a)
      .fillRect(bx + S, by + S, (bw - 2 * S) * s.stamina, 3 * S);
    const pw =
      Math.max(this.name.x + this.name.width, this.status.x + this.status.width, bx + bw) -
      x0 +
      PAD * S;
    const ph = this.status.y + this.status.height - y0 + PAD * S;
    this.statusPanel.setPosition(x0, y0).setSize(pw / S, ph / S);

    // Log narrado (Tab).
    const showLog = this.logVisible && this.log.length > 0;
    this.logText
      .setVisible(showLog)
      .setText(this.log.join('\n'))
      .setLineSpacing(2 * S)
      .setMaxWidth(Math.min(340 * S, width / 2));
    const lw = this.logText.width + PAD * 2 * S;
    const lh = this.logText.height + PAD * 2 * S;
    this.logPanel
      .setVisible(showLog)
      .setPosition(width - 8 - lw, 8)
      .setSize(lw / S, lh / S);
    this.logText.setPosition(width - 8 - lw + PAD * S, 8 + PAD * S);

    this.speedText
      .setText(this.gameScene.speed === 2 ? '×2' : '')
      .setPosition(this.timerPanel.x + this.timerPanel.width * S + 4 * S, 8 + PAD * S);
    this.updateBar(width, height);
    this.updateArrow(width, height);
    this.overlay
      .setVisible(this.gameScene.paused)
      .setText('PAUSA\nP para continuar')
      .setCenterAlign()
      .setPosition(Math.round(width / 2), Math.round(height / 2));

    // Fin de partida (los resultados aparecen después).
    const o = world.outcome;
    if (o && !this.endText.visible) {
      this.endText
        .setText(
          o.result === 'survived'
            ? `${s.character.name} sobrevivió`
            : `${s.character.name} murió en el ${formatClock(o.time)}`,
        )
        .setTint(o.result === 'survived' ? 0x9cc47f : 0xc2453a)
        .setVisible(true);
    }
    this.endText.setPosition(Math.round(width / 2), Math.round(height / 2));
  }

  /** Barra inferior: posturas con cooldown, Influencia y milagros con costo. */
  private updateBar(width: number, height: number): void {
    const S = this.S;
    const world = this.gameScene.world;
    const st = world.interventions;
    const h = 22 * S;
    const y = height - h - 8;
    let x = 8;
    for (const id of POSTURES) {
      const b = this.postureButtons.get(id)!;
      const def = interventionsData.postures[id];
      const active = st.posture === id;
      const cd = st.postureCooldown > 0 && !active ? ` ${Math.ceil(st.postureCooldown)}s` : '';
      b.label.setText(`${def.key} ${def.name}${cd}`).setPosition(x + PAD * S, y + 7 * S);
      const w = b.label.width + PAD * 2 * S;
      b.panel
        .setPosition(x, y)
        .setSize(w / S, h / S)
        .setTint(active ? 0x9cc47f : 0xffffff);
      b.panel.setAlpha(st.postureCooldown > 0 && !active ? 0.55 : 1);
      x += w + 4 * S;
    }
    // Influencia (puntos).
    x += 8 * S;
    this.influenceLabel.setText('Influencia').setPosition(x, y - 2 * S);
    this.influence.clear();
    const max = interventionsData.influence.max;
    for (let i = 0; i < max; i++) {
      const cx = x + i * 9 * S;
      this.influence.fillStyle(0x14161a).fillRect(cx, y + 9 * S, 7 * S, 7 * S);
      if (i < st.influence)
        this.influence.fillStyle(0xf3cf6a).fillRect(cx + S, y + 10 * S, 5 * S, 5 * S);
    }
    x += Math.max(max * 9 * S, this.influenceLabel.width) + 8 * S;
    // Milagros.
    for (const id of MIRACLES) {
      const b = this.miracleButtons.get(id)!;
      const def = interventionsData.miracles[id];
      const selected = this.gameScene.selectedMiracle === id;
      b.icon?.setPosition(x + PAD * S - 2 * S, y + 5 * S);
      b.label
        .setText(`${def.name} ${miracleCost(id)}`)
        .setPosition(x + PAD * S + 12 * S, y + 7 * S);
      const w = b.label.width + PAD * 2 * S + 12 * S;
      const usable = st.influence >= miracleCost(id);
      b.panel
        .setPosition(x, y)
        .setSize(w / S, h / S)
        .setTint(selected ? 0xf3cf6a : 0xffffff)
        .setAlpha(usable ? 1 : 0.5);
      x += w + 4 * S;
    }
    // Ayuda del milagro elegido.
    const sel = this.gameScene.selectedMiracle;
    const block = miracleBlocker(
      world,
      sel,
      this.gameScene.needsTarget(sel) ? { x: -99, y: -99 } : undefined,
    );
    const how = this.gameScene.needsTarget(sel)
      ? 'clic en el mapa'
      : 'clic en el mapa o de nuevo en el botón';
    this.hint
      .setText(
        `Q/E elegir milagro · ${how}${block && block !== 'elige un punto' && block !== 'elige un auto' ? ` (${block})` : ''} · P pausa · F velocidad`,
      )
      .setPosition(8, y - 12 * S)
      .setVisible(width > 500);
  }

  /** Flecha en el borde de la pantalla que apunta al personaje cuando sale de cuadro. */
  private updateArrow(width: number, height: number): void {
    const g = this.arrow.clear();
    const cam = this.gameScene.cameras.main;
    const p = this.gameScene.survivorScreenPos;
    const sx = (p.x - cam.worldView.x) * cam.zoom;
    const sy = (p.y - cam.worldView.y) * cam.zoom;
    const m = 24;
    if (sx >= 0 && sx <= width && sy >= 0 && sy <= height) return;
    const cx = width / 2;
    const cy = height / 2;
    const ang = Math.atan2(sy - cy, sx - cx);
    const t = Math.min(
      Math.abs((width / 2 - m) / (Math.cos(ang) || 1e-6)),
      Math.abs((height / 2 - m) / (Math.sin(ang) || 1e-6)),
    );
    const ax = cx + Math.cos(ang) * t;
    const ay = cy + Math.sin(ang) * t;
    const r = 10 * this.S;
    const pt = (a: number, d: number) =>
      new Phaser.Math.Vector2(ax + Math.cos(a) * d, ay + Math.sin(a) * d);
    g.fillStyle(0x000000, 0.6).fillCircle(ax, ay, r * 1.2);
    g.fillStyle(0xf3cf6a).fillPoints(
      [pt(ang, r), pt(ang + 2.5, r * 0.8), pt(ang - 2.5, r * 0.8)],
      true,
    );
  }
}
