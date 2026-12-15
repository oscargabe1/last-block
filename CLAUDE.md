# Last Block

God sim de supervivencia zombie en pixel art isométrico. El jugador **prepara** a un personaje (arquetipo, rasgos, equipo, directivas) y luego lo **observa** sobrevivir 5 minutos de noche en una cuadra de ciudad. No se controla al personaje: una IA decide por él. El jugador solo cambia posturas y usa "milagros" limitados.

- Spec completa: `docs/spec.md` (fuente de verdad del diseño).
- Plan de trabajo: `docs/roadmap.md` (milestones M0–M4, cada uno con su gate).
- Referencias visuales y música: `References/` (solo lectura; no copiar assets de ahí al juego salvo la música).

## Stack

- Phaser 4 (última 4.x) + TypeScript (strict) + Vite.
- Vitest para tests, ESLint + Prettier para estilo.
- Mapas en Tiled (isométrico, exportado a JSON) desde M3; antes, mapa generado en código.
- Referencia de API de Phaser: la carpeta `node_modules/phaser/skills/` (skills oficiales para agentes). Consúltala antes de adivinar una API; Phaser 4 cambió cosas respecto a Phaser 3.

## Comandos

- `npm run dev` — servidor de desarrollo
- `npm run build` — build de producción
- `npm run test` — Vitest
- `npm run lint` — ESLint + Prettier check

## Arquitectura (reglas firmes)

1. `src/sim/` es lógica pura: **nunca** importa `phaser` ni toca el DOM. Contiene el mundo, la IA del personaje, los zombies y las reglas.
2. La simulación avanza con paso fijo (20 Hz) y un RNG con semilla. Misma semilla + misma configuración = misma partida. No usar `Math.random()` en `src/sim/`.
3. `src/render/` y `src/scenes/` solo leen el estado de la simulación, lo dibujan y envían input (posturas, milagros, cámara). Nunca deciden reglas.
4. La simulación emite eventos (`src/sim/events.ts`) para el log, los sonidos y el puntaje; el render se suscribe.
5. Todo valor de balance (stats, tiempos, radios, puntos, costos) vive en `src/data/*.json`, tipado. Nada de números mágicos en la lógica.
6. Coordenadas: la simulación trabaja en coordenadas de tile (x, y) en una grilla ortogonal; la conversión a pantalla isométrica 2:1 (tile 64×32) ocurre solo en `src/render/`. Profundidad: `depth = x + y` (+ offset por altura).

## Forma de trabajar

- Antes de cada feature, lee la sección relevante de `docs/spec.md`. Si algo no está definido o se contradice, pregunta en vez de inventar.
- Trabaja un milestone a la vez según `docs/roadmap.md`; no adelantes features de milestones futuros.
- Toda regla nueva de `src/sim/` trae al menos un test en `tests/sim/`.
- Mantén el overlay de debug (F3) al día: conos de visión, rutas A*, estado de cada zombie y los puntajes de cada acción de la IA. Es la herramienta principal para balancear.
- Arte: hasta M3 usa placeholders geométricos (rombos de piso, cubos para muros, cápsulas de color para personajes). Pixel art final: sprites definidos como matrices indexadas en `art-src/` y convertidos a PNG con `scripts/build-sprites.ts`, escalado entero y `pixelArt: true` (sin suavizado).
- Al terminar una tarea: `npm run test` y `npm run lint` deben pasar. Commits pequeños con mensajes claros, en español o inglés pero consistentes.
- Al cerrar un milestone, marca sus tareas en `docs/roadmap.md` y resume lo que quedó pendiente.

## Idioma

Código, nombres de archivos e identificadores en inglés. Textos visibles del juego, comentarios de diseño y docs en español.
