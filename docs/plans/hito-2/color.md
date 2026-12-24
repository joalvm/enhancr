# Color

## Problema y alcance

La imagen solo cambia con IA. Un clip no guarda ningún ajuste de color
(`packages/contracts/src/project.ts:45-60`) y la composición coloca cada fotograma tal cual
(`backend/src/pipeline/render/framing.py:27-57`). Igualar dos cámaras o aclarar una toma oscura
obliga a salir del programa.

Se gana la pestaña Ajustar en clips, vídeos encima e imágenes: filtro o archivo `.cube` propio,
color, luz, acabado y una curva. Todo lo de un elemento se resume en una tabla de 33 × 33 × 33
colores que usan el visor y el archivo. Se aplica después de la IA: mover un control no obliga a
mejorar otra vez.

Fuera: ruedas de color, ajustes por tono, curvas por canal, claves en color y HDR
(`medios-y-lienzo.md` lo convierte al importar).

## Librerías antes que código

No entra ninguna. Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Aplicar el color | `lut3d`, `eq`, `curves` y `vignette` del ffmpeg incluido | Solo servirían al archivo; el visor tendría que imitarlos |
| Fórmulas | `culori` 4.0.2, MIT, 2026-04-03 | Convierte entre espacios; aquí se trabaja en el de la pantalla |
| Curva | `cubic-spline` 3.0.3, MIT, 2022-06-14 | Puede bajar entre dos puntos que suben, y lleva cuatro años sin publicar |
| Leer `.cube` | `parse-cube-lut` 1.0.1, MIT, 2022-06-23 | Igual de quieta; el formato son líneas de tres números |

## Fases

### [ ] Fase 1: los ajustes se guardan y se vuelven una tabla

**Objetivo.** Una función pura convierte los controles en colores, sin invertir ni recortar ninguno.

**Cambios.**
- `packages/contracts/src/color.ts` (nuevo): `temperature`, `tint`, `saturation`, `exposure`,
  `contrast`, `highlights`, `shadows`, `whites` y `blacks`, enteros −100–100 (0); `fade` y
  `vignette`, 0–100 (0); `curve`, cinco enteros de 0 a 100 que no bajan (0, 25, 50, 75, 100);
  `filter`, nulo o `{ source, amount }`, con `amount` 0–100 y `source` `golden`, `cool`, `cinema`,
  `mono` o `{ file, name }`. `project.ts` suma `color` a lo que se ve y `MIGRATIONS`, la versión
  siguiente con todo neutro.
- `packages/compositor/src/curve.ts` (nuevo, puro): la curva por los cinco puntos, cúbica y monótona
  (Fritsch y Carlson). No baja nunca.
- `packages/compositor/src/lut.ts` (nuevo, puro): `lutOf(color, cube)` da nulo si todo es neutro y,
  si no, los 33³ colores. Trabaja en R'G'B' de pantalla, BT.709, de 0 a 1, sin linealizar. Cada
  letra es su control entre 100, y el orden, este:

| Paso | Regla |
| ---- | ----- |
| 1. Exposición `e`, temperatura `t`, tinte `i` | `gR = 2^(e + t/3 + i/6)`, `gG = 2^(e − i/3)`, `gB = 2^(e − t/3 + i/6)`. Cada canal, `x·g` si `g ≤ 1` y `x·g/(1 + x(g − 1))` si no: el blanco no se recorta |
| 2. Tono, sobre `y = 0,2126R + 0,7152G + 0,0722B` | Luces `l` y sombras `s`: `x += x(1 − x)(l·x + s(1 − x))/1,2`. Blancos `w`: `x += 0,8w·x⁴(1 − x)`; si `w < 0`, `x += 0,2w·x⁴`. Negros `n`: `x += 0,2n(1 − x)⁴`; si `n < 0`, `x += 0,8n(1 − x)⁴·x`. Contraste `c`, con `p = 1 + c`: `0,2x + 0,8x^p/(x^p + (1 − x)^p)`; si `c < 0`, `0,5 + (x − 0,5)(1 + 0,8c)`. Y la curva. Sale `Y` |
| 3. El color, alrededor de `Y` | `d = (canal − y)·min(2, Y/y)`. Sale `Y + d·min(1, k)`, con `k` el mayor factor que deja los tres canales entre 0 y 1 |
| 4. Saturación `a` | La distancia a `Y` se multiplica por `1 + a`; si `a > 0`, por `1 + a(1 − 1/k)`, con el `k` que quede, 1 como mínimo |
| 5. Filtro | Fase 4. Va después de corregir: un `.cube` espera una imagen ya corregida |
| 6. Lavado `v` | `0,25v + x(1 − v/3)` |

**No hacer.** Repetir estas fórmulas en el shader: la tabla es la definición.

**Cierre.** `pnpm exec vitest run packages/contracts/tests/color.test.ts
packages/compositor/tests/lut.test.ts`.

- En el tope, un gris de 0,5 da: Exposición, 0,667 (−100, 0,25); Temperatura, 0,558, 0,500 y 0,397;
  Tinte, 0,529, 0,397 y 0,529. Contraste lleva 0,25 a 0,130 y, a −100, 0 a 0,4; Luces, 0,75 a 0,867;
  Sombras, 0,25 a 0,367; Blancos a −100, 1 a 0,8; Negros, 0 a 0,2; Lavado, 0 a 0,25 y 1 a 0,917;
  Saturación, 0,6, 0,5, 0,4 a 0,667, 0,489, 0,311.
- Rampas de 1 024 pasos con cada control, cada pareja en sus topes y 400 mezclas con semilla fija:
  ninguna baja más de `1e-9` ni sale de 0–1. Con Temperatura y Tinte en 0, un gris sigue gris.
- La tabla se calcula en 16 ms como mucho. En la prueba previa, mediana 7,1 y percentil 95, 8,2.

```check
file packages/contracts/src/color.ts
file packages/contracts/tests/color.test.ts
file packages/compositor/src/lut.ts
file packages/compositor/tests/lut.test.ts
tested packages/compositor/src/curve.ts
```

### [ ] Fase 2: el compositor pinta la tabla y la viñeta

**Objetivo.** El visor y el archivo enseñan el mismo color, y lo neutro no toca un píxel.

**Cambios.**
- `packages/compositor/src/painter.ts` y `shaders/`: la tabla sube como textura 3D de 16 bits con
  decimales (287 496 bytes) y se lee interpolando en el tetraedro de cuatro vecinos. La
  interpolación habitual, de ocho, tiñe los grises hasta 0,93 de 255; esta los deja exactos. Va
  después de quitar un color y antes de la viñeta y el recorte.
- Viñeta `v`, en el shader porque depende del sitio, sobre la imagen sin recortar:
  `r = |(2u − 1, 2v − 1)|/√2`, `t = clamp((r − 0,42)/0,76, 0, 1)` y factor `1 − v·t²(3 − 2t)`.
- Con todo neutro, `lutOf` da nulo y el pintor se salta la pasada.
- Se guardan las 32 últimas tablas, por contenido. Al arrastrar se calcula una por fotograma de
  pantalla, con el último valor.

**No hacer.** Pasar por 8 bits un medio de 10.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/color-pixels.test.ts`, con la prueba de
píxeles del plan 18. Neutro: los mismos bytes que sin color. Los 256 grises con Contraste y Sombras
al tope: tres canales iguales. Viñeta 100: 1 en el centro, 0,680 en mitad del borde y 0,142 en la
esquina; 30: 0,904 y 0,743. Imagen con transparencia, de 1 × 1 y vertical.

```check
file packages/compositor/tests/color-pixels.test.ts
matches packages/compositor/src/shaders /sampler3D/
matches packages/compositor/src/painter.ts /lutOf/
```

### [ ] Fase 3: Ajustar › Básico

**Objetivo.** Se corrige una toma con cifras o arrastrando y se lleva a todo el montaje.

**Cambios.**
- `features/panel/adjust/AdjustBasic.tsx`: grupos Color, Luz y Acabado, que nace plegado, con las
  filas de `ValueRow` y ↺ por grupo. Las de −100 a 100 llenan desde el centro.
- Temperatura, Tinte y Saturación enseñan su sentido en el recorrido, de azul a ámbar, de verde a
  magenta y de gris a color. `Scale` suma `tone`, y los colores son tokens de `packages/ui`.
- Pie: «Restablecer» deja neutro todo, también el filtro y la curva; «Aplicar a todo» es
  `ApplyToAll` con `color`. `panel-map.ts` suma la pestaña a clip, vídeo e imagen.
- El visor cambia mientras se arrastra, en pausa y al reproducir. `editor.json` y `docs/DESIGN.md`
  al día.

**No hacer.** Un botón de corrección automática ni enseñar filtros o curva antes de su fase.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/AdjustBasic.test.tsx`. En
`pnpm dev`, a 4K, arrastrar Exposición de punta a punta sin bajar de 55 fps, restablecer, aplicar a
100 clips y deshacer con un Ctrl Z. Las solicitudes de IA no crecen.

```check
file apps/desktop/src/renderer/features/panel/adjust/AdjustBasic.tsx
tested apps/desktop/src/renderer/features/panel/adjust/AdjustBasic.tsx
matches packages/ui/src/lib/scale.ts /tone/
contains packages/i18n/src/lang/es/editor.json "Temperatura"
```

### [ ] Fase 4: filtros incluidos y archivo `.cube` propio

**Objetivo.** Un filtro se elige, se gradúa y no se pierde aunque se borre el archivo original.

**Cambios.**
- Los cuatro incluidos son matrices propias, sin licencia ajena, por filas: Hora dorada, 1,12 0,06 0
  · 0,04 1,02 0 · 0 0,02 0,78; Azul frío, 0,86 0,04 0,04 · 0,02 0,98 0,06 · 0,02 0,08 1,14; Cine,
  1,10 0,02 −0,06 · 0 0,98 0,04 · −0,04 0,10 1; Blanco y negro, los pesos de `y` en las tres. Se
  dividen por la luma que dan al blanco, se acercan a su luma lo justo para no salir de 0–1 y se
  mezclan según Intensidad.
- `packages/contracts/src/cube.ts` (nuevo, puro) lee el archivo: `LUT_3D_SIZE` de 2 a 65, justo `N³`
  líneas de tres números con el rojo primero, `TITLE`, `DOMAIN_MIN` y `DOMAIN_MAX`, comentarios,
  exponentes, BOM y fin de línea de Windows. Rechaza con su motivo `LUT_1D_SIZE` («Este archivo solo
  cambia la luz, no el color»), líneas de más o de menos, comas decimales y lo que no sea un número
  finito. Lo que pasa de 0–1 se recorta al leer. Tope, 16 MB: uno de 65 ocupa 7,4.
- `services/luts.ts` (nuevo, main), con `lut:import` y `lut:read`: copia el archivo a `luts/` del
  proyecto con su huella por nombre y guarda el original para enseñarlo. El mismo archivo dos veces
  es una copia. Se escribe aparte y se renombra: sin disco no queda medio archivo. No es material
  que se pueda rehacer: Almacenamiento no lo borra.
- `features/panel/adjust/FilterGroup.tsx`: ☐ Filtro con Nombre, Intensidad e «Importar un LUT
  .cube». Al marcar, Hora dorada al 100 %. Los propios del proyecto van bajo los incluidos. Si falta
  la copia, se pinta sin filtro y el grupo dice «Falta el archivo de este filtro».

**No hacer.** Guardar en el proyecto la ruta del original, ni leer `.3dl` o `.look`.

**Cierre.** `pnpm exec vitest run cube luts`. Tamaños 1, 2, 33, 65 y 66, 1D, archivo cortado, `NaN`,
texto cualquiera con extensión `.cube` y disco lleno. Gris de 0,5: Hora dorada, 0,553, 0,497 y
0,375; Azul frío, 0,449, 0,506 y 0,592; Cine, 0,514, 0,495 y 0,514; blanco sigue blanco en los
cuatro. En `pnpm dev`, importar uno, borrar el original, reabrir y exportar.

```check
file packages/contracts/src/cube.ts
file packages/contracts/tests/cube.test.ts
file apps/desktop/src/main/services/luts.ts
tested apps/desktop/src/main/services/luts.ts
tested apps/desktop/src/renderer/features/panel/adjust/FilterGroup.tsx
```

### [ ] Fase 5: Ajustar › Curvas

**Objetivo.** Cinco puntos reparten la luz de negros a blancos, a ojo o con el teclado.

**Cambios.**
- `features/panel/adjust/CurveField.tsx` (nuevo): cuadro con Negros, Sombras, Medios, Luces y
  Blancos en su sitio fijo, a 0, 25, 50, 75 y 100. Cada punto solo sube y baja, y se detiene en el
  valor de sus vecinos. Dibuja la misma curva de `curve.ts`, no una parecida.
- Cada punto es un `role="slider"` con su nombre: ↑ y ↓ mueven uno; con Mayús, diez. Doble clic o
  Supr lo devuelve a su sitio. Esc cancela el arrastre. ↺ si alguno se movió.

**No hacer.** Añadir puntos ni curvas de rojo, verde y azul.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/CurveField.test.tsx`. Con 0,
18, 52, 82 y 100: 0,125 da 0,080; 0,375, 0,343; 0,625, 0,680; 0,875, 0,918. Los cinco en 0 dejan
negro y los cinco en 100, blanco, sin error. En `pnpm dev`, solo con teclado, y comparar el visor
con el archivo.

```check
file apps/desktop/src/renderer/features/panel/adjust/CurveField.tsx
tested apps/desktop/src/renderer/features/panel/adjust/CurveField.tsx
contains packages/i18n/src/lang/es/editor.json "Curvas"
```
