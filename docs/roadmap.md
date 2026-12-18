# Last Block — Roadmap

Cinco milestones, de la base técnica al MVP. Hasta M3 todo usa placeholders: primero se valida que observar al personaje sea divertido, después se invierte en arte. No se avanza al siguiente milestone hasta cumplir su gate.

Cada milestone incluye un prompt listo para pegar en Claude Code.

---

## M0 · Base técnica

- [x] Proyecto Vite + TypeScript (strict) + Phaser 4, con `npm run dev/build/test/lint`.
- [x] ESLint + Prettier + Vitest configurados; un test de ejemplo pasa.
- [x] Estructura de carpetas de `docs/spec.md` (sección "Arquitectura y estructura del proyecto"), con archivos vacíos o mínimos donde haga falta.
- [x] `.gitignore` y repo git inicializado.
- [x] Copiar `References/LastBlockBackgroundMusic.mp3` a `public/assets/audio/last-block-theme.mp3` (ya estaba en `public/assets/audio/`; solo se renombró).
- [x] Escena con un mapa isométrico de prueba de 48×48 tiles generado en código (rombos de calle, banqueta y 4 bloques de "casa" como cubos).
- [x] Cámara: WASD con aceleración suave y límites del mapa, zoom con la rueda en pasos enteros (1×, 2×, 3×), `pixelArt: true`.
- [x] Un sprite placeholder (cápsula) en un tile, con orden de profundidad correcto respecto a los cubos.
- [x] Funciones de conversión tile ↔ pantalla isométrica con tests.

**Gate:** un mapa isométrico se ve y se recorre con la cámara, y `npm run test` pasa. ✅

**Pendiente / notas M0:** la cápsula recorre una ruta demo fija alrededor de la primera casa (solo para probar profundidad; se reemplaza por la simulación en M1). Overlay F3 mínimo (FPS, zoom, tile bajo el cursor). Lint prohíbe `phaser` y `Math.random` en `src/sim/`.

**Prompt:**

> Lee CLAUDE.md, docs/spec.md y docs/roadmap.md. Implementa el milestone M0 completo. Antes de escribir código, revisa node_modules/phaser/skills/ después de instalar Phaser para usar la API correcta de Phaser 4. Al terminar, marca las tareas de M0 en docs/roadmap.md y dime cómo verificar el gate.

---

## M1 · Simulación mínima

- [x] `src/sim/World.ts`: estado del mundo, tick de paso fijo a 20 Hz, RNG con semilla.
- [x] Grilla con colisión, A* (con costo extra cerca de zombies) y línea de visión (bloqueada por muros).
- [x] Personaje con una IA simple temporal: explora casas y huye si ve zombies cerca.
- [x] Zombies: deambular → investigar ruido → perseguir → forcejear, con los valores de percepción de la spec.
- [x] Sistema de ruido (eventos con radio) y contagio por gemido.
- [x] Forcejeo completo: duración según Fuerza, segundo contacto = muerte, empujón y derribo, herida (−40% velocidad), ventana de gracia.
- [x] Spawn inicial (calle/casas, nunca a menos de 8 tiles) y oleadas cada 30 s con límite de zombies vivos.
- [x] Timer de 5:00 y fin de partida (sobrevive / muere); música sincronizada que arranca con un botón "Comenzar".
- [x] Render de la simulación con placeholders (personaje = cápsula azul, zombie = cápsula verde) e interpolación entre ticks.
- [x] Overlay de debug F3: conos de visión, rutas, estado de cada zombie, radios de ruido.
- [x] Tests de forcejeo, A*, línea de visión y spawn.

**Gate:** una partida completa de 5 minutos corre sola con placeholders y puede terminar en supervivencia o muerte. ✅

**Notas / pendientes M1:**
- Decisiones tomadas (no estaban en la spec): velocidad de caminar = 1.5 + 0.15·Velocidad tiles/s (correr ×1.8); 20 zombies iniciales y oleadas 2, 4, 6… en densidad media (baja 12 / 1, 2, 3…; alta 30 / 3, 6, 9…); casas huecas con huecos de puerta (puertas, ventanas y barricadas reales en M3); personaje fijo Brooks sin combate.
- Otros valores inventados, todos en `src/data/`: visión del personaje 2 + Percepción (360°, temporal), linterna 60°/7 tiles, ruido al caminar 2·(10−Sigilo)/9, sprint 2 + Aguante s, hitbox de contacto 0.6 tiles, lunge 5 tiles/s con 2 s de cooldown, gemido cada 3 s.
- La ventana de gracia de 0.5 s aplica solo al mismo zombie (literal de la spec); como el derribo dura 1.5 s, en la práctica no tiene efecto. Revisar si debe proteger contra cualquier zombie.
- Las oleadas van hacia un punto al azar de la cuadra; dirigirlas al último refugio es de M2.
- Con la IA temporal (sin combate) Brooks sobrevive ~18% en densidad media, ~70% en baja y 0% en alta (40 semillas).
- Extras pequeños: Espacio centra/sigue al personaje, R reintenta con la misma semilla, N usa una semilla nueva, `?seed=` y `?density=` en la URL.

**Prompt:**

> Lee CLAUDE.md y las secciones "Zombies", "IA del personaje" y "Mapa" de docs/spec.md. Implementa M1 de docs/roadmap.md. La IA del personaje en este milestone es temporal y simple (explorar/huir); la Utility AI completa es de M2. Escribe primero la simulación en src/sim/ con tests y después el render. Al terminar, marca las tareas y dime qué valores de balance conviene revisar.

---

## M2 · IA y customización

- [x] Utility AI: percibir → puntuar → ponderar → elegir con histéresis → ejecutar, cada 0.25 s.
- [x] Las 10 acciones del MVP con sus consideraciones, incluida la "inquietud".
- [x] Datos en `src/data/`: 4 personajes con stats y habilidad única, rasgos, armas, objetos, presets.
- [x] Directivas (4 sliders) y presets que se traducen en pesos de la IA.
- [x] Combate: disparo (acierto/headshot por Puntería), cuerpo a cuerpo, munición, recarga.
- [x] Puntaje, racha y presión contra el refugio (rastro tras 40 s, oleadas dirigidas, barricadas).
- [x] Pantalla de selección (personaje + rasgos + equipo + directivas + modificadores), usable en pantallas angostas.
- [x] Pantalla de resultados con desglose de puntos, semilla y botones reintentar / cambiar personaje.
- [x] Icono de intención sobre el personaje y log de eventos narrado.
- [x] Overlay F3 muestra el puntaje de cada acción en vivo.
- [x] Tests: misma semilla + misma configuración = mismo resultado; presets distintos producen acciones distintas.

**Gate:** dos configuraciones distintas (por ejemplo Moreau "Fantasma" vs Kane "Exterminador") producen conductas visiblemente distintas con la misma semilla. ✅

**Notas / pendientes M2:**
- Decisiones tomadas: UI de selección y resultados en HTML/CSS sobre el canvas (`src/ui/`); petardo y bengala se lanzan solos al huir o esconderse con 2+ zombies persiguiendo; Parkour de Cruz pospuesto a M3 (no hay vallas ni ventanas todavía); Barricar convierte un hueco de puerta en barricada (puertas completas en M3). El personaje pasa por sus propias barricadas; los zombies no.
- Valores inventados (todos en `src/data/`): armas (`weapons.json`: vida de zombie 10–12, cuerpo 5, cuerpo a cuerpo 6, puños 3, cargadores, recargas, alcances), acierto 0.35 + 0.06·Puntería con caída por distancia, headshot 0.03·Puntería, aturdimiento 0.8 s, pánico (3+ visibles: −20% puntería, Huir ×1.5), Impulsivo (25% cada 5 s → 3 s de agresividad máxima), botiquín (forcejeo ×0.5), loot (`loot.json`), inquietud (`pressure.json`), pesos y consideraciones de la IA (`ai.json`).
- Las armas con silenciador cuentan como "silenciosas" para la directiva de Uso de armas: Moreau Fantasma sí dispara (en silencio, con headshots), pero mucho menos que Kane.
- Los modificadores de partida (densidad, munición escasa) y su multiplicador ya funcionan; M4 solo debe revisarlos.
- Las posturas existen en la fórmula (w_postura = 1) y la acción "Ir a señal" está lista; el input de ambas llega en M4.
- Balance actual (20 semillas, densidad media): Kane Exterminador sobrevive ~75%; Moreau Fantasma, Brooks Atrincherado y Cruz Saqueadora entre 0% y 30%. Hay que ajustar con F3.

**Prompt:**

> Lee CLAUDE.md y las secciones "Personajes", "Customización", "IA del personaje" y "Puntaje y presión contra el refugio" de docs/spec.md. Implementa M2 de docs/roadmap.md. Todos los valores numéricos van en src/data/. Al terminar, corre una comparación con la misma semilla entre Moreau con preset Fantasma y Kane con preset Exterminador y resúmeme cómo se comportó cada uno.

---

## M3 · Mapa real y arte

- [x] Paleta de 32 colores y hoja de estilo en `art-src/` (inspirada en `References/`, sin copiar assets).
- [x] `scripts/build-sprites.ts`: matrices de píxeles indexadas → sprite sheets PNG + JSON de animaciones.
- [x] Validación de estilo: primero un personaje (idle + caminar) y una casa; revisar antes de seguir. _(aprobada)_
- [x] Tileset isométrico 64×32: calle, banqueta, pasto, pisos, muros, techos, puertas, ventanas, autos, muebles.
- [x] Mapa de la cuadra en Tiled (4 casas, tienda, callejón, autos) con las capas de la spec; carga en Phaser.
- [x] Variaciones por semilla (inicio, zombies, loot, puertas, ventanas rotas, autos).
- [x] Techos y paredes frontales que se desvanecen al entrar; puertas y ventanas funcionales.
- [x] Iluminación nocturna: capa oscura con luz de linterna, postes y fuego; zombies fuera de la luz como siluetas.
- [x] Sprites y animaciones de los 4 personajes y el zombie (4 direcciones + espejo).
- [x] HUD final: timer, retrato, intención, aguante, munición, postura, puntaje.

**Gate:** vertical slice jugable de principio a fin con arte propio. ✅

**Notas / pendientes M3:**
- Heredados de M2, resueltos: Parkour de Cruz (vallas y ventanas sin romperlas), puertas reales (se abren al pasar y el personaje las cierra detrás; los zombies empujan 3 s, menos con varios, y quedan abiertas), barricadas sobre puertas, ventanas que los zombies rompen en 4 s (ruido 6), iconos de intención en pixel art, HUD final.
- Decisiones: casa de dos pisos = edificio alto + escalera como punto de loot "piso de arriba" (subir lleva 3 s y mientras está arriba no lo ven); fuente bitmap propia (`art-src/font/`); el mapa de Tiled se genera desde `art-src/maps/block01.txt` con `npm run map` (se puede abrir en Tiled); postes y fuego afectan la simulación (bajo la luz los zombies ven a 7 tiles).
- Variaciones por semilla: inicio (puntos `@`), zombies, loot, 40% de puertas abiertas, 15% de ventanas rotas, 2–3 autos en 5 lugares opcionales.
- Render: oscuridad con RenderTexture y gradientes radiales (linterna, brillo del personaje, postes, fuego con parpadeo); zombies fuera de la luz como siluetas; cadáveres que se desvanecen a los 30 s.
- Balance (12 semillas, densidad media, con puertas cerradas en el mapa real): Kane Exterminador ~25%, Moreau Fantasma ~33%, Cruz Saqueadora ~50%, Brooks Atrincherado ~17%. Casi todas las muertes son huyendo al aire libre rodeado; se agregó a la huida preferir zonas abiertas y refugios con puerta. Seguir ajustando con F3 (valores en `src/data/`).
- Pendiente: las pantallas de selección y resultados (HTML) siguen con fuente monoespaciada; la barra de milagros y las posturas del HUD llegan con M4.

**Prompt:**

> Lee CLAUDE.md y las secciones "Dirección de arte" y "Mapa" de docs/spec.md, y mira las imágenes de References/. Empieza M3 de docs/roadmap.md solo con la paleta, el script de build-sprites y la validación de estilo (un personaje y una casa). Detente ahí y muéstrame el resultado antes de producir el resto.

---

## M4 · Intervenciones y pulido

- [x] Posturas (1–4) con cooldown de 10 s.
- [x] Milagros con Influencia (Señal, Alarma de auto, Suministros, Empujón, Niebla).
- [x] Modificadores de partida y su multiplicador de puntaje.
- [x] Efectos de sonido (disparos, gemidos, forcejeo, puertas) y fade de música al morir.
- [x] Indicador del personaje fuera de cuadro, pausa, velocidad 2×.
- [x] Controles táctiles: arrastrar cámara, pellizcar zoom, doble toque para centrar, botones de postura y milagro.
- [x] Balance con el overlay de debug.
- [x] Build de producción y publicación (itch.io o GitHub Pages, opcional).

**Gate:** MVP terminado y jugable en escritorio y móvil. ✅ (escritorio verificado en el navegador; el táctil está implementado pero falta probarlo en un teléfono real)

**Notas / pendientes M4:**
- Las intervenciones entran a la simulación como comandos encolados que se aplican al inicio del siguiente tick: mismos comandos en el mismo tick = misma partida (con test).
- Posturas: multiplican los pesos de la IA (`src/data/interventions.json`); repetir la postura activa la quita; Nervioso e Impulsivo obedecen al 60%. Refugio lleva a la casa más cercana con puerta y favorece Barricar; Huir amplía la distancia a la que huye.
- Milagros: Señal (0, dura 25 s), Alarma de auto (1, clic cerca de un auto: 8 s, radio 12, distrae incluso a perseguidores que no lo ven), Suministros (2, caja de munición o botiquín según necesidad), Empujón (2, solo en forcejeo), Niebla (3, 15 s con la visión de los zombies a la mitad). Los que no necesitan objetivo se usan con clic en el mapa o con un segundo clic en su botón.
- Sonidos: 17 efectos generados desde recetas (`art-src/sfx/sounds.json` → `npm run sfx`), con volumen por distancia y paneo. A 2× la música se apaga y al volver a 1× retoma en el tiempo exacto de la partida; al morir baja con fade de 1 s.
- Táctil: arrastrar para mover la cámara, pellizcar para zoom en pasos enteros, doble toque para centrar, barra inferior tocable; el HUD usa escala 1 en pantallas de menos de 760 px.
- Publicación: `.github/workflows/deploy.yml` publica en GitHub Pages en cada push a `main` (falta activar Pages en el repo).
- Balance (20 semillas, densidad media, solo IA sin intervenciones): ~30% de supervivencia en promedio; Atrincherado es el más castigado (5–15%) por la presión contra el refugio. Seguir ajustando con F3 jugando con posturas y milagros.

**Prompt:**

> Lee CLAUDE.md y las secciones "Intervenciones durante la partida" y "Cámara, controles y HUD" de docs/spec.md. Implementa M4 de docs/roadmap.md, empezando por posturas y milagros. Deja el soporte táctil al final.

---

## Siguiente · Dirección de arte v1 (post-MVP)

Rediseño visual sobre el MVP terminado. Fuente: `docs/arte/prompt-claude-code-arte.md` (instrucciones), `docs/arte/maquetas/` (maquetas PNG) y `docs/arte/generadores/` (código Python que generó las maquetas; es referencia de colores, proporciones y luz, no se copia tal cual). Una sección a la vez, con commits pequeños:

- [ ] Escala de render ×2 fija (zoom solo entero: ×2 y ×3).
- [ ] Personajes y zombie a 32×48 (pies en la fila 46), 4 direcciones + espejo; quieto, caminar (4), disparar, forcejear. **Detenerse tras Kane** (4 direcciones + caminar) para revisar el estilo.
- [ ] Mapa: cuadra densa (8–12 edificios de 1–4 pisos, calle de 2 carriles, callejones de 1 tile, estacionamiento, patio con reja), nuevas texturas, ventanas encendidas/tapiadas/rotas, objetos (patrulla con torreta, barriles, sangre, basura), transparencia de edificios que tapan al personaje o a un zombie visible. Mantener la generación con semilla.
- [ ] Luz: arte en colores de día apagados + oscuridad multiplicativa azul (ambiente ≈ 0.27, 0.31, 0.45), farolas de sodio, linterna, ventanas emisivas, torreta roja/azul, niebla suave y viñeta.
- [ ] Pantalla de selección «Alineación» (franja policial con estaturas, personajes a ×6, foco en el elegido) y el mismo estilo en rasgos, equipo y directivas.
- [ ] Actualizar `docs/spec.md` (Dirección de arte) y `art-src/STYLE.md` con las reglas nuevas.

**Choques a resolver al empezar:** la paleta fija de 32 colores (`art-src/palette.json`) no incluye varios colores nuevos; los sprites actuales son 32×32 con pies en la fila 30 (`ACTOR_ORIGIN` en `src/render/assets.ts`); el mapa se genera desde un layout de 48×48 (`art-src/maps/block01.txt` → `npm run map`), y los edificios de 3–4 pisos necesitan muros más altos (hoy hay de 1 y 2 pisos); la oscuridad actual es un RenderTexture con "erase" (`src/render/Lighting.ts`), no multiplicativa.

---

## Pendientes de diseño

- [x] Valores de balance (tiempos, radios, puntos): primer ajuste hecho en M2–M4; seguir afinando con F3.
- [ ] ¿Guardar un récord local de puntaje por personaje (localStorage)?
