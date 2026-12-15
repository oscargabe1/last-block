# Hoja de estilo — Last Block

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

## Flujo

1. Editar matrices en `art-src/**/*.sprite` (una fila por línea, un carácter por píxel).
2. `npm run sprites` → PNG + JSON en `public/assets/sprites/` (`npm run sprites -- --preview <carpeta>` también genera vistas ×4).
3. Ver el resultado en el juego o en `?preview=style`.
