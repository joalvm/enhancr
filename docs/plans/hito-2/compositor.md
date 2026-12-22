# Un solo compositor para el visor y el archivo

## Problema y alcance

- La imagen se arma en Python: `backend/src/pipeline/render/canvas.py:52-74` coloca cada clip con
  VapourSynth y `backend/src/pipeline/jobs/compose.py:50-91` lo une con ffmpeg. El visor es otro
  código, en el navegador. Con color, capas, máscaras, texto y transiciones, cada función se
  escribiría dos veces y habría que perseguir las diferencias.
- `backend/src/pipeline/jobs/export.py:118-137` rechaza todo medio de otra medida o cadencia, y
  `export-v1.ts` (plan 17), todo giro, reflejo, imagen, velocidad o mejora.

Medido el 22 de diciembre de 2026 en una RTX 3060 Ti, 300 fotogramas con tres capas, giro, opacidad
y tabla de color: 74,7 fps a 1080p y 27,9 a 4K, contra 41,7 y 14,5 con filtros de ffmpeg. De 13,4 ms
por fotograma, 8,3 son leer y 1,1 pintar. `pruebas-previas.md` lo repite con material real: su
veredicto 2 confirma este plan o lo cambia antes de empezar.

Se gana un pintor que usan el visor y el archivo. Fuera: el visor (`pantalla-del-editor.md`), el
modal (`exportar-y-proyectos.md`), la mezcla (`audio.md`), capas y máscaras (`capas.md`), color
(`color.md`), texto (`texto.md`) y transiciones (`transiciones-y-animaciones.md`).

## Librerías antes que código

No entra ninguna. WebGL2 viene en Electron y ffmpeg lee y escribe.

| Candidata | Decisión |
| --------- | -------- |
| `pixi.js` 8.24.0 (MIT, 2026-12-18) | No. Dibuja árboles de objetos; aquí hay unas capas con un orden fijo, y 10 bits, tablas 3D y mezcla se escribirían igual como filtros propios |
| `twgl.js` 7.0.6 (MIT, 2026-12-21) | No. Ahorra unas 60 líneas de compilar y enlazar |
| `mediabunny` 1.66.8 (MPL-2.0, 2026-12-15) | No. Decodifica con WebCodecs, que no abre `ffv1`, el códec de los másteres |

`packages/compositor` (`@enhancr/compositor`) es un paquete porque lo usan dos ventanas. Depende
solo de `@enhancr/contracts`.

## Fases

### [ ] Fase 1: qué se ve en cada fotograma

**Objetivo.** Una función pura dice, para cualquier instante, qué se pinta y dónde.

**Cambios.**

- `packages/compositor/`: `package.json`, `tsconfig.json`, `src/index.ts`, su proyecto en
  `vitest.config.ts`, su regla en `.dependency-cruiser.cjs` (sin apps, Electron, `ui` ni `i18n`), su
  ruta en la orden `depcruise` y su lugar en `docs/ARCHITECTURE.md`.
- `src/scene.ts`: `sceneAt(proyecto, instante, material)` da medidas, fondo y elementos, de atrás
  hacia delante. Cada elemento lleva medio, fotograma, las cuatro esquinas de `cornersOf` y los
  reflejos. `instante` admite decimales: la parte entera (+ `1e-6`) decide qué clip se ve; el valor
  entero, qué fotograma de la fuente (`sourceFrameAt`).
- `material` dice si hay mejora hecha en ese punto. Si la hay, el fotograma sale de `masterFrameAt`
  y `placeInBlocks`, en `packages/contracts/src/blocks.ts`, da archivo y posición: lo que hoy cuenta
  `backend/src/pipeline/render/timeline.py:140-151`.
- `src/runs.ts`: `runsOf(proyecto)`, los tramos seguidos de cada medio en orden de uso, para que quien
  lee se adelante.

**No hacer.** Leer archivos ni tocar WebGL aquí.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/scene.test.ts`: montaje vacío (solo
fondo), clip de un fotograma, imagen quieta, marcha atrás, 23,976 en 30, un instante antes y uno
después de cada corte, y más allá del final (nada).

```check
file packages/compositor/package.json
file packages/compositor/src/scene.ts
file packages/compositor/tests/scene.test.ts
file packages/compositor/tests/runs.test.ts
contains packages/contracts/src/blocks.ts "placeInBlocks"
contains .dependency-cruiser.cjs "compositor-package-knows-no-app"
```

### [ ] Fase 2: el pintor

**Objetivo.** La misma escena da los mismos píxeles en cualquier ventana, y hay una prueba que lo
mide.

**Cambios.**

- `src/painter.ts`: `createPainter(gl)`, `paint(escena, texturas)` y `dispose()`. Recibe `<video>`,
  `ImageBitmap` o cuadros crudos. Los shaders van en `src/shaders/`, como módulos de TypeScript.
- El orden de cada elemento es fijo: imagen, quitar color, tabla de color, viñeta, recorte, máscara,
  transformación, opacidad y mezcla. Aquí se escriben imagen, transformación y opacidad; los demás
  planes llenan su paso.
- Trabaja en RGB BT.709 no lineal, como los reproductores. Si algo tiene más de 8 bits, pinta en
  `RGBA16F` y sube los cuadros como `RGB10_A2`: cuatro bytes por píxel, igual que 8 bits.
- Al reducir a menos de la mitad usa mipmaps: sin ellos, un 4K en un cuadro pequeño parpadea. El borde
  de algo girado se suaviza en un píxel; el que cae en píxel entero queda exacto.
- Fondo difuso: `BLUR_BACKGROUND`, calculado a un octavo del tamaño.
- Si la tarjeta pierde el contexto, lo rehace todo y vuelve a pintar la última escena.
- `tests/support/pixels.ts`, **la prueba de píxeles**: abre Electron oculto, pinta casos escritos en
  JSON con imágenes generadas (color liso, rampa, esquinas marcadas) y lee puntos del lienzo. Compara
  a ± 2/255. Sin tarjeta usa SwiftShader. Los planes siguientes suman su archivo en
  `tests/fixtures/`.

**No hacer.** Pasos vacíos para lo que aún no existe. Comparar capturas de pantalla.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/painter.test.ts`: `contain` y `cover` de
16:9 en 9:16, los cuatro cuartos de giro, 45°, los dos reflejos, x 1,08 en el borde, imagen con
transparencia sin halo, 10 bits sin escalones, cada fondo, y pintar 10 000 veces sin crecer en
memoria.

```check
file packages/compositor/src/painter.ts
tested packages/compositor/src/painter.ts
file packages/compositor/tests/support/pixels.ts
file packages/compositor/tests/fixtures/placement.json
```

### [ ] Fase 3: leer el fotograma exacto

**Objetivo.** Quien exporta pide el fotograma 412 y recibe el 412, de un original o de una mejora.

**Cambios.** `apps/desktop/src/preload/frame-reader.ts` (nuevo): un ffmpeg por tramo, que entrega
cuadros crudos en orden.

- Entra con `-ss (n − 0,5)·den/num + videoStart` antes de `-i` y `-fps_mode passthrough`: medio
  fotograma antes, el primero que sale es `n`, sin depender del redondeo del contenedor.
- `rgba` para 8 bits y `x2bgr10le` para más: el ffmpeg incluido lee y escribe los dos.
- Tres cuadros por delante como mucho; si nadie los toma, ffmpeg espera. Los búferes se reutilizan.
- Un salto dentro del mismo medio de menos de 2 s sigue leyendo; uno mayor abre otro proceso. El
  tramo siguiente se abre 1 s antes de hacer falta.
- Una mejora se lee de los másteres de sus bloques, en `ffv1`; nunca de la copia para ver.
- Si salen menos cuadros de los prometidos, repite el último y lo anota; si faltan más de dos, falla
  y nombra el archivo.

**No hacer.** Buscar por segundos redondeados. Dejar un ffmpeg vivo al terminar o al fallar.

**Cierre.** `pnpm exec vitest run frame-reader`, con vídeos que llevan su número pintado: 200
posiciones al azar, la primera y la última, en H.264 con clave cada 30 y cada 250, HEVC de 10 bits,
MKV en milésimas, 23,976 fps, inicio retrasado 0,5 s y un máster de bloque. Cero errores.

```check
file apps/desktop/src/preload/frame-reader.ts
tested apps/desktop/src/preload/frame-reader.ts
```

### [ ] Fase 4: escribir el archivo

**Objetivo.** Un proyecto con giro, imágenes, otra cadencia y mejoras sale en un archivo con sonido.

**Cambios.**

- `services/export-window.ts` (nuevo): ventana oculta con `sandbox: false`, `contextIsolation: true`,
  `nodeIntegration: false` y `backgroundThrottling: false`, página local vacía, y navegar, abrir
  ventanas y salir a la red negados. La del editor sigue igual (`window/create-window.ts:16-22`).
- `apps/desktop/src/preload/compositor.ts` (nuevo): leer, pintar, traer los píxeles con tres
  `PIXEL_PACK_BUFFER` en rueda y dárselos a ffmpeg. Si ffmpeg no toma más, espera: la memoria no crece
  con la duración. La imagen se pinta ya volteada.
- `apps/desktop/src/preload/clip-sound.ts` (nuevo): la cuenta de
  `backend/src/pipeline/encode/cut.py:45-90`, en TypeScript y por muestras. Vale para clips a 1×, los
  únicos que hay por ahora; `audio.md` la cambia por su mezclador.
- `services/encoders.ts` (nuevo): qué codificador usa este equipo. Prueba un cuadro del tamaño real,
  NVENC primero y después software, con las calidades de `backend/src/pipeline/encode/plan.py:78-150`.
  H.264 sale en 8 bits; HEVC y AV1, en 10 si algún medio los tiene. Etiqueta siempre BT.709 de rango
  limitado.
- `services/unfinished-files.ts` (nuevo): apunta cada `<nombre>.part.<ext>` antes de escribirlo y lo
  suelta al terminar. Al arrancar la app se borra solo lo apuntado.
- `ExportService` (`services/export.ts:45-80`) pide primero los bloques, como hoy, y después escribe
  en la ventana en vez de llamar a Python. Cancelar cierra todo en 2 s. Si la ventana cae, el motivo
  es `compositor-lost` y main termina los ffmpeg por su pid.

**No hacer.** Modal, estimación ni reintentos: `exportar-y-proyectos.md`. Abrir contenido ajeno en
esa ventana.

**Cierre.** `pnpm exec vitest run export-window encoders clip-sound unfinished-files` y una
exportación real de 60 s, a 1080p y a 4K, con los umbrales de `pruebas-previas.md`. Montaje de un
fotograma, sin sonido, solo una imagen, 200 clips, cancelar a la mitad y cerrar la ventana a la
fuerza: no quedan procesos ni archivos.

```check
file apps/desktop/src/main/services/export-window.ts
tested apps/desktop/src/main/services/export-window.ts
file apps/desktop/src/preload/compositor.ts
tested apps/desktop/src/preload/clip-sound.ts
file apps/desktop/tests/unit-node/services/encoders.test.ts
tested apps/desktop/src/main/services/unfinished-files.ts
```

### [ ] Fase 5: Python deja de componer

**Objetivo.** Queda un solo camino al archivo, y Python es solo el motor de IA.

**Cambios.**

- Salen `render/{canvas,timeline,framing}.py`, `jobs/{export,compose}.py`, `encode/cut.py`, sus
  pruebas, `export.run` y sus eventos en `packages/contracts/src/backend-protocol.ts`, `protocol.py`
  y `__main__.py`, y en `backend/pyproject.toml` lo que los nombra.
- Sale `services/export-v1.ts`. `project-v1.ts` se queda para migrar proyectos viejos.
- `timeline-cases.json` sigue: Python aún comprueba ahí sus bloques.
- El mismo commit corrige los bloques `check` ya cumplidos que nombran esos archivos: en
  `cimientos-del-editor.md`, las líneas 239 a 250; en `contrato-del-proyecto.md`, los de su fase 5.
- `docs/ARCHITECTURE.md` y `skills/performance/SKILL.md` cuentan el camino nuevo.

**No hacer.** Tocar `encode/{plan,encoders,mux}.py`, `jobs/{encoder_select,final_file}.py` ni
`jobs/stream.py`: los usan los bloques y, hasta el plan 6, la cola vieja.

**Cierre.** `pnpm py:test`, `pnpm py:test:gpu`, `pnpm py:boundaries`, `pnpm test:ts`, `pnpm unused` y
`pnpm plans`. Exportar un montaje con mejoras da el mismo número de fotogramas que antes de este plan.

```check
no-file backend/src/pipeline/render/canvas.py
no-file backend/src/pipeline/render/timeline.py
no-file backend/src/pipeline/jobs/export.py
no-file backend/src/pipeline/jobs/compose.py
absent packages/contracts/src/backend-protocol.ts "export.run"
no-match docs/plans/hito-2/cimientos-del-editor.md /file backend\/src\/pipeline\/render\/canvas/
```
