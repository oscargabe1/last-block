# Last Block — Spec del juego

God sim de supervivencia zombie en pixel art isométrico. Versión: 15 dic 2026. Fuente editable: Claude Doc "Spec del juego: god sim de zombies isométrico".

> **Estado (18 dic 2026):** el MVP (M0–M4) está implementado. Las decisiones que concretan o ajustan esta spec (valores de balance, formatos de arte, cómo se genera el mapa de Tiled, etc.) están en las notas de cada milestone en `docs/roadmap.md` y en `CLAUDE.md`. La sección "Dirección de arte" describe el arte del MVP; la nueva dirección de arte (v1) está en `docs/arte/prompt-claude-code-arte.md` y debe reflejarse aquí cuando se implemente.

## Visión general

Un "god sim" de supervivencia zombie en pixel art isométrico: el jugador no controla al personaje, lo **prepara** (arquetipo, rasgos, equipo, estrategia) y luego lo **observa** sobrevivir 5 minutos en una cuadra de ciudad infestada. Nombre de trabajo: **Last Block** (provisional).

La diversión viene de ver cómo las decisiones previas se traducen en conducta emergente, y de intervenir de forma limitada durante la partida, como un "ángel guardián" con poder escaso.

**Pilares de diseño**

1. **Preparar, no controlar.** Toda la agencia está en la configuración y en unas pocas intervenciones; nunca se mueve al personaje directamente.
2. **Conducta legible.** El jugador siempre entiende qué está pensando el personaje (iconos de intención, globos de pensamiento, log de eventos).
3. **Tensión por proximidad.** La mecánica de forcejeo hace que dos zombies cerca sean mortales; cada zombie importa.
4. **Partidas cortas y rejugables.** 5 minutos, resultados variados por la aleatoriedad de zombies y loot, puntaje al final.

**Alcance del MVP:** 1 mapa (una cuadra), 4 personajes, 1 tipo de zombie, timer de 5 min sincronizado con la música, siempre de noche, sistema de puntaje, pantallas de selección y de resultados. Todo corre en el navegador.

## Dirección de arte

Pixel art isométrico 2:1 con paleta apagada y urbana, cercano a la referencia del edificio con zombies (siluetas claras, outline oscuro de 1 px, grises y beige con acentos de color en sangre, fuego y UI). La referencia del cuarto acogedor marca cómo deben verse los interiores: muebles legibles, luz cálida, cortes de pared bajos.

| Elemento | Decisión propuesta |
| --- | --- |
| Proyección | Isométrica 2:1 (dimetric), tile de piso 64×32 px |
| Escala de render | Arte nativo a 1×, escalado entero 2× o 3× en pantalla, sin suavizado (nearest neighbor) |
| Personajes | Sprite de \~16×32 px nativo, 8 direcciones (o 4 + espejo en el MVP) |
| Animaciones mínimas | idle, caminar, correr, disparar, golpe cuerpo a cuerpo, forcejeo, morir |
| Zombies | Misma base de sprite, tinte verde/gris, animación de caminar lenta y de "lunge" |
| Interiores | Paredes frontales y techo se desvanecen (alpha 0.25) cuando el personaje entra |
| Iluminación | Siempre de noche: capa oscura sobre el mapa con huecos de luz (cono de linterna del personaje, postes, autos en llamas); fuera de la luz los zombies se ven como siluetas |
| UI | Marcos estilo RPG pixel (referencia 3) con fuente bitmap tipo "Press Start 2P" o similar |

**Arte propio, en dos pasos.** De M0 a M2 se usan placeholders geométricos (cubos isométricos y cápsulas de color) para validar la IA. En M3 se produce el arte final con una paleta fija de 32 colores: cada sprite se define como una matriz de píxeles indexada en un archivo de texto y un script la convierte en sprite sheet PNG, así Claude Code puede crear y modificar tiles, personajes y animaciones simples. Lo que quede flojo se retoca a mano en Aseprite o LibreSprite. El estilo toma de las referencias la paleta urbana apagada, el outline oscuro y las siluetas legibles, sin copiar ningún asset; la referencia 1 (render 3D con look "pixel") no es pixel art real y no se usa como guía. Antes de producir todo, se valida el estilo con un personaje y una casa.

## Flujo de pantallas y core loop

Una partida dura como máximo 5 minutos y el ciclo completo (preparar → observar → resultados → ajustar) toma unos 7, lo que invita a repetir con otra configuración.

```
Título ──► Selección (4 personajes) ──► Customización (rasgos, equipo, directivas, modos) ──► Partida 5:00
   ▲                                                                                        │
   │                                                                     timer en 0:00 o muerte
   │                                                                                        ▼
   └──────────── cambiar personaje ◄──── Resultados (puntaje) ──── reintentar ──► Partida (misma configuración)
```

Dentro de la partida el ciclo corto es: el personaje decide, el jugador lee su intención, y si no le gusta interviene con una postura o un milagro. Reintentar conserva la configuración para probar un solo cambio a la vez.

## Personajes

Cuatro arquetipos originales, inspirados en arquetipos conocidos pero con nombre, look y silueta propios (para no usar personajes con derechos de terceros). Cada uno empuja a un estilo de juego distinto: fuego pesado, equilibrio, sigilo letal y movilidad.

| Personaje (provisional) | Inspiración | Rol | Arma inicial | Habilidad única |
| --- | --- | --- | --- | --- |
| Sgt. Marcus Kane | Operador de equipo especial | Tanque / fuego pesado | Rifle de asalto (ruidoso, cargador grande) | **Brazos de acero:** se libera del forcejeo 40% más rápido |
| Oficial Darnell Brooks | Policía de patrulla | Equilibrado / controlador | Pistola + macana, linterna | **Radio policial:** una vez por partida pide "refuerzo" (caja de munición o botiquín en la calle) |
| Vincent Moreau | Sicario en traje | Precisión / sigilo letal | Dos pistolas con silenciador + cuchillo | **Headshot:** primer disparo a un zombie que no lo ha visto es baja segura |
| Agente Elena Cruz | Agente táctica ligera / exploradora | Movilidad / evasión | Pistola compacta + piolet | **Parkour:** puede saltar vallas y entrar por ventanas (atajos que los zombies no usan) |

**Stats base (escala 1–10)**

| Stat | Qué afecta | Kane | Brooks | Moreau | Cruz |
| --- | --- | --- | --- | --- | --- |
| Puntería | Probabilidad de acierto y de headshot | 6 | 6 | 9 | 5 |
| Fuerza | Daño cuerpo a cuerpo y tiempo para liberarse del forcejeo | 9 | 6 | 5 | 4 |
| Velocidad | Velocidad al caminar y correr | 4 | 6 | 5 | 8 |
| Sigilo | Ruido que hace al moverse y al atacar | 3 | 5 | 7 | 7 |
| Percepción | Radio de visión y de oído | 5 | 7 | 5 | 6 |
| Aguante | Duración del sprint y recuperación | 8 | 5 | 4 | 5 |

Todos suman 35 puntos para mantenerlos balanceados, y los cuatro están disponibles desde el inicio. Los stats son datos (JSON), no código, para poder ajustarlos sin tocar la lógica.

## Customización antes de la partida

La customización tiene cuatro capas que el jugador recorre después de elegir personaje. Cada capa cambia la conducta de la IA, no solo un número: eso es lo que hace que "preparar" se sienta como jugar.

**1. Rasgos (2 positivos + 1 negativo obligatorio)**

| Rasgo | Tipo | Efecto |
| --- | --- | --- |
| Corredor nato | Positivo | +20% duración de sprint |
| Ojo de halcón | Positivo | +2 tiles de radio de visión |
| Manos rápidas | Positivo | Recarga y saqueo 30% más rápidos |
| Pies ligeros | Positivo | Caminar no genera ruido |
| Sangre fría | Positivo | No entra en pánico con 3+ zombies visibles |
| Carroñero | Positivo | +1 objeto por casa saqueada |
| Asmático | Negativo | El sprint se agota 40% antes |
| Torpe | Negativo | 10% de probabilidad de tirar algo y hacer ruido al saquear |
| Nervioso | Negativo | Con 2+ zombies cerca dispara con −30% de puntería |
| Miope | Negativo | −2 tiles de visión |
| Impulsivo | Negativo | Ignora a veces la directiva de sigilo y ataca |

**2. Equipo (loadout)**

- Arma secundaria: cuchillo, bate, hacha (silenciosa) o escopeta (ruidosa, a corta distancia).
- 1 objeto utilitario: botiquín (acorta el forcejeo una vez), petardo (distracción), bengala (ilumina y atrae), cinta para barricar una puerta, o munición extra.
- Los recursos del equipo son finitos; lo demás se consigue saqueando casas.

**3. Directivas de estrategia (4 sliders de 0 a 100)**

| Slider | Extremo izquierdo | Extremo derecho |
| --- | --- | --- |
| Agresividad | Evitar zombies siempre | Buscarlos para eliminarlos |
| Uso de armas | Solo cuerpo a cuerpo y silencioso | Fuego libre |
| Exploración | Quedarse en un refugio | Saquear todo el mapa |
| Riesgo | Conservador (huye pronto) | Temerario (aguanta hasta el último momento) |

Cuatro presets llenan los sliders con un clic: **Fantasma** (sigilo, evita), **Exterminador** (agresivo, fuego libre), **Atrincherado** (busca una casa y la barrica), **Saqueador** (explora y junta suministros).

**4. Condiciones de la partida (modificadores)**

- Hora: siempre de noche; todos llevan linterna, que amplía su visión pero los hace visibles desde más lejos.
- Densidad de zombies: baja, media, alta.
- Zombies: un solo tipo (lento clásico) en el MVP; los corredores quedan para después.
- Munición escasa: la mitad de la munición en el loot.
- Cada modificador difícil multiplica el puntaje final.

**Opcional (post-MVP):** nombre y color del outfit, objetivo secundario por partida (rescatar a un sobreviviente, llegar a la azotea para la evacuación en el minuto 5, juntar 10 suministros).

## Intervenciones durante la partida

El jugador es un "ángel guardián" con poder limitado. Tiene dos tipos de intervención: **posturas** (gratis, con cooldown) y **milagros** (cuestan puntos de Influencia). Así hay decisiones constantes sin que se vuelva un juego de control directo.

**Posturas (cambian los pesos de la IA en vivo, cooldown de 10 s)**

| Tecla | Postura | Efecto en la IA |
| --- | --- | --- |
| 1 | Sigilo | Camina, evita líneas de visión, usa cuerpo a cuerpo silencioso |
| 2 | Combate | Prioriza eliminar zombies visibles, usa armas de fuego |
| 3 | Huir | Corre lejos del grupo más grande, ignora el loot |
| 4 | Refugio | Busca la casa más cercana con puerta y la barrica |

La postura se suma a las directivas iniciales; no las reemplaza. Un personaje "Nervioso" o "Impulsivo" puede no obedecer al 100%, y eso es parte del encanto.

**Milagros (Influencia: empiezas con 3 puntos, +1 cada 60 s, máximo 5)**

| Milagro | Costo | Efecto |
| --- | --- | --- |
| Señal | 0 | Click en el mapa: el personaje considera ir ahí con prioridad alta (no obligatoria) |
| Alarma de auto | 1 | Un auto destruido suena 8 s y atrae a los zombies en 12 tiles |
| Suministros | 2 | Cae una caja con munición o botiquín cerca del personaje |
| Empujón | 2 | Durante un forcejeo, lo termina al instante |
| Niebla | 3 | 15 s con visión de zombies reducida a la mitad |

## IA del personaje

Recomendación: **Utility AI** para decidir *qué* hacer, y una pequeña máquina de estados para *ejecutar* la acción elegida. Utility AI es ideal para este juego porque las directivas, rasgos y posturas se traducen directo en multiplicadores de puntaje, sin reescribir árboles de comportamiento.

**Ciclo de decisión (cada 0.25 s)**

1. **Percibir:** actualizar zombies visibles (radio + línea de visión), ruidos oídos, loot conocido, casas exploradas.
2. **Puntuar:** cada acción candidata calcula un puntaje de 0 a 1 a partir de sus consideraciones.
3. **Ponderar:** multiplicar por los pesos de directivas, postura actual y rasgos.
4. **Elegir:** la acción con mayor puntaje; se cambia solo si supera a la actual por un margen (histéresis de 0.1) para evitar que el personaje "tiemble" entre decisiones.
5. **Ejecutar:** la acción corre como estado (pathfinding, animación, cooldowns) hasta terminar o ser interrumpida.

```latex
\text{score}(a) = \left( \prod_{i} c_i(a) \right) \times w_{\text{directiva}}(a) \times w_{\text{postura}}(a) \times w_{\text{rasgos}}(a)
```

**Acciones del MVP**

| Acción | Consideraciones principales | Favorecida por |
| --- | --- | --- |
| Explorar | Casas sin explorar, inquietud (sube con el tiempo quieto) | Exploración alta |
| Saquear casa | Distancia a casa no saqueada, zombies cerca de ella | Exploración alta, Carroñero |
| Disparar | Zombie visible a distancia media, munición > 0 | Agresividad alta, Uso de armas alto |
| Atacar cuerpo a cuerpo | Zombie solo, a 1–2 tiles, sin otros cerca | Uso de armas bajo, Fuerza |
| Huir | Número de zombies visibles, distancia al más cercano | Riesgo bajo, postura Huir |
| Esconderse | Zombies que aún no lo han visto, cobertura cercana | Sigilo, postura Sigilo |
| Barricar | Está en casa con puerta, tiene cinta o muebles | Postura Refugio, preset Atrincherado |
| Recargar | Cargador vacío, sin zombies a menos de 4 tiles | Siempre |
| Descansar | Aguante bajo, zona segura | Siempre |
| Ir a señal | Señal activa del jugador, distancia | Milagro Señal |

**Legibilidad:** un icono sobre la cabeza muestra la intención actual (ojo = explorar, mano = saquear, cruz = combate, flecha = huir, candado = barricar) y un log lateral narra los eventos ("Kane vio 3 zombies y decidió huir hacia la casa azul").

**Pathfinding:** A\* sobre la grilla de tiles con costo extra en tiles cerca de zombies; puertas y ventanas como nodos especiales (Cruz usa ventanas).

## Zombies

Los zombies usan una máquina de estados simple (deambular → investigar → perseguir → forcejear), barata de calcular para 50–150 zombies a la vez. La regla central: un zombie inmoviliza, dos matan.

**Percepción**

| Parámetro | Valor inicial (a balancear) |
| --- | --- |
| Visión | Cono de 120°, 4 tiles (siempre es de noche); 7 tiles si el personaje está bajo un poste o con la linterna hacia ellos; requiere línea de visión |
| Oído | Cada acción emite un ruido con radio: caminar 0–2, correr 4, cuerpo a cuerpo 3, pistola con silenciador 4, pistola 10, rifle/escopeta 14, alarma de auto 12 |
| Memoria | Sin línea de visión por 4 s → va a la última posición conocida → vuelve a deambular |
| Velocidad | 55% de la velocidad de caminar del personaje; "lunge" de 1 tile cuando está a 1.5 tiles |
| Contagio | Un zombie que persigue emite un gemido (radio 5) que pone en "investigar" a los cercanos |

**Mecánica de forcejeo**

1. Un zombie toca la hitbox del personaje → ambos quedan inmóviles; el zombie está "agarrando".
2. Duración base de 3.0 s, menos 0.15 s por cada punto de Fuerza arriba de 5 (Kane: 2.4 s; con Brazos de acero: 1.4 s).
3. Si otro zombie toca al personaje durante el forcejeo → **muerte** (fin de partida).
4. Al terminar, el personaje empuja al zombie: queda derribado 1.5 s. Si el personaje tiene arma cuerpo a cuerpo y Fuerza ≥ 7, lo remata. Después queda herido: −40% de velocidad durante 2.0 s menos 0.2 s por cada punto de Fuerza arriba de 5 (Kane 1.2 s, Brooks 1.8 s, Moreau 2.0 s, Cruz 2.2 s).
5. Ventana de gracia de 0.5 s después de liberarse, para que no lo vuelva a agarrar el mismo zombie al instante.
6. El forcejeo genera ruido (radio 5): atrae más zombies, que es lo que vuelve tensa cada situación.

**Aparición (spawn)**

- Al inicio: zombies repartidos en la calle (70%) y dentro de casas (30%), nunca a menos de 8 tiles del personaje.
- Oleadas desde los bordes del mapa cada 30 s, con una curva que sube: +2 zombies por oleada en densidad media.
- Límite de zombies vivos según densidad (40 / 70 / 110) para cuidar rendimiento y dificultad.

**Combate contra zombies:** 1 disparo al cuerpo los aturde, 2–3 los matan; headshot (según Puntería) los mata al instante. Cuerpo a cuerpo: 2 golpes con arma, 4 sin arma.

**Ventanas:** un zombie rompe una ventana en 4 s (ruido de radio 6) y entra por ella; la ventana queda abierta el resto de la partida. Cruz entra y sale por ventanas sin romperlas.

## Puntaje y presión contra el refugio

Sobrevivir 5:00 es la condición de victoria y el puntaje mide qué tan bien se sobrevivió. Dos mecanismos evitan que la mejor estrategia sea esconderse 5 minutos: los puntos solo llegan actuando, y quedarse quieto en un refugio se vuelve peligroso.

| Evento | Puntos |
| --- | --- |
| Sobrevivir los 5:00 | 300 |
| Entrar a una casa por primera vez | 50 |
| Liberarse de un forcejeo | 20 |
| Zombie eliminado cuerpo a cuerpo | 15 |
| Zombie eliminado con arma de fuego | 10 |
| Saquear un punto de loot | 10 |
| Headshot (bonus) | +5 |

- **Racha:** cada evento con puntos sube el multiplicador en 0.1 (máximo ×2.0); 20 s sin sumar puntos lo regresa a ×1.0.
- **Muerte:** conserva los puntos ganados, sin el bonus de supervivencia.
- **Modificadores:** densidad alta ×1.5, munición escasa ×1.3, aplicados al total.

**Presión contra el refugio**

- Después de 40 s en el mismo edificio, el personaje emite un rastro que atrae zombies; su radio crece 2 tiles cada 10 s.
- Las oleadas de los bordes caminan hacia el último edificio donde el personaje estuvo quieto.
- Las barricadas aguantan, pero varios zombies juntos las rompen más rápido (10 s con uno, 4 s con tres o más).
- La IA tiene una consideración de **inquietud** que crece con el tiempo quieto y empuja a Explorar; el preset Atrincherado la reduce, pero no la elimina.

La pantalla de resultados muestra el desglose de puntos y la semilla del mapa para repetir la misma partida.

## Mapa

Una cuadra de ciudad de unos 48×48 tiles: la manzana al centro, calles en los cuatro lados y la orilla de las manzanas vecinas como borde. Se diseña en [Tiled](https://www.mapeditor.org/) (mapa isométrico, exportado a JSON), formato que Phaser carga de forma nativa.

**Contenido de la cuadra (MVP)**

- 4 casas con interior (2 de un piso, 1 de dos pisos con escalera simulada, 1 tienda de abarrotes).
- 1 callejón trasero estrecho (peligroso: pocas salidas).
- 6–8 autos destruidos (obstáculo, cobertura y fuente de "Alarma de auto").
- Barricadas policiales, contenedores de basura, postes de luz, vallas (Cruz las salta).
- Puntos de loot fijos (cajones, refrigeradores, estantes) con contenido aleatorio.

**Variaciones por partida (con semilla):** casas y calles son fijas; cambian el punto de inicio del personaje, la posición de los zombies, el contenido del loot, qué puertas están cerradas, qué ventanas ya están rotas y la ubicación de 2–3 autos.

**Capas de Tiled**

| Capa | Tipo | Uso |
| --- | --- | --- |
| Suelo | Tiles | Calle, banqueta, pasto, pisos interiores |
| Muros | Tiles | Paredes; las frontales se marcan con la propiedad `fadeable` |
| Objetos | Tiles / objetos | Muebles, autos, decoración; ordenados por profundidad |
| Techos | Tiles | Un grupo por edificio, con la propiedad `buildingId` |
| Colisión | Tiles invisibles | Qué tiles bloquean el paso y la visión |
| Zonas | Objetos (polígonos) | Interior de cada edificio, con `buildingId` |
| Puntos | Objetos | Spawn del personaje, spawn de zombies, loot, puertas, ventanas |

**Techos transparentes:** cuando el personaje entra a una zona con `buildingId`, el techo y las paredes frontales de ese edificio bajan a alpha 0.15 con un tween de 200 ms; al salir regresan. Los zombies dentro de la casa siguen visibles.

**Ordenamiento de profundidad:** cada sprite usa `depth = x + y` en coordenadas de tile (más un offset por altura), para que personaje y zombies queden bien detrás o delante de muebles y paredes.

**Puertas:** se abren al pasar el personaje; los zombies pueden empujar una puerta normal en 3 s, y una barricada en 10 s (o más con varios zombies).

## Cámara, controles y HUD

La cámara es libre con WASD, pero el juego ayuda a no perder al personaje: un indicador en el borde de la pantalla apunta hacia él cuando sale de cuadro.

| Control | Acción |
| --- | --- |
| W A S D | Mover la cámara (con aceleración suave, se detiene en los bordes del mapa) |
| Rueda del mouse | Zoom en pasos enteros (1×, 2×, 3×) para no romper el pixel art |
| Espacio | Centrar en el personaje; mantenerlo = seguirlo |
| 1–4 | Cambiar postura |
| Click izquierdo | Usar el milagro seleccionado / poner Señal |
| Q / E | Elegir milagro |
| Tab | Mostrar u ocultar el log de eventos |
| P o Esc | Pausa |
| F | Velocidad 1× / 2× |

**HUD**

- Arriba al centro: timer de 5:00 en cuenta regresiva.
- Arriba a la izquierda: retrato, nombre, icono de intención, aguante, munición, postura actual.
- Abajo: barra de milagros con costo y puntos de Influencia.
- Derecha (Tab): log de eventos narrado.
- Indicador de forcejeo: barra circular sobre el personaje con el tiempo restante.

**Pantalla de resultados:** sobrevivió o murió (con el minuto), zombies eliminados, casas saqueadas, disparos y aciertos, milagros usados, modificadores y puntaje final. Botones: reintentar con la misma configuración o volver a seleccionar.

**Música:** `LastBlockBackgroundMusic.mp3` dura 5:00 y arranca y termina con el timer: la canción es el reloj de la partida. Empieza al presionar "Comenzar" (los navegadores, sobre todo en móvil, solo permiten audio tras una interacción). Si el personaje muere, baja con un fade de 1 s. Efectos de sonido (disparos, gemidos, forcejeo) entran en M4.

**Móvil:** mismo gameplay que en escritorio. Arrastrar un dedo mueve la cámara, pellizcar hace zoom, doble toque centra al personaje, y posturas y milagros son botones en pantalla. Escritorio es la prioridad; el soporte táctil entra en M4, pero la UI de selección se diseña desde el inicio para pantallas angostas.

## Stack técnico

Recomendación: **Phaser 4 + TypeScript + Vite**, con mapas hechos en Tiled. Sigue siendo JS/HTML/CSS en el navegador, pero evita reescribir a mano el loop de juego, la cámara, el tilemap isométrico, la carga de assets y las animaciones.

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Motor | [Phaser 4](https://github.com/phaserjs/phaser) (4.3, diciembre 2026) | Estable desde abril 2026, renderer WebGL nuevo, tilemaps isométricos de Tiled, cámaras, tweens, input. El repo incluye una carpeta `skills/` pensada para agentes de código como Claude Code |
| Lenguaje | TypeScript | Tipos para entidades, stats y configuración; Claude Code comete menos errores con tipos |
| Build | Vite | Arranque instantáneo, hot reload, build estático listo para subir |
| Mapas | [Tiled](https://www.mapeditor.org/) → JSON | Editor visual gratuito; Phaser parsea mapas isométricos de Tiled |
| Sprites | Aseprite (o LibreSprite, gratis) | Estándar para pixel art y exporta sprite sheets + JSON de animaciones |
| UI de menús | Escenas de Phaser (o HTML/CSS encima del canvas) | Selección y resultados pueden ser DOM si prefieres maquetar con CSS |
| Pathfinding | A\* propio sobre la grilla | Simple (\~100 líneas), controlas los costos (zombies, puertas, ventanas) |
| Tests | Vitest | Pruebas de la simulación (IA, forcejeo, spawn) sin navegador |
| Calidad | ESLint + Prettier | Convenciones fijas para Claude Code |
| Deploy | itch.io o GitHub Pages | Build estático, sin servidor |

**Por qué no JS/HTML/CSS puro:** funciona, pero tendrías que construir tilemap isométrico, ordenamiento de profundidad, cámara con zoom, sprite sheets y loader antes de tocar el gameplay. Con Phaser el primer milestone se enfoca en la IA, que es lo que hace único al juego.

**Alternativas:** PixiJS (solo render, más trabajo propio), Excalibur.js (TypeScript nativo, comunidad más chica), o Godot si en el futuro quieres exportar a escritorio con más rendimiento.

**Decisión de arquitectura clave:** la simulación (personaje, zombies, reglas) vive en TypeScript puro, sin depender de Phaser. Phaser solo dibuja el estado y lee el input. Eso permite tests, paso de tiempo fijo, semilla aleatoria reproducible y acelerar la partida a 2× sin bugs.

## Arquitectura y estructura del proyecto

La regla principal: `src/sim/` no importa nada de Phaser. Todo lo que decide (IA, reglas, spawn) es lógica pura y testeable; `src/render/` y `src/scenes/` solo dibujan y leen input.

```
last-block/
├─ CLAUDE.md                  # contexto y reglas para Claude Code
├─ References/                # referencias visuales y música original
├─ docs/
│  └─ spec.md                 # este documento exportado a Markdown
├─ art-src/                   # sprites como matrices de píxeles + paleta
├─ scripts/build-sprites.ts   # convierte art-src/ en sprite sheets PNG
├─ public/assets/
│  ├─ maps/block01.json       # export de Tiled
│  ├─ tilesets/
│  ├─ sprites/                # sprite sheets generadas
│  ├─ audio/last-block-theme.mp3
│  └─ ui/
├─ src/
│  ├─ main.ts                 # config de Phaser
│  ├─ data/                   # JSON: personajes, rasgos, armas, milagros, puntos, balance
│  ├─ sim/                    # SIN Phaser
│  │  ├─ World.ts             # estado, tick de paso fijo (20 Hz), RNG con semilla
│  │  ├─ grid/                # grilla, colisión, A*, línea de visión
│  │  ├─ survivor/            # Utility AI, acciones, percepción
│  │  ├─ zombies/             # máquina de estados, spawner
│  │  ├─ rules/               # forcejeo, herida, combate, ruido, refugio, timer, puntaje
│  │  └─ events.ts            # bus de eventos (para log y sonidos)
│  ├─ render/                 # sprites, profundidad iso, techos, luz nocturna, iconos
│  ├─ scenes/
│  │  ├─ BootScene.ts
│  │  ├─ SelectScene.ts       # personaje + customización
│  │  ├─ GameScene.ts
│  │  ├─ HudScene.ts          # HUD en escena paralela
│  │  └─ ResultsScene.ts
│  └─ debug/                  # overlay: radios de visión, paths, puntajes de IA
└─ tests/sim/                 # Vitest
```

**Convenciones para `CLAUDE.md`**

- Leer `docs/spec.md` antes de cada feature; si algo no está definido, preguntar en lugar de inventar.
- `src/sim/` nunca importa `phaser`; cualquier valor de balance va en `src/data/`, no hardcodeado.
- Toda regla nueva de simulación trae al menos un test en `tests/sim/`.
- Un overlay de debug (tecla F3) muestra conos de visión, rutas A\* y los puntajes de cada acción de la IA: es la herramienta principal para balancear.
- Usar la carpeta `skills/` del paquete de Phaser 4 como referencia de API.
- Commits pequeños por milestone; `npm run test` y `npm run lint` deben pasar.

## Roadmap por milestones

El orden prioriza la simulación sobre el arte: hasta M3 todo usa placeholders, para validar primero que observar al personaje es divertido.

El detalle de cada milestone (tareas, gate y prompt para Claude Code) está en `docs/roadmap.md`.

| Milestone | Contenido | Gate |
| --- | --- | --- |
| M0 · Base técnica | Vite + Phaser 4 + TS, lint, tests, mapa iso de prueba, cámara WASD con zoom | Un mapa iso se ve y se recorre con la cámara |
| M1 · Simulación mínima | Grilla, colisión, A*, visión, personaje que explora y huye, zombies, forcejeo, muerte, timer + música | Una partida completa corre con placeholders |
| M2 · IA y customización | Utility AI, directivas, 4 personajes, rasgos, equipo, selección, resultados, puntaje, overlay de debug | Dos configuraciones producen conductas visiblemente distintas |
| M3 · Mapa real y arte | Cuadra en Tiled, techos que se desvanecen, puertas, ventanas, loot, luz nocturna, sprites, HUD | Vertical slice jugable de principio a fin |
| M4 · Intervenciones y pulido | Posturas, milagros, log, sonido, modificadores, controles táctiles, balance, build | MVP publicado |

Cada milestone es una sesión (o varias) de Claude Code con su propio prompt: "implementa M1 según docs/spec.md". No se avanza al siguiente hasta cumplir el gate.

## Decisiones de diseño

El alcance del MVP está cerrado; solo quedan abiertos valores de balance, que se ajustan jugando con el overlay de debug.

| Tema | Decisión |
| --- | --- |
| Rol del jugador | Aliado del personaje: posturas y milagros solo ayudan |
| Forcejeo | Sin interacción del jugador; deja una herida que reduce la velocidad \~2 s según Fuerza |
| Victoria | Sobrevivir 5:00; el puntaje mide qué tan bien |
| Progresión | Ninguna: cada partida es independiente |
| NPCs | Ninguno: el personaje siempre está solo |
| Personajes | Los 4 propuestos, disponibles desde el inicio |
| Mapa | Cuadra fija con variaciones aleatorias por semilla |
| Zombies | Un solo tipo; entran por puertas y ventanas |
| Hora | Siempre de noche |
| Lenguaje | TypeScript |
| Arte | Propio, generado desde matrices de píxeles y retocado a mano |
| Música | Tema de 5:00 sincronizado con el timer |
| Plataforma | Escritorio primero; móvil con controles táctiles en M4 |
| Objetivo | Proyecto personal |

**Pendiente**

- [ ] Valores de balance (tiempos, radios, puntos): se ajustan en M2.
- [ ] ¿Guardar un récord local de puntaje por personaje (localStorage)?
- [ ] Validar el estilo de arte con un personaje y una casa antes de producir el resto.
