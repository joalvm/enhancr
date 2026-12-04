# Editor de cortes: recortar y unir con precisión de fotograma

## Dolor de hoy

enhancr procesa siempre el vídeo entero, tal cual llega. Hoy:

- quitar el principio y el final de una grabación;
- dejar solo tres momentos de una hora;
- juntar dos capítulos antes de mejorarlos.

Todo eso pide otro programa (CapCut, un editor de vídeo) y exportar antes, con una pérdida de
calidad que luego se mejora. Mientras tanto, una hora de GPU se gasta en lo que se iba a tirar.

Lo que ya hay:

- `JobSpec` (`packages/contracts/src/job.ts`) solo admite un tramo en `preview`, sin sonido.
- El backend corta un clip en `render/chain.py` (`LOADED[start:end]`, línea ~37) y carga una sola
  fuente (`render/steps.py`, `load`, con `LWLibavSource`).
- El mux de `jobs/execute.py` (línea ~166) toma el sonido de esa única fuente.
- El transporte (`features/workspace/viewer/Transport*.tsx`) muestra el fotograma actual
  (`TransportFrames`, `time × fps`), pero no avanza fotograma a fotograma ni hace zoom: la línea de
  tiempo es un `Seek` de todo el vídeo.
- La cadena exige al menos un paso (`SubmitBlock` `needsStep` en `workspace/lib/steps.ts`).

## Ganancia

Un modo **Cortar** en el escenario cambia el transporte por una línea de tiempo con zoom desde el
vídeo entero hasta el fotograma suelto. En ella se divide en el cabezal, se borran tramos, se
ajustan bordes fotograma a fotograma, se reordenan y se añaden otros vídeos al final, con deshacer.
El trabajo procesa solo lo que queda, unido y con su sonido. La mejora se aplica al resultado, o
se exporta sin mejoras.

## Decisiones

- **Dentro del editor, no en otra pantalla.** El corte es parte de la receta de un trabajo: el
  inspector y la cola no cambian. Una pantalla aparte duplicaría visor y transporte.
- **El corte vive en fotogramas de la fuente**, como `preview`: es lo que VapourSynth corta sin
  ambigüedad. El tiempo solo es para mostrar.
- **Unir exige mismo tamaño y cadencia** que el primer vídeo. Un vídeo distinto se rechaza con el
  motivo. Adaptar tamaños y cadencias (letterbox, conversión) es otro plan.
- **Solo cadencia constante.** Con cadencia variable, el fotograma del reproductor y el de
  VapourSynth no coinciden. Si el sondeo la detecta, el editor avisa que los cortes son
  aproximados.

## Fuera

- Varias pistas, transiciones, texto, música, velocidad: no es un editor general.
- Forma de onda del sonido en la línea de tiempo (ver librerías).
- Adaptar vídeos de distinto tamaño o cadencia al unir.

## Librerías antes que código

| Pieza                 | Candidata                        | Versión | Licencia     | Publicada  | Decisión | Motivo                                                                                                 |
| --------------------- | -------------------------------- | ------- | ------------ | ---------- | -------- | ------------------------------------------------------------------------------------------------------ |
| Línea de tiempo       | `@xzdarcy/react-timeline-editor` | 1.0.0   | MIT          | 2026-01-25 | no entra | Pensada para animación multipista, en segundos y no en fotogramas, y pinta con funciones por prop (`getActionRender`), que la regla de composición prohíbe. |
| Forma de onda         | `wavesurfer.js`                  | 8.1.1   | BSD-3-Clause | 2026-11-24 | no entra | Decodifica todo el audio en el renderer: con una hora de vídeo son cientos de MB. Si se quiere, picos calculados por ffmpeg en el backend, en otro plan. |
| Deshacer / rehacer    | `zundo`                          | 2.3.0   | MIT          | 2024-11-17 | no entra | Más de doce meses sin publicar; el historial de una lista de tramos es una pila con tope.               |
| Avance por fotograma  | `requestVideoFrameCallback`      | —       | —            | —          | nativo   | Chromium lo trae: dice qué fotograma se pintó y permite ir a uno exacto.                               |
| Cortar y unir vídeo   | VapourSynth (`std.Splice`)       | —       | —            | —          | ya está  | Corta y une por índice de fotograma, en el mismo grafo que la mejora.                                  |
| Cortar y unir sonido  | ffmpeg (`atrim`, `concat`)       | —       | —            | —          | ya está  | El mux ya llama a ffmpeg; solo cambia el filtro.                                                       |

## Dónde vive cada pieza

- La lista de tramos cruza renderer → main → backend: `editSegmentSchema` y `edit` en `jobSpecSchema`
  (`packages/contracts/src/job.ts`).
- Las operaciones sobre la lista (dividir, borrar, recortar borde, mover, totales, pasar de
  fotograma editado a fotograma de fuente) son lógica pura del editor:
  `apps/desktop/src/renderer/features/timeline/lib/edit-list.ts`.
- La escala del zoom (píxeles por fotograma, marcas de la regla) no sabe de vídeo: va con la
  primitiva `Timeline` en `packages/ui` (`src/lib/timeline-scale.ts`).
- El modo Cortar y su estado con historial son del editor: `features/timeline/`, leído por
  `features/workspace/viewer/`.

## Fases

### [ ] Fase 1: un trabajo puede cortar y unir tramos, con su sonido

**Objetivo.** Un `JobSpec` con `edit.segments: [{ path, start, end }, …]` renderiza esos tramos
seguidos, de uno o varios archivos, y el resultado lleva el sonido de esos mismos tramos alineado.
La cadena de mejoras se aplica al clip unido. La vista previa (`preview`) cuenta fotogramas del
clip unido.

**Cambios.**

- `packages/contracts/src/job.ts`: `editSegmentSchema` (`path`, `start`, `end`, con `end > start`);
  `edit: z.object({ segments: z.array(editSegmentSchema).min(1) }).optional()` en `jobSpecSchema`.
  `inputPath` sigue siendo el primer tramo (nombre de salida, sondeo). Test en
  `packages/contracts/tests/job.test.ts`.
- `backend/src/pipeline/render/plan.py`: lleva los tramos al plan.
- `backend/src/pipeline/render/steps.py` (`load`) y `render/chain.py`: con tramos, carga cada
  archivo una vez y une los cortes con `core.std.Splice`. Si tamaño, formato o cadencia difieren,
  falla con `bad-request` y el motivo. Después aplica `preview` y la cadena como hoy.
- `backend/src/pipeline/jobs/execute.py`: con tramos, el mux recibe cada archivo y un
  `filter_complex` con `atrim` por tramo (de fotogramas a segundos con la cadencia) y `concat`.
  Subtítulos, capítulos y adjuntos no se copian, y el log lo dice. Los fotogramas prometidos son
  la suma de los tramos.
- `backend/tests/`: el plan con tramos, los argumentos de ffmpeg y la cuenta prometida.

**No hacer.** No tocar la interfaz. No adaptar vídeos distintos.

**Cierre.** `pnpm verify`. A mano: un `job.run` con dos tramos de un vídeo y uno de otro da un
archivo con la suma exacta de fotogramas (`ffprobe -count_frames`) y el sonido sincronizado en cada
unión.

```check
contains packages/contracts/src/job.ts "editSegmentSchema"
contains backend/src/pipeline/render/chain.py "Splice"
contains backend/src/pipeline/jobs/execute.py "atrim"
matches backend/tests /segments/
```

### [ ] Fase 2: la lista de tramos y su historial

**Objetivo.** El editor tiene un modelo de cortes probado:

- dividir en un fotograma;
- borrar un tramo;
- mover el borde de un tramo (sin pasar del vecino ni bajar de un fotograma);
- reordenar;
- añadir un vídeo al final;
- total de fotogramas;
- pasar de un fotograma del resultado a su archivo y fotograma de origen.

Deshacer y rehacer con tope de 100 pasos.

**Cambios.**

- `apps/desktop/src/renderer/features/timeline/lib/edit-list.ts` (nuevo): las operaciones como
  funciones puras sobre una lista inmutable.
- `apps/desktop/src/renderer/features/timeline/timeline.slice.ts` y su store (nuevos): la lista, el
  tramo elegido, el zoom y el historial (pasado, presente, futuro). Abrir otro vídeo lo vacía.
- `apps/desktop/tests/unit-node/renderer/edit-list.test.ts` (nuevo): cada operación y sus bordes.

**No hacer.** Sin interfaz todavía.

**Cierre.** `pnpm verify`.

```check
file apps/desktop/src/renderer/features/timeline/lib/edit-list.ts
tested apps/desktop/src/renderer/features/timeline/lib/edit-list.ts
file apps/desktop/src/renderer/features/timeline/timeline.slice.ts
```

### [ ] Fase 3: línea de tiempo con zoom hasta el fotograma

**Objetivo.** Una primitiva `Timeline` de `@enhancr/ui`, sin dominio, que pinta:

- una regla con marcas que se adaptan al zoom: horas y minutos lejos, segundos, y cada fotograma
  con su número cuando caben 12 px por fotograma;
- tramos como bloques con miniaturas;
- el cabezal.

El zoom va de «todo cabe» a 24 px por fotograma, con Ctrl + rueda (centrado en el puntero), `+` /
`−` o un deslizador. Al reproducir, la vista sigue al cabezal.

**Cambios.**

- `packages/ui/src/lib/timeline-scale.ts` (nuevo): de zoom y ancho a píxeles por fotograma, a qué
  fotograma cae un píxel y qué marcas dibujar; tests en `packages/ui/tests/`.
- `packages/ui/src/components/media/` (nuevos):
  - `Timeline`, el contenedor con desplazamiento horizontal;
  - `TimelineRuler`;
  - `TimelineSegment`, que se elige, se arrastra y tiene asas en los bordes que saltan de
    fotograma en fotograma;
  - `TimelinePlayhead`.

  Las miniaturas son `Thumbnail` (`media://…#t=`) cargadas solo para lo visible. Es composición
  en árbol: los tramos son hijos, no una función que pinta. Todo con tokens: tramo `surface-raised`,
  elegido `surface-selected` con `hairline-selected`, cabezal `accent-solid`.
- Teclado completo en la primitiva: los tramos son una lista con flechas; las asas se mueven con
  flechas, de un fotograma en un fotograma, y de un segundo con Mayús.

**No hacer.** No leer el store desde la primitiva: todo entra por props. No dibujar forma de onda.

**Cierre.** `pnpm verify` (incluye el test de la escala). Revisión visual en la fase 4.

```check
file packages/ui/src/lib/timeline-scale.ts
tested packages/ui/src/lib/timeline-scale.ts
file packages/ui/src/components/media/Timeline.tsx
```

### [ ] Fase 4: el modo Cortar en el escenario

**Objetivo.** «Cortar» (C) en la barra del visor cambia el transporte por la línea de tiempo bajo
la imagen. La tira de la cola sigue debajo. Reproducir salta lo borrado. Los atajos:

| Tecla                | Acción                     |
| -------------------- | -------------------------- |
| ← / →                | un fotograma               |
| Mayús + ← / →        | un segundo                 |
| S                    | dividir en el cabezal      |
| Supr                 | borrar el tramo elegido    |
| Ctrl Z / Ctrl Mayús Z | deshacer / rehacer        |
| + / −                | zoom                       |

La tarjeta de *Entrada* del inspector resume «3 cortes · 00:42 de 59:00». Ir a un fotograma pide
el tiempo `(f + 0,5) / fps`, y `requestVideoFrameCallback` confirma el fotograma pintado.

**Cambios.**

- `features/workspace/viewer/ViewerToolbar.tsx`: el botón Cortar; `Viewer.tsx` monta la línea de
  tiempo en lugar de `Transport` en ese modo.
- `features/timeline/` (componentes del modo): la línea de tiempo conectada al store, la barra con
  Dividir, Borrar, Deshacer, Rehacer y el zoom, y el salto de lo borrado al reproducir.
- `features/workspace/inspector/body/SourceCard.tsx`: el resumen del corte.
- Aviso si el vídeo tiene cadencia variable (con el dato del sondeo).
- `packages/i18n/src/lang/{en,es}/timeline.json` (namespace nuevo, registrado en
  `resources.ts`): textos y nombres accesibles.
- Los atajos en la tabla de atajos si el plan de accesibilidad ya la creó; si no, con
  `useShortcut` como los demás.

**No hacer.** No tocar la vista previa: sigue previsualizando desde la posición, sobre el resultado
del corte.

**Cierre.** `pnpm verify`. Con `pnpm dev`, con un vídeo de 24 fps:

1. Llegar con zoom a ver cada fotograma.
2. Dividir en el 412 y borrar lo anterior.
3. Mover el borde a 413 con →.
4. Deshacer tres veces vuelve al vídeo entero.

```check
file packages/i18n/src/lang/es/timeline.json
contains apps/desktop/src/renderer/features/workspace/viewer/ViewerToolbar.tsx "timeline"
contains apps/desktop/src/renderer/features/workspace/inspector/body/SourceCard.tsx "segments"
```

### [ ] Fase 5: unir otros vídeos

**Objetivo.** En la línea de tiempo, «Añadir vídeo» (o soltarlo sobre ella) pone otro vídeo al
final como un tramo nuevo. Si su tamaño o cadencia no coinciden con el primero, no entra y se dice
por qué. Al reproducir, el visor pasa de un archivo al siguiente en la unión; en la vista puede
haber un instante de carga, el archivo final es exacto.

**Cambios.**

- `features/timeline/lib/edit-list.ts`: comprobación de compatible contra el primer tramo, con
  motivo; tests.
- El modo Cortar: botón y soltar sobre la línea de tiempo, con el sondeo que ya existe
  (`media:probe`).
- El reproductor del escenario: cambia de `src` en el borde entre archivos y sigue.
- `timeline.json` en/es: `addClip`, `clipIncompatible`.

**No hacer.** No adaptar tamaño ni cadencia.

**Cierre.** `pnpm verify`. Con `pnpm dev`: unir dos capítulos del mismo origen y reproducir la
unión.

```check
contains apps/desktop/src/renderer/features/timeline/lib/edit-list.ts "compatible"
contains packages/i18n/src/lang/es/timeline.json "addClip"
```

### [ ] Fase 6: enviar el corte a la cola, con o sin mejoras

**Objetivo.** «Procesar ahora» y «Añadir a la cola» envían el corte. Las estimaciones de *Salida*
usan el total de fotogramas, y la tarjeta y el detalle de la cola muestran «3 cortes · 00:42». Con
un corte y sin pasos se puede enviar, y la salida se codifica con el formato elegido: «Exportar
sin mejoras».

**Cambios.**

- `features/workspace/store/run-actions.ts`: el `JobSpec` lleva `edit` si hay cortes.
- `features/workspace/lib/steps.ts`: `needsStep` no bloquea si hay corte. El botón principal dice
  «Exportar» en ese caso.
- `features/workspace/lib/estimate.ts`: fotogramas = total del corte; test.
- `features/queue/lib/details.ts` y la tarjeta: el resumen del corte; `queue.json` en/es: `segmentsCount`.
- Backend: un trabajo sin pasos y con `edit` solo corta, une y codifica; test.

**No hacer.** No guardar el corte en un preajuste: es de un vídeo, no de una receta.

**Cierre.** `pnpm verify`. Con `pnpm dev`: cortar tres momentos, «Exportar» sin pasos. El archivo
dura lo previsto y el sonido va en su sitio en las dos uniones.

```check
contains apps/desktop/src/renderer/features/workspace/store/run-actions.ts "edit:"
contains apps/desktop/src/renderer/features/workspace/lib/estimate.ts "segments"
contains packages/i18n/src/lang/es/queue.json "segmentsCount"
```
