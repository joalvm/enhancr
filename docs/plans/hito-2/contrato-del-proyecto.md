# Contrato del proyecto, versión 2

## Problema y alcance

- Un clip son dos fotogramas enteros de la fuente (`packages/contracts/src/project.ts:45-60`): no
  caben velocidad ni marcha atrás. `backend/src/pipeline/jobs/export.py:118-137` rechaza todo medio
  que no tenga la medida y la cadencia del lienzo.
- `x` e `y` topan en ±1 (`project.ts:38-40`): un 16:9 que llena 9:16 pide 1,08 y, a 1,5×, 1,87. No
  hay giro ni reflejo.
- La IA es del proyecto entero (`project.ts:79`) y su huella cuenta `numStreams`
  (`recipe.ts:32-37`): tocar un ajuste de rendimiento obliga a procesar otra vez lo mismo.
- No tiene versión ni nombre y admite ids repetidos (`project.ts:70-107`). Nace en MKV y `auto`, que
  prueba HEVC primero (`apps/desktop/src/main/services/projects.ts:37-46`).

Se gana un documento donde partir, recortar o acelerar no cambia ningún fotograma que ya se veía.
Fuera: `markers` y `disabled` (plan 20), `keys` (7), sonido (8), capas (22), `color` (24), texto
(9), `transition` (25), importar (3), pintar y leer másteres (18), pantalla (4) y controles (19).

## Librerías antes que código

Entra `fast-check` 5.0.1 (MIT, 17 de diciembre de 2026), exacta y solo en desarrollo: reduce cada
fallo de una propiedad a su caso mínimo, que a mano habría que escribir. Pide Node 22.12. `zod`, que
ya está, valida y migra. Tiempo y geometría van a mano: son fórmulas cerradas, y ninguna librería de
fechas o de matrices decide dónde corta un clip.

## Fases

### [ ] Fase 1: el tiempo exacto de un clip

**Objetivo.** Una función dice qué fotograma de la fuente se ve, a cualquier velocidad y cadencia.

**Cambios.** `packages/contracts/src/clip-time.ts` (nuevo) sustituye a `playhead.ts`. `timedSchema`:
`start` ≥ 0, en fotogramas de la fuente **sin redondear**; `length`, entero ≥ 1, en fotogramas del
montaje; `speed` 0,1–10 (1); `reversed` y `held` (no). `ε = 1e-6` y `N` son los fotogramas del
medio:

| Función | Regla |
| ------- | ----- |
| `stepOf` | `s = speed × fpsMedio / fpsMontaje`, multiplicando los enteros antes de dividir |
| `sourceFrameAt(d)` | `floor(start + d·s + ε)`; atrás, `ceil(start + (length − d)·s − ε) − 1`; quieto, `floor(start + ε)`. Acotado a `[0, N − 1]`: fuera del clip repite el extremo. `d` admite fracciones: un archivo a otra cadencia pregunta por `n × fpsMontaje / fpsArchivo` |
| `longest` | `ceil((N − start)/s − ε)`. Un clip vale si `0 ≤ start < N` y `length ≤ longest`; quieto, sin tope |
| `splitClip(k)` | `start`, `k` y `start + k·s`, `length − k`. Atrás: `start + (length − k)·s`, `k` y `start`, `length − k`. Quieto: el mismo `start` |
| `trimHead(n)`, `trimTail(n)` | El lado que queda de partir. `n` negativo estira: `floor(start/s + ε)` como mucho hacia el inicio de la fuente y `longest − length` hacia el final |
| `clipFrameOf(f)` | Primer `d` que enseña `f`: `ceil((f − start)/s − ε)`; atrás, `ceil((start + length·s − 1 − f)/s − ε)` |
| `clipStarts`, `timelineFrames`, `clipAt` | Las cuentas de hoy, sumando `length` |
| `continuesSource` | Mismo medio, y `start` del clip siguiente (atrás, del anterior) a ±ε de `start + length·s`, con igual sentido o quieto |
| `masterFrameAt(d, m, fin)` | `i = floor((start + d·s)·m + ε)`; atrás, `ceil((start + (length − d)·s)·m − ε) − 1`. Con `u = min(N, ceil(fin − ε)) − 1`, si `floor(i/m) ≥ u` se ve `u·m` |

- Un máster interpolado ×`m` mezcla los últimos fotogramas del clip con la toma quitada;
  `masterFrameAt` sostiene ahí el original. `fin` es donde acaba en la fuente la cadena de clips que
  se continúan: a menos de 1× el corte cae dentro de un fotograma y, con una simple bandera, la
  mitad izquierda enseñaría una mezcla que el clip entero no tiene. Lo aplica el 18; con IA de
  verdad y sin detección de escena lo comprueba el 5.
- Salen `playhead.ts` y su test: solo lo usa `apps/desktop/src/main/services/projects.ts:127`. En
  `cimientos-del-editor.md`, las líneas 114 a 116 pasan a `file` y `tested` de `clip-time.ts` y
  `file` de su test. `backend/src/pipeline/render/timeline.py:1` dice que copia la versión 1.

**No hacer.** Guardar segundos, redondear `start` ni llevar estas reglas a Python.

**Cierre.** `pnpm exec vitest run packages/contracts/tests/clip-time.test.ts`. Repite a paso 1 los
casos `playhead` de `timeline-cases.json`, que Python sigue usando. Con semilla fija, de 0,1 a 10×,
fuentes de 1 a 120 fps, atrás, quieto y medios de un fotograma: partir, recortar, estirar y 1 000
cortes encadenados no cambian ningún fotograma del original ni del máster. Y a mano:

- 23,976 en 30 da 0, 0, 1, 2, 3, 3, 4, 5; 60 en 30, 0, 2, 4; diez fotogramas a 2× atrás, 9, 7, 5, 3,
  1; un `start` de 0,7 + 0,1 + 0,1 + 0,1 enseña el 1.
- 1 422 fotogramas a 23,976 en 30 dan un `longest` de 1 780 y acaban en el 1 421: con 1 779 se
  perdería. Un medio de 5 a 10× admite un fotograma y rechaza dos.
- `[0, 10)` a ×2, ×3 y ×4 desde 30, 20 y 15 fps, con el archivo a 60, acaba en 19, 29 y 39 si sigue
  el 10, y en 18, 27 y 36 repetidos si sigue el 30 o nada. 48 fotogramas a 24 con ×2 dan 96 a 48
  fps.

```check
file packages/contracts/src/clip-time.ts
tested packages/contracts/src/clip-time.ts
file packages/contracts/tests/clip-time.test.ts
contains packages/contracts/src/clip-time.ts "masterFrameAt"
contains packages/contracts/src/clip-time.ts "continuesSource"
no-file packages/contracts/src/playhead.ts
no-match docs/plans/hito-2/cimientos-del-editor.md /file packages\/contracts\/src\/playhead/
contains package.json "fast-check"
```

### [ ] Fase 2: el encuadre sin tope, con giro y reflejo

**Objetivo.** Una función dice dónde cae cada esquina de un clip en el lienzo.

**Cambios.** `packages/contracts/src/transform.ts` (nuevo) sustituye a `framing.ts`. `lookSchema`:
`fit` `contain` (de fábrica) o `cover`; `zoom` 0,01–100 (1); `x`, `y` ±100 (0); `rotation` en
grados, horario, `(−180, 180]` (0); `flipX`, `flipY` (no). Lienzo `W × H`, medio `w × h`:

| Función | Regla |
| ------- | ----- |
| `canvasSize(ratio, corto)` | Cada lado, `2·round(n·corto / (2·min(a, b)))`: siempre par |
| `placementOf` | Encaje `e = min(W/w, H/h)` en `contain` y `max` en `cover`; con `round(rotation/90)` impar se cambian `w` y `h`. Mide `A = w·e·zoom` por `B = h·e·zoom`, con centro en `W(0,5 + x)`, `H(0,5 + y)` |
| `cornersOf` | Con `y` hacia abajo y `(a, b)` = (−1, −1), (1, −1), (1, 1), (−1, 1): `px = cx + a·A/2·cos θ − b·B/2·sen θ`, `py = cy + a·A/2·sen θ + b·B/2·cos θ` |
| `reframed`, al cambiar de formato | Si la imagen desbordaba a lo ancho, `x′ = x·max(w₂ − 1, 0)/(w₁ − 1)`, con `w₁` y `w₂` el ancho de la caja que la rodea en anchos de lienzo; si no, `x′ = x`. Igual `y`. Sin esto, lo llevado al borde en 9:16 queda fuera en 16:9 |

El encaje usa el `rotation` guardado, nunca el animado: el tamaño no salta al pasar de 45°. El
reflejo invierte la imagen sobre su eje antes de girar y no mueve las esquinas. Salen `framing.ts` y
su test, que nadie importa; `visibleRect` no tiene sustituto. En `cimientos-del-editor.md`, las
líneas 119 y 120 pasan a `transform.ts` y a su test.

**No hacer.** Guardar píxeles, recortar (22) ni animar (7).

**Cierre.** `pnpm exec vitest run packages/contracts/tests/transform.test.ts`, con los casos
`framing` de `timeline-cases.json` en `contain` y estos:

- Con 1080 de lado corto, 16:9 da 1920×1080; 4:5, 1080×1350; 21:9, 2520×1080.
- 1920×1080 en 1080×1920: `contain`, 1080×607,5 desde `y` 656,25; a 90° lo llena y su esquina
  superior izquierda cae arriba a la derecha. `cover`, 3413,33×1920, tapa hasta `x` 1,0802 y, a
  1,5×, 1,8704.
- Un cuadrado de 100 a 45° en 200×200, con `zoom` 0,5: vértice en (100; 29,29).
- En `cover`, `x` 0,25 a 1,5× en 16:9 pasa a 1,8704 en 9:16, y 1,0802 en 9:16 pasa a 0 en 16:9.

```check
file packages/contracts/src/transform.ts
file packages/contracts/tests/transform.test.ts
contains packages/contracts/src/transform.ts "cornersOf"
contains packages/contracts/src/transform.ts "reframed"
no-file packages/contracts/src/framing.ts
no-match docs/plans/hito-2/cimientos-del-editor.md /file packages\/contracts\/src\/framing/
```

### [ ] Fase 3: la huella de la imagen y el pedido congelado

**Objetivo.** La receta solo cambia si cambia la imagen, y Python deja de recibir el documento vivo.

**Cambios.**

- `recipe.ts:32-37`: la huella quita también `numStreams`; `tiling` y `tileSize` se quedan, porque
  las juntas cambian píxeles. Los bloques ya hechos con un modelo cambian de carpeta y no se migran:
  ninguna pantalla los crea todavía.
- `packages/contracts/src/project-v1.ts` (nuevo): los esquemas de hoy sin tocar, `projectV1Schema`
  con `ProjectV1`, `ClipV1` y `MediaItemV1`. Python solo entiende esa forma y `export.ts:10-17` le
  manda el proyecto entero. `project.ts` la reexporta hasta la fase 4.
- Pasan a ella `export.ts:13`, `export:start` (`ipc.ts:90`), `services/export.ts` (45, 121 y 206),
  `services/processing-order.ts` (75 a 98) y sus tests, con `support/processing-harness.ts`. Los
  casos de `project.test.ts` van a `project-v1.test.ts`; allí queda el resumen.

**No hacer.** Cambiar un nombre, un límite o un valor de la versión 1.

**Cierre.** `pnpm exec vitest run packages/contracts/tests apps/desktop/tests/unit-node`. Dos
cadenas que solo difieren en `numStreams` dan la misma receta; si difieren en `sigma`, otra.

```check
contains packages/contracts/src/recipe.ts "numStreams"
matches packages/contracts/tests/recipe.test.ts /"tiling":false}\]/
file packages/contracts/src/project-v1.ts
file packages/contracts/tests/project-v1.test.ts
contains packages/contracts/src/export.ts "projectV1Schema"
contains apps/desktop/src/main/services/processing-order.ts "ProjectV1"
```

### [ ] Fase 4: el documento nuevo, migrado sin riesgo

**Objetivo.** main crea, guarda y abre en versión 2, y lo de hoy se actualiza con copia previa.

**Cambios.** `packages/contracts/src/project.ts`, con `schemaVersion: 2` y todo campo por defecto:

| Campo | Contenido |
| ----- | --------- |
| `name`, `rate` | Hasta 120 caracteres, vacío (el texto lo pone la pantalla); `{ fpsNum, fpsDen }`, 30/1 |
| `media` | Con `kind`. `video`: `width`, `height`, `fpsNum`, `fpsDen`, `frameCount`. `image`: `width`, `height`. `audio`: `sampleRate`, `sampleCount`. `clockOf` lo lleva a `clip-time.ts`: un audio cuenta en muestras y una imagen tiene un fotograma |
| `canvas` | `ratio`, 16:9. `background`: `{ kind: 'color', color }`, `#000000`, o `{ kind: 'blur' }`. `BLUR_BACKGROUND`: el mismo fotograma en `cover` × 1,2, desenfoque con σ del 5 % del lado corto y brillo × 0,55 |
| `tracks` | `[{ kind: 'main', muted, clips }]`. Un clip es `id`, `mediaId`, `steps` (ninguno) y lo de las fases 1 y 2 |
| `output` | Esquema propio: el de `job.ts:110-120` es de la cola vieja. `directory`; `height`, lado corto de `OUTPUT_SIZES`, 1080; `fps`, fracción de hasta 60 o nulo, el del montaje; `container` `mp4`; `videoCodec` `h264`, sin `auto`; `quality` 18; `hardwareEncoder`, sí |
| Se rechaza | Id repetido, medio ausente, audio en la principal, imagen que no esté quieta con `start` 0 y clip que pase de `longest` |
| Resumen | `name`, `ratio` y `rate` en vez de `canvas` |

`packages/contracts/src/project-migrations.ts` (nuevo, puro): `CURRENT_VERSION`; `MIGRATIONS`, una
función por salto que cada plan amplía; y `readProject`, que da el proyecto y su versión de origen,
o por qué no: `newer` o `damaged`. Sin `schemaVersion` es la 1. De 1 a 2, tras
`bringForwardProject`: `ratio` y `height` más cercanos al lienzo, por diferencia de logaritmos, y su
cadencia en `rate`; `start = sourceStart` y `length = ceil((sourceEnd − sourceStart)/s − ε)`;
`framing` en `contain`; una copia de `steps` en cada clip, con ids nuevos. `mkv` con `auto`, el
valor de nacimiento, pasa a `mp4` con `h264`; otro `auto`, a `h264` o, en `webm`, a `av1`.

En `apps/desktop/src/main/services/projects.ts`, `create` solo pone id y fechas y `open` no escribe.
`save` lee antes la versión del disco. Si es menor, copia `project.json` a `project.v1.json`, con su
número y `COPYFILE_EXCL`: una copia que ya estaba se queda, y con cualquier otro fallo no escribe.
Si es mayor, `open` y `save` se niegan sin tocar un byte, y `list` lo omite y lo dice en el
registro. Si falla el temporal (líneas 134 a 140), se borra y queda el original.
`skills/architecture/references/domain-and-disk.md:13` pide `formatVersion`: pasa a `schemaVersion`.

**No hacer.** Adelantar campos de otros planes ni topar `rate`: lo hace quien importa (3). El
guardado solo y la reparación son de `proyecto-a-salvo.md`.

**Cierre.** `pnpm exec vitest run project`. Proyecto vacío, paso agrupado antiguo, lienzo de
1440×1080 (4:3 y 1080), dos clips con mejoras, versión 2 intacta, versiones `CURRENT_VERSION + 1`,
`0` y `"2"`. En carpetas temporales: abrir uno antiguo deja los mismos bytes; el primer guardado,
una copia idéntica que el segundo no cambia. Con una carpeta llamada `project.json.tmp`, que hace
fallar la escritura como un disco lleno, la copia está y el original sigue igual.

```check
contains packages/contracts/src/project.ts "schemaVersion"
contains packages/contracts/src/project.ts "BLUR_BACKGROUND"
absent packages/contracts/src/project.ts "sourceEnd"
file packages/contracts/src/project-migrations.ts
file packages/contracts/tests/project-migrations.test.ts
absent apps/desktop/src/main/services/projects.ts "DEFAULT_CANVAS"
contains apps/desktop/src/main/services/projects.ts "COPYFILE_EXCL"
file apps/desktop/tests/unit-node/services/projects-upgrade.test.ts
```

### [ ] Fase 5: exportar cortes mientras Python componga

**Objetivo.** Un proyecto en versión 2 con cortes y encuadre se exporta con la composición de hoy.

**Cambios.** `apps/desktop/src/main/services/export-v1.ts` (nuevo), `toProjectV1`: lienzo de
`canvasSize` y `rate`; `sourceStart = start`, `sourceEnd = start + length`; `zoom`, `x` e `y`, con
`cover` como `zoom·e_cover/e_contain`; `steps` vacío; salida sin `height` ni `fps`. Lo que no cabe
se rechaza y el error nombra clip y campo: mejoras, velocidad, atrás, quieto, imagen, otra cadencia,
`start` con decimales, giro, reflejo, `x` o `y` fuera de ±1, fondo distinto de negro y `fps`
distinto del montaje. `export:start` vuelve a `projectSchema` e `ipc-export.ts:10-11` traduce antes
de `exports.start`. `ExportService`, sus pruebas con bloques y Python no cambian. El plan 18 borra
traductor, pedido y composición, y ajusta este bloque `check`; `project-v1.ts` se queda para migrar.

**No hacer.** Enseñar a Python la versión 2 ni exportar callando una mejora.

**Cierre.** `pnpm exec vitest run export`: un caso por rechazo, y tres clips que Python aceptaría.

```check
tested apps/desktop/src/main/services/export-v1.ts
contains apps/desktop/src/main/ipc-export.ts "toProjectV1"
```
