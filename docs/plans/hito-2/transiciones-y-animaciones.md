# Transiciones entre clips y animaciones de entrada y salida

## Problema y alcance

Todo corte es seco: un clip solo guarda su tramo (`packages/contracts/src/project.ts:45-59`), la
imagen pasa de uno al siguiente (`backend/src/pipeline/jobs/compose.py:91-124`) y el sonido se pega
(`backend/src/pipeline/encode/cut.py:45-78`). Un texto o un logotipo aparece y desaparece de golpe.

Se gana: seis transiciones que no cambian la duración ni mueven nada, con su cruce de sonido, y
animaciones de entrada y salida para clips, imágenes, vídeos de encima y textos. Fuera: movimiento
con claves (`fotogramas-clave.md`), velocidad (`velocidad.md`) y efectos, que no se hacen. Usa
`gain.ts`, de `audio.md`, y `services/image-changes.ts`, de `corte-al-fotograma.md`: los dos se
construyen antes.

## Librerías antes que código

No entra ninguna. Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Transiciones | `gl-transitions` 3.8.0, MIT, 2026-12-22 | 25 MB de shaders, cada uno con su licencia, para seis fórmulas de una línea |
| Transiciones y cruce en el archivo | `xfade` y `acrossfade` del ffmpeg incluido | El visor tendría que imitarlos |
| Movimiento | `motion` 15.0.3, MIT, 2026-12-15 | Mueve elementos de la página con el reloj de la pantalla; aquí manda el fotograma |
| Suavizado | `bezier-easing` 3.2.0, MIT, 2026-10-07 | Hay una sola curva, `s(p) = 1 − (1 − p)³` |

## Fases

### [ ] Fase 1: el proyecto guarda transiciones y animaciones

**Objetivo.** Cada corte y cada borde conserva lo suyo al editar, guardar y deshacer.

**Cambios.**

- `packages/contracts/src/project.ts`: `transitionSchema`, `null` o
  `{ kind: 'fade' | 'black' | 'slide' | 'push' | 'wipe' | 'zoom', frames }`, en el clip que entra.
  `motionSchema` para `enter` y `exit` en clips y capas: `null` o
  `{ kind: 'fade' | 'up' | 'down' | 'left' | 'right' | 'zoomIn' | 'zoomOut' | 'type', frames }`;
  `type` solo vale en la entrada de un texto. `frames` son fotogramas del montaje, enteros desde 2.
  Sube `schemaVersion`; por defecto, `null`.
- Los segundos de la pantalla pasan a `máx(2, round(s × fps))`: 0,1 s son 3 a 30 fps y 2 a 23,976;
  0,7 s, 21 y 17; 5 s, 150 y 120.
- `features/project/lib/transition-edits.ts` (nuevo, puro): `setTransition`, `nearestCut` y
  `applyToCuts`, que pone tipo y duración en todos los cortes en un solo paso de deshacer. En
  `edits.ts`:

| Edición | Transición de entrada | Entrada y salida |
| ------- | --------------------- | ---------------- |
| Dividir | Se queda en la mitad izquierda | La izquierda pierde la salida y la derecha, la entrada |
| Mover o quitar el clip de antes | Viaja con su clip | Igual |
| Quedar el primero | Se guarda y no se pinta | Igual |
| Duplicar o pegar | El nuevo nace sin ella | Se copian |
| «Poner encima» | Se quita | Se conservan |

**No hacer.** Guardar segundos, ni una transición como elemento con tiempo propio.

**Cierre.** `pnpm exec vitest run project-motion transition-edits`: proyecto anterior, dividir
dentro de una entrada, mover el segundo clip al principio y devolverlo, borrar el de en medio,
`type` en una imagen (no), `frames` 1 (no), deshacer cada caso.

```check
contains packages/contracts/src/project.ts "transitionSchema"
file packages/contracts/tests/project-motion.test.ts
file apps/desktop/src/renderer/features/project/lib/transition-edits.ts
tested apps/desktop/src/renderer/features/project/lib/transition-edits.ts
```

### [ ] Fase 2: la imagen de una transición

**Objetivo.** El visor y el archivo pintan la misma mezcla, fotograma a fotograma.

**Cambios.** `packages/compositor/src/transition.ts`, puro. Para el corte `c` entre A y B:

- Dura `n = mín(frames, largo de A, largo de B)`; con menos de 2, corte seco. Lo guardado no se
  toca: vuelve si el clip crece. Ocupa `[c − floor(n/2), c + ceil(n/2))`, con
  `p = (f − c + floor(n/2) + 0,5)/n`. Dos transiciones vecinas nunca se pisan: B da `ceil(n₁/2)` a
  una y `floor(n₂/2)` a la otra, que juntas caben en su largo.
- Cada plano es el lienzo entero, con su fondo y su clip ya pintados. Las capas de encima no
  cambian.

| Transición | Plano que sale | Plano que entra, encima |
| ---------- | -------------- | ----------------------- |
| Fundido | Quieto | Con alfa `p` |
| A negro | Color × `máx(0, 1 − 2p)` | Color × `máx(0, 2p − 1)`, sumado |
| Deslizar | Quieto | Corrido `1 − s(p)` anchos a la derecha |
| Empujar | Corrido `s(p)` anchos a la izquierda | Corrido `1 − s(p)` a la derecha |
| Barrido | Quieto | Solo donde `u ≥ 1 − p`, con un píxel de suavizado |
| Acercar | Ampliado `1 + 0,35p` desde el centro | Con alfa `p` |

- **Sobrante.** Pasado su borde, cada clip sigue con su propio material: `sourceFrameAt` con `d`
  fuera de `[0, length)`, que al acabarse el medio repite el último. Se para también en el primer
  cambio de imagen que dé `image-changes.ts`: si no, un clip dividido justo en un cambio de toma
  enseñaría la del otro lado y el fundido sería un corte seco adelantado. Se piden los cambios del
  tramo que usa la transición; mientras llegan se repite el borde, y exportar los espera.
- `leftoverOf(project, clipId)` dice cuántos fotogramas de fuente usa cada lado: con ellos crecen
  los lectores del archivo y el tramo que cuenta como usado en `procesado-visible.md`. En
  `live-videos.ts`, la principal ocupa dos de los cuatro sitios mientras dura.

**No hacer.** Tocar `length`, `at` ni la duración del montaje.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/transition.test.ts` y la prueba de
píxeles del plan 18 con `fixtures/transitions.json`, a ±2/255. Con 20 fotogramas, `p` va de 0,025 a
0,975; con 2, 0,25 y 0,75; 21 sobre un clip de 7, tres antes del corte y cuatro después; sobre uno
de 1, corte seco. 20 000 montajes al azar sin que dos se pisen. Medio sin sobrante, clip dividido en
un cambio de imagen, marcha atrás, 23,976 en 30. Mismo número de fotogramas con y sin transiciones.

```check
file packages/compositor/src/transition.ts
file packages/compositor/tests/transition.test.ts
file packages/compositor/tests/fixtures/transitions.json
```

### [ ] Fase 3: el sonido se cruza con la imagen

**Objetivo.** Ni bajón ni golpe de volumen en el corte.

**Cambios.** `packages/compositor/src/gain.ts` suma `crossfade`: en los mismos fotogramas que la
imagen, A suena a `cos(p·π/2)` y B a `sen(p·π/2)`, con `p` por muestra. La potencia total no cambia.
Si B sigue a A en el mismo medio (`continuesSource`), los dos son la misma señal y así subirían 3
dB: van a `1 − p` y `p`, y el corte no se oye. El sonido usa todo su sobrante, aunque la imagen se
pare en un cambio de toma; donde no hay más, silencio, con 5 ms de bajada para que no suene un
chasquido. En ese borde no actúan la aparición ni la desaparición del clip.

**No hacer.** Cruzar la música ni la voz: solo el sonido de la pista principal.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/crossfade.test.ts`: dos tonos distintos
de igual nivel mantienen su valor eficaz a ±0,1 dB; un clip dividido y sin mover da las mismas
muestras que entero, a ±1; un lado sin sonido, un lado sin sobrante y los dos silenciados.

```check
contains packages/compositor/src/gain.ts "crossfade"
file packages/compositor/tests/crossfade.test.ts
```

### [ ] Fase 4: poner y cambiar una transición

**Objetivo.** Se pone desde el panel izquierdo o desde el corte, y se ve en el momento.

**Cambios.**

- `features/library/TransitionCards.tsx`, pestaña Transiciones: las seis y «Se pone en el corte más
  cercano al cabezal.» A igual distancia, el anterior. Dura 0,7 s; si el corte ya tenía una, cambia
  el tipo y conserva la duración. Sin cortes, en gris: «Hace falta un corte entre dos clips».
- `features/timeline/CutButton.tsx`: un botón de 16 px en cada corte cuyos dos clips midan 24 px o
  más. Pulsarlo pone Fundido si no hay nada, y la elige. Puesta, es una pastilla centrada en el
  corte y tan ancha como sus `n` fotogramas. Supr quita la transición, no el clip.
- `features/panel/transition/TransitionPart.tsx`: las seis, Duración 0,1–3 s, «Quitar» y «Aplicar a
  todos los cortes». Si `n` es menor que lo pedido: «Dura 0,2 s: es lo que mide el clip más corto».
  Si un lado repite fotograma, dice cuál.
- Al ponerla o cambiarla, el visor la reproduce una vez, desde 0,5 s antes hasta 0,5 s después, y el
  cabezal queda en el corte. Con «reducir movimiento» de Windows, solo salta al corte.
  `previewRange` llega por `shell/`; la fase 6 usa la misma.

**No hacer.** Un catálogo, una búsqueda ni miniaturas animadas.

**Cierre.** `pnpm exec vitest run TransitionPart CutButton` y `pnpm dev`: las seis en un corte real,
3 s sobre un clip de 0,2 s, aplicar a todos en 50 cortes, quitar con Supr y deshacer. Todo con
teclado.

```check
tested apps/desktop/src/renderer/features/panel/transition/TransitionPart.tsx
tested apps/desktop/src/renderer/features/timeline/CutButton.tsx
tested apps/desktop/src/renderer/features/library/TransitionCards.tsx
contains packages/i18n/src/lang/es/editor.json "Aplicar a todos los cortes"
```

### [ ] Fase 5: el movimiento de entrada y de salida

**Objetivo.** Una función dice dónde va, cuánto mide y cuánto se ve un elemento en cada fotograma.

**Cambios.** `packages/compositor/src/motion.ts`, puro. Un elemento de `n` fotogramas, en su
fotograma `d`, con entrada `E` y salida `S`:

- Entrada, si `d < E`: `p = s((d + 1)/E)` y `v = 1`. Salida, si `d ≥ n − S`: `p = s((n − d)/S)` y
  `v = −1`. En medio, nada cambia. El primer fotograma ya se ve y el último todavía también.
- Si `E + S > n`, se reparten: `E′ = floor(n·E/(E + S))` y `S′ = n − E′`. Con menos de 2, esa no
  actúa. Lo guardado no se toca.

| Animación | Qué cambia, con `q = v·(1 − p)` |
| --------- | ------------------------------- |
| Fundido | Solo la opacidad |
| Subir, Bajar | `y + 0,12q`, `y − 0,12q`, en altos de lienzo |
| Izquierda, Derecha | `x + 0,12q`, `x − 0,12q`, en anchos |
| Acercar, Alejar | Tamaño × `1 − 0,25q`, × `1 + 0,25q` |
| Escribir | Se ven `ceil(G·(d + 1)/E)` de las `G` letras, sin suavizar. Los renglones y el fondo no se mueven |

- Todas menos Escribir multiplican la opacidad por `p`. Con fotogramas clave, primero se evalúan las
  claves y luego se multiplican tamaño y opacidad y se suma la posición.
- En un borde con transición la animación no actúa: manda la transición, y vuelve si se quita.
- `text.ts` dibuja la letra al mayor tamaño que alcanza, 1,25× con Acercar o Alejar. Escribir le
  pasa `letters`: vuelve a dibujar solo cuando cambia el número, y esos dibujos no entran en la
  caché.

**No hacer.** Animar con CSS, ni curvas o distancias a elegir.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/motion.test.ts` y la prueba de píxeles
con `fixtures/motion.json`. Con `E` 15, `p` empieza en 0,187 y Subir, 0,098 altos por debajo; a la
salida sigue hacia arriba lo mismo. Con 10 fotogramas y 15 más 15, 5 y 5; con 3, solo la salida; con
1, ninguna. Entrada con claves de opacidad y tamaño; Escribir con emoji, dos renglones y texto
vacío.

```check
file packages/compositor/src/motion.ts
file packages/compositor/tests/motion.test.ts
file packages/compositor/tests/fixtures/motion.json
```

### [ ] Fase 6: la pestaña Animación

**Objetivo.** Elegir cómo entra y cómo sale lo elegido, y verlo.

**Cambios.** `features/panel/animation/AnimationPart.tsx`, con partes Entrada y Salida, para clip,
vídeo, imagen y texto: Ninguna, Fundido, Subir, Bajar, Izquierda, Derecha, Acercar, Alejar y, en la
entrada de un texto, Escribir. Duración 0,1–5 s aparece al elegir una; 0,5 s al nacer. Elegirla la
reproduce una vez con `previewRange` y el cabezal vuelve a su sitio. «Aplicar a todo» usa
`ApplyToAll.tsx` con `enter` y `exit`: solo toca los de su tipo, y las dos partes de una vez. Con
una transición en ese borde, la parte se ve en gris: «Este corte ya tiene una transición». Si
entrada y salida no caben, dice cuánto dura cada una.

**No hacer.** Una tercera parte «En bucle», ni marcas nuevas en la línea de tiempo.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/AnimationPart.test.tsx` y
`pnpm dev`: un título que se escribe y sale con Fundido, un logotipo que sube, un clip con
transición a un lado, aplicar a 20 textos, exportar y comparar el primer y el último fotograma con
el visor.

```check
file apps/desktop/src/renderer/features/panel/animation/AnimationPart.tsx
tested apps/desktop/src/renderer/features/panel/animation/AnimationPart.tsx
contains packages/i18n/src/lang/es/editor.json "Este corte ya tiene una transición"
```
