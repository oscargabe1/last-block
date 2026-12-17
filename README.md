# Last Block

God sim de supervivencia zombie en pixel art isométrico. Prepara a un superviviente (personaje, rasgos, equipo y directivas) y obsérvalo sobrevivir 5 minutos de noche en una cuadra. No lo controlas: solo cambias su postura y usas milagros limitados.

- Diseño: [`docs/spec.md`](docs/spec.md) · Plan: [`docs/roadmap.md`](docs/roadmap.md) · Arte: [`art-src/STYLE.md`](art-src/STYLE.md)

## Jugar

```bash
npm install
npm run dev      # servidor de desarrollo
```

| Control | Acción |
| --- | --- |
| W A S D / arrastrar | Mover la cámara |
| Rueda / pellizcar | Zoom 1× · 2× · 3× |
| Espacio / doble toque | Centrar en el personaje (mantener = seguirlo) |
| 1–4 | Postura: Sigilo, Combate, Huir, Refugio (cooldown 10 s) |
| Q / E · clic en la barra | Elegir milagro |
| Clic / toque en el mapa | Usar el milagro elegido (Señal, Alarma de auto en un auto…) |
| P o Esc | Pausa |
| F | Velocidad 1× / 2× |
| Tab | Mostrar u ocultar el log |
| F3 | Overlay de debug (visión, rutas, puntajes de la IA) |

## Desarrollo

```bash
npm run test     # Vitest
npm run lint     # ESLint + Prettier
npm run build    # build de producción en dist/
npm run assets   # regenera sprites, fuente, mapa de Tiled y sonidos desde art-src/
```

La simulación (`src/sim/`) es TypeScript puro, determinista (paso fijo de 20 Hz y RNG con semilla) y sin Phaser; el render (`src/render/`, `src/scenes/`) solo la dibuja. Los valores de balance están en `src/data/`.

## Publicación

`.github/workflows/deploy.yml` construye y publica en GitHub Pages en cada push a `main` (activar una vez en Settings → Pages → Source: GitHub Actions).
