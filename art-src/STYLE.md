# Hoja de estilo — Last Block

> Describe el arte del MVP (M3). Hay una nueva dirección de arte (v1) en `docs/arte/prompt-claude-code-arte.md` que cambiará escala, tamaño de personajes, paleta, mapa y luz; al implementarla, actualiza este documento.

Pixel art isométrico 2:1, de noche, urbano y apagado. Inspirado en `References/` (edificio con zombies para el exterior, cuarto acogedor para interiores), sin copiar ningún asset. La referencia con render 3D no se usa.

## Paleta

32 colores fijos en `palette.json`; cada uno tiene una tecla de 1 carácter que se usa en las matrices. `.` = transparente. No se agregan colores fuera de la paleta.

| Grupo | Teclas | Uso |
| --- | --- | --- |
| Neutros | `0`–`7` | outline (`0`), asfalto (`1`,`2`), concreto (`3`–`5`), pálidos (`6`,`7`) |
| Beige / madera | `8`–`e` | fachadas (siding), cornisas, pisos de madera, puertas |
| Verdes | `f`–`j` | pasto (`f`–`h`), piel de zombie (`i`,`j`) |
| Azules | `k`–`n` | uniformes, ropa, vidrio (`n`) |
| Acentos | `o`–`s` | sangre (`o`,`p`), rojo UI (`q`), fuego (`r`), luz/linterna (`s`) |
| Piel | `t`–`v` | oscura, media, clara |

## Reglas

- **Proyección:** tile de piso 64×32 (rombo 2:1 con escalones de 2 px). Muros: bloque de 64×80 (tapa de 32 + caras de 48). El origen de un bloque es el centro del rombo de la base.
- **Luz:** viene de la izquierda. La cara izquierda (mira a +y) es más clara que la derecha (mira a +x).
- **Outline:** personajes y objetos sueltos llevan outline oscuro de 1 px (`0`). Pisos y muros no llevan outline interno, para que encadenen sin costuras; solo la línea de suelo al pie del muro.
- **Personajes:** ~16×32 px, figura de unos 26 px de alto con los pies en la fila 30. Se dibujan dos vistas (`down` = de frente, `up` = de espaldas); las otras dos diagonales salen con espejo horizontal.
- **Animaciones mínimas:** idle (2 frames, 2 fps) y caminar (4 frames, 8 fps); después correr, disparar, golpe, forcejeo y morir.
- **Legibilidad sobre contraste:** de noche, ropa y piel deben separarse del asfalto (`2`); por eso la camisa de Brooks es `m` y no azul marino.
- **Escala en pantalla:** solo enteros (1×, 2×, 3×), sin suavizado.

## Contenido de art-src/

| Archivo | Qué es |
| --- | --- |
| `sprites/{brooks,kane,moreau,cruz}.sprite` | Personajes 32×32: idle, walk, run, shoot, melee, grapple, die × (down, up) |
| `sprites/zombie.sprite` | Zombie 32×32: idle, walk, lunge, grapple, die × (down, up) |
| `tiles/floor.sprite` | Pisos 64×32: calle, callejón, banqueta, pasto, madera, baldosa, techo, marca de colisión |
| `tiles/walls.sprite` | Muros de 1 piso 64×80 por material (siding azul, ladrillo, concreto) × variantes (liso, ventana, ventana rota, puerta cerrada/abierta/barricada, caras L/R) |
| `tiles/walls2.sprite` | Muros de 2 pisos 64×128 (siding beige) |
| `tiles/objects.sprite` | Objetos 128×112 (ancla 64, 88): autos, chatarra, auto en llamas (animado), contenedor, poste, barricada policial, vallas, muebles, escalera |
| `ui/icons.sprite` | Iconos de intención 12×12 |
| `ui/ui.sprite` | Marco de panel 9-slice del HUD |
| `font/pixel.font` | Fuente bitmap propia 5×7 con tildes, ñ, ¿ y ¡ (→ PNG + XML BMFont) |
| `maps/block01.txt` | Layout de la cuadra (→ `npm run map` → mapa de Tiled) |

## Flujo

1. Editar matrices en `art-src/**/*.sprite` (una fila por línea, un carácter por píxel), la fuente en `art-src/font/` o el layout en `art-src/maps/`.
2. `npm run assets` (= `npm run sprites` + `npm run map`) → PNG + JSON en `public/assets/sprites/` y el mapa de Tiled en `public/assets/maps/` (`npm run sprites -- --preview <carpeta>` también genera vistas ×4).
3. Ver el resultado en el juego. El mapa de Tiled se puede abrir y retocar en Tiled; si se vuelve a correr `npm run map`, se regenera desde el layout.
