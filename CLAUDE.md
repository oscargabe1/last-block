# Last Block

God sim de supervivencia zombie en pixel art isométrico. El jugador **prepara** a un personaje (arquetipo, rasgos, equipo, directivas) y luego lo **observa** sobrevivir 5 minutos de noche en una cuadra de ciudad. No se controla al personaje: una IA decide por él. El jugador solo cambia posturas y usa "milagros" limitados.

- Spec completa: `docs/spec.md` (fuente de verdad del diseño).
- Plan de trabajo: `docs/roadmap.md` (milestones M0–M4 con su gate y, al final de cada uno, **notas con las decisiones tomadas y los valores inventados**: léelas antes de tocar un sistema).
- Hoja de estilo del arte actual: `art-src/STYLE.md`.
- Próximo trabajo: **nueva dirección de arte v1** en `docs/arte/` (ver "Estado y siguiente paso").
- Referencias visuales originales: `References/` (solo lectura, ignorada por git).

## Estado y siguiente paso

- **M0–M4 terminados: el MVP es jugable** de principio a fin (selección → partida de 5:00 → resultados), con arte propio, sonido, posturas, milagros, controles táctiles y workflow de GitHub Pages.
- **Siguiente:** cambiar arte y diseño visual según `docs/arte/prompt-claude-code-arte.md`. Ese prompt cambia la escala de render (×2 fija), los personajes (32×48), el mapa (cuadra densa de 8–12 edificios), la luz (oscuridad multiplicativa azul, ventanas emisivas, niebla, viñeta) y la pantalla de selección («Alineación»). `docs/arte/generadores/*.py` y `docs/arte/maquetas/*.png` son la **referencia** de colores, proporciones y luz: no se copian tal cual; el arte del juego se sigue definiendo como matrices en `art-src/`. El prompt pide detenerse tras hacer a Kane (4 direcciones + caminar) para revisar el estilo.
- Al aplicar la nueva dirección hay choques con lo actual que conviene resolver o preguntar: la paleta fija de 32 colores (`art-src/palette.json`) no incluye varios colores nuevos; los personajes hoy son de 32×32 con pies en la fila 30; el zoom hoy es 1×/2×/3×; el mapa sale de un layout de texto de 48×48; la UI de menús es HTML.
- Pendiente de diseño abierto: ¿récord local de puntaje por personaje (localStorage)?

## Stack

- Phaser 4 (4.3) + TypeScript (strict) + Vite. Vitest para tests, ESLint + Prettier para estilo. `tsx` para correr los scripts.
- Referencia de API de Phaser: `node_modules/phaser/skills/` (skills oficiales). Consúltala antes de adivinar una API; Phaser 4 cambió cosas respecto a Phaser 3.

## Comandos

- `npm run dev` — servidor de desarrollo (el usuario suele tener uno corriendo en el puerto 5174; Vite bloquea un segundo servidor del mismo proyecto: usa ese).
- `npm run build` — build de producción en `dist/` (base relativa `./`).
- `npm run test` — Vitest · `npm run lint` — ESLint + Prettier check (`npm run format` para arreglar).
- `npm run sprites` — `art-src/**/*.sprite` y `art-src/font/*.font` → PNG + JSON/XML en `public/assets/sprites/` (`-- --preview <dir>` genera vistas ×4).
- `npm run map` — `art-src/maps/block01.txt` → mapa de Tiled `public/assets/maps/block01.json` (requiere haber corrido `sprites`).
- `npm run sfx` — `art-src/sfx/sounds.json` → WAV en `public/assets/audio/sfx/`.
- `npm run assets` — los tres anteriores en orden. Los generados en `public/assets/` se versionan.

## Arquitectura (reglas firmes)

1. `src/sim/` es lógica pura: **nunca** importa `phaser` ni toca el DOM (ESLint lo impide, igual que `Math.random` en `src/sim/`).
2. La simulación avanza con paso fijo (20 Hz) y un RNG con semilla (`src/sim/rng.ts`). Misma semilla + misma configuración + mismos comandos en el mismo tick = misma partida (hay tests).
3. `src/render/` y `src/scenes/` solo leen el estado, lo dibujan y envían input. El input del jugador entra a la simulación como **comandos** (`world.command(...)`) que se aplican al inicio del siguiente tick.
4. La simulación emite eventos (`src/sim/events.ts`) para el log, los sonidos y el puntaje; el render se suscribe.
5. Todo valor de balance vive en `src/data/*.json`. Nada de números mágicos en la lógica.
6. Coordenadas: la simulación usa coordenadas de tile (los enteros son el centro del tile) en una grilla ortogonal; la conversión a pantalla isométrica 2:1 (tile 64×32) ocurre solo en `src/render/iso.ts`. Profundidad: `depth = x + y` (+ offset).

## Mapa del código

- `src/sim/World.ts` — estado y `step()` (orden: intervenciones → IA del personaje → zombies → obstáculos → contactos → refugio → oleadas → racha → timer).
- `src/sim/config.ts` — `MatchConfig` (personaje, rasgos 2+1, equipo, directivas, densidad, munición escasa) y catálogos.
- `src/sim/grid/` — `Grid` (suelo + estructura: muro, ventana, puerta, valla, obstáculo; puertas/ventanas/barricadas con estado; `survivorCanEnter` / `zombieCanEnter`), A*, línea de visión. `testMap.ts` es solo para tests.
- `src/sim/map/tiledMap.ts` — parser puro del JSON de Tiled → `GameMap` + `MapVisual` (frames para el render).
- `src/sim/survivor/ai/` — Utility AI: `context` (percibir), `actions` (las 10 acciones: puntuar + ejecutar), `weights` (directivas, stats, rasgos, postura), `UtilityAi` (elegir con histéresis 0.1).
- `src/sim/zombies/` — máquina de estados, percepción (cono, luces, niebla), spawner.
- `src/sim/rules/` — forcejeo, combate, ruido, loot, barricadas, puertas/ventanas (`obstacles`), refugio, puntaje, objetos lanzables, intervenciones (posturas, milagros, Influencia), variaciones por semilla, resumen de resultados.
- `src/render/` — `MapRenderer` (mapa, techos y muros frontales que se desvanecen), `EntityRenderer` (sprites animados, siluetas, cadáveres), `Lighting` (oscuridad), `SoundFx`, `narrator` (log), `sprites`/`assets` (carga de sheets).
- `src/scenes/` — Boot → Select → Game (+ Hud y Debug en paralelo) → Results. `src/ui/` — pantallas HTML de selección y resultados.
- `src/debug/` — overlay F3: conos de visión, rutas A*, estado de zombies, ruidos y el puntaje de cada acción de la IA en vivo.
- `scripts/` — `build-sprites.ts` (+ `sprites/format.ts`, `png.ts`, `font.ts`), `build-map.ts`, `build-sfx.ts` (+ `sfx/synth.ts`). Sin dependencias de imágenes: el PNG y el WAV se codifican a mano.

## Pipeline de arte actual

- Paleta fija de 32 colores (`art-src/palette.json`), un carácter por color, `.` transparente. Cada `.sprite` es texto: `sprite <nombre> <w>x<h>`, `anim <nombre> <frames> <fps>`, `frame <anim> <i>` y una fila por línea. Cada frame es la matriz completa.
- Personajes y zombie: 32×32, pies en la fila 30, dos vistas dibujadas (`down` = de frente, `up` = de espaldas) y las otras diagonales con espejo. Animaciones: idle, walk, run, shoot, melee, grapple, die (zombie: idle, walk, lunge, grapple, die).
- Tiles: pisos 64×32; muros 64×80 (1 piso) y 64×128 (2 pisos) por material y variante (ventana, ventana rota, puerta cerrada/abierta/barricada, cara L o R); objetos 128×112 con ancla (64, 88).
- Las matrices iniciales se generaron con scripts temporales que no están en el repo: la fuente de verdad es el texto en `art-src/`.
- Fuente bitmap propia 5×7 (`art-src/font/pixel.font`, `0` = píxel encendido) para el HUD del canvas; las pantallas HTML usan fuente monoespaciada.

## Trampas conocidas

- Teclas: usar eventos `KEY_DOWN + 'X'`, no `JustDown` (se pierden pulsaciones más cortas que un frame).
- Oscuridad (`Lighting.ts`): RenderTexture que cubre la vista; las luces se "borran" con `stamp` de gradientes radiales (blend ERASE). Rotar texturas o `erase(graphics)` dentro del RenderTexture no se comportó como se esperaba: la linterna es una cadena de gradientes radiales a lo largo de la dirección.
- `Graphics.slice` dibujó el arco complementario; usar polígonos (`fillPoints`).
- En desarrollo, `window.__lastBlock` expone el `Phaser.Game` para depurar desde la consola (no va en el build).
- Los mapas de prueba (`asciiMap`, `openMap` en `tests/sim/helpers.ts`) también reciben las variaciones por semilla: los tests que dependen de una puerta o ventana fijan su estado después de crear el mundo.

## Forma de trabajar

- El usuario trabaja **una sección a la vez**: Claude implementa, verifica (tests, lint, build y el juego en el navegador) y explica cómo revisarlo; **el usuario hace los commits y el push**. No hagas commits.
- Antes de cada feature, lee la sección relevante de `docs/spec.md` y las notas del roadmap. Si algo no está definido o se contradice, pregunta en vez de inventar; si inventas un valor, ponlo en `src/data/` y anótalo en el roadmap.
- Toda regla nueva de `src/sim/` trae al menos un test en `tests/sim/`.
- Mantén el overlay de debug (F3) al día: es la herramienta principal para balancear.
- Arte: matrices indexadas en `art-src/` convertidas por los scripts, escalado entero y `pixelArt: true`.
- Al terminar: `npm run test` y `npm run lint` deben pasar; marca las tareas en `docs/roadmap.md` y resume lo pendiente.

## Idioma

Código, nombres de archivos e identificadores en inglés. Textos visibles del juego, comentarios de diseño y docs en español.
