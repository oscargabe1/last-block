# Prompt para Claude Code: nueva dirección de arte (v1)

Copia la carpeta `arte/` de este proyecto a `last-block/docs/arte/` (los generadores `sprites.py` y `map.py` y las maquetas PNG). Luego abre una sesión nueva de Claude Code en `last-block` y pega lo de abajo. Pídele primero el plan y apruébalo antes de que escriba código.

---

Vamos a cambiar la dirección de arte del juego. No toques la simulación (`src/sim/`) salvo lo que se indica abajo. Las referencias están en `docs/arte/`: `maquetas/sheet.png` (personajes), `maquetas/map_2x.png` (mapa) y `generadores/sprites.py` y `generadores/map.py` (el código Python que generó esas maquetas: úsalo como guía de colores, proporciones y luz, no lo copies tal cual).

## 1. Escala de render
- El juego se dibuja a escala entera ×2 fija: cada pixel de arte ocupa 2×2 pixeles de pantalla. `pixelArt: true`, sin suavizado y sin zoom fraccionario.
- El tile sigue en 64×32. A 1920×1080 la cámara muestra unos 15 tiles de ancho. Si hay zoom con la rueda, que solo use escalas enteras (×2 y ×3).

## 2. Personajes a 32×48 px
- Todos los personajes y zombies pasan a sprites de 32×48 px, con los pies en la fila 46 y el centro en la columna 16. Hoy miden unos 12×24.
- Estilo: vista 3/4, cabeza de unos 10 px, cuerpo de unas 4.5 cabezas. Luz desde arriba a la izquierda: el tercio derecho de cada pieza va un tono más oscuro. Contorno oscuro de 1 px, teñido del color vecino y nunca negro puro.
- Siluetas: Kane con chaleco verde, rifle cruzado y parche rojo; Brooks con uniforme azul, gorra, placa dorada y macana; Moreau con traje negro, camisa blanca, cabello largo y pistola con silenciador; Cruz con coleta, arnés, guantes sin dedos y fundas en los muslos; zombie con piel #7D8A6A, ropa rota, sangre y brazos al frente.
- Se definen como matrices indexadas en `art-src/` y se convierten con `scripts/build-sprites.ts`, como ya dice el CLAUDE.md.
- Hay que hacer 4 direcciones (las otras 4 salen con espejo) y estas animaciones: quieto, caminar (4 cuadros), disparar y forcejear.
- **Detente después de hacer a Kane con las 4 direcciones y la animación de caminar**, para que revise el estilo antes de hacer el resto.

## 3. Mapa: cuadra densa y nocturna
- Que el mapa se parezca a una ciudad: 8 a 12 edificios de 1 a 4 pisos pegados, una calle de 2 carriles con banquetas y bordillo, callejones de 1 tile entre edificios, un estacionamiento y un patio con reja. Se acaban los espacios grandes de pasto.
- Muros con textura de ladrillo, lámina o concreto. Las ventanas pueden estar oscuras, encendidas (un 13%), tapiadas con tablas o rotas. Las plantas bajas tienen cortinas metálicas o puertas. Arriba de la azotea van una cornisa y unidades de aire acondicionado.
- Objetos: coches chocados con llantas, vidrios y faros, una patrulla abandonada con torreta roja y azul, contenedores de basura, barricadas, barriles, rejas de malla, manchas de sangre y basura en el piso.
- Se mantiene la regla del spec: el edificio donde está el personaje pierde el techo y sus muros quedan a media altura. Además, cuando un edificio alto tape al personaje o a un zombie visible, se vuelve semitransparente.
- Sigue funcionando la generación con semilla, pero ahora con estas piezas.

## 4. Luz y paleta de noche
- El arte se pinta con colores de día, apagados. Encima va una capa de oscuridad multiplicativa azul (ambiente de unos 0.27, 0.31, 0.45), y las luces la recortan:
  - farolas de sodio #E0A858 (una fría y una apagada para variar),
  - el cono de la linterna del personaje, #DFE6FF,
  - las ventanas encendidas (emisivas, no se oscurecen),
  - la torreta de la patrulla, roja y azul alternando.
- Encima de todo va una niebla suave y una viñeta en los bordes.
- Paleta base: Noche #10131C, Asfalto #34363D, Ladrillo #6A3428, Lámina #3C4654, Sodio #E0A858, Linterna #DFE6FF, Piel zombie #7D8A6A y Sangre #8C1C1C.

## 5. Pantalla de selección: «Alineación»
- Fondo negro con el mapa nocturno muy tenue detrás. Arriba a la izquierda va el título LAST BLOCK en rojo #C3281E con fuente pixel (Pixelify Sans) y debajo «Noche 1 · faltan 5:00 para el amanecer». Arriba a la derecha va «ELIGE A TU SUPERVIVIENTE».
- Al centro hay una franja de alineación policial con líneas de estatura (2.10, 1.90… 1.30). Los 4 personajes aparecen de cuerpo completo a ×6, con una placa «01 · KANE» debajo de cada uno.
- El personaje seleccionado lleva un foco cálido a sus pies y se ve a brillo completo. Los demás se ven oscurecidos y desaturados. Se cambia con clic o con las flechas.
- Abajo hay un panel con el nombre en el color del personaje, el rol, la habilidad especial, los 6 stats en barras (2 columnas) y el botón CONTINUAR en rojo #8C1C1C. Después siguen las pantallas de rasgos, equipo y directivas como ya existen, con el mismo estilo visual.

## Cierre
- `npm run test` y `npm run lint` deben pasar. Commits pequeños por sección (escala, personajes, mapa, luz, selección).
- Actualiza `docs/spec.md` (sección de arte) con estas reglas.
