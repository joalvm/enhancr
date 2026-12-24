# Medios y lienzo

## Problema y alcance

- Entra un vídeo por vez: `apps/desktop/src/main/ipc.ts:126` devuelve el primero de la selección y
  `window/media-source.ts:7-19` solo conoce once extensiones de vídeo. No hay imágenes ni audio.
- El análisis no lee giro, color, forma del píxel ni instante de inicio
  (`backend/src/pipeline/system/probe.py:22-25`), toma `r_frame_rate` por cadencia y deja
  `frameCount` nulo si el contenedor no lo dice, como MKV y WebM
  (`backend/src/pipeline/system/probe.py:106-120`). Un clip entero pide ese número: con él
  inventado se pierde el final.
- Un móvil graba con cadencia variable y a veces en HDR. Cortado por número de fotograma, el visor y
  el archivo enseñarían imágenes distintas.

Se gana importar de una vez lo que la persona tenga. Cada archivo dice qué es, qué se le hace o por
qué no entra. Fuera: el panel de Medios (`pantalla-del-editor.md`), las filas de Proyecto
(`panel-de-opciones.md`), la onda y las muestras (`audio.md`), pintar (`compositor.md`) y
reencontrar archivos movidos (`proyecto-a-salvo.md`).

## Librerías antes que código

No entra ninguna. El ffprobe incluido lee metadatos y tiempos; el ffmpeg incluido trae `zscale`,
`tonemap`, `bwdif` y `h264_nvenc`; Chromium abre PNG, JPEG, WebP, AVIF y BMP. `mediabunny` 1.66.8
(MPL-2.0, 2026-12-15) lee MP4 y WebM sin salir del renderer, pero no AVI ni MPEG-2: haría falta
ffprobe igual. El análisis va en main: es un proceso y un archivo, sin nada de IA.

## Fases

### [ ] Fase 1: saber qué es cada archivo

**Objetivo.** Cada archivo tiene medidas, cadencia y fotogramas exactos, o un motivo para no entrar.

**Cambios.** `packages/contracts/src/media.ts` suma `mediaFactsSchema`, por clase, y
`apps/desktop/src/main/services/media-probe.ts` (nuevo) lo llena con dos lecturas de ffprobe:
metadatos, y los paquetes del vídeo sin decodificar (`packet=pts,flags`).

| Dato | Regla |
| ---- | ----- |
| Clase | Vídeo, imagen o audio. Un MP3 con carátula (`attached_pic`) es audio. Un GIF de más de un fotograma es vídeo; un WebP o AVIF animado entra quieto |
| Medidas | Como se ven: giro del contenedor en cuartos, en sentido horario, y píxel cuadrado (`ancho × SAR`, redondeado). Una imagen, con su orientación EXIF |
| Fotogramas | Los paquetes sin la marca `D`, que la lista de edición descarta. Nunca segundos × fps |
| Cadencia | La primera de `r_frame_rate`, `avg_frame_rate` y la común más cercana (24000/1001, 24, 25, 30000/1001, 30, 48, 50, 60000/1001, 60, 120) que cumpla en todos, ya ordenados por tiempo, `|tᵢ − t₀ − i·den/num| ≤ 1` tic del contenedor. Si ninguna, `variableRate` |
| Inicio | `videoStart`: lo que tarda el vídeo en empezar respecto al contenedor. Lo usan la lectura exacta y el sonido |
| Color | `hdr` con transferencia `smpte2084` o `arib-std-b67`. Sin datos es SDR |
| Entrelazado | `field_order` distinto de `progressive` y `unknown` |
| Audio | Frecuencia y muestras de la primera pista |
| Identidad | Bytes y fecha de cambio. Si al reabrir son iguales, no se analiza otra vez |

- Da avance por tiempo leído y se detiene en 2 s. Guarda solo los tiempos: 2 h a 60 fps son 432 000
  números.
- «Analizando», «desconocido» y «variable» son estados distintos. Un dato que falta es nulo.
- Sube `schemaVersion`; un medio viejo sin estos datos se analiza al abrir el proyecto.

**No hacer.** Fiarse de `r_frame_rate` ni de dos promedios. Tocar `media:probe`, que aún usa la cola
vieja: lo retira `instalador.md`.

**Cierre.** `pnpm exec vitest run media-probe`, con ffmpeg de verdad: móvil girado 90 y 270;
24000/1001 con marcas en milésimas; cadencia variable; un fotograma; MKV sin cuenta; MP4 cuya lista
de edición quita dos; archivo cortado a la mitad; MP3 con carátula; DV de píxel no cuadrado. El
número coincide con decodificar y contar (`-count_frames`) en todos.

```check
file apps/desktop/src/main/services/media-probe.ts
tested apps/desktop/src/main/services/media-probe.ts
contains packages/contracts/src/media.ts "variableRate"
contains packages/contracts/src/media.ts "videoStart"
```

### [ ] Fase 2: importar varios de una vez

**Objetivo.** Elegir o soltar veinte archivos añade los que valen, en su orden, y explica el resto.

**Cambios.**

- `packages/contracts/src/ipc.ts`: `files:pickMedia`, con varios a la vez; `media:import`, con id de
  pedido; `media:cancelImport`; y el evento `media:importing`, con archivo, etapa y avance.
- `services/media-import.ts` (nuevo): analiza dos a la vez y entrega en el orden de la selección
  aunque terminen en otro. Un solo final por pedido. Un fallo nombra su archivo y no arrastra a los
  demás. El mismo archivo dos veces es un solo medio. De una carpeta entran sus archivos, sin las de
  dentro, por nombre. Hasta 500 por pedido.
- El primer vídeo pone `rate`, el reloj del montaje, si todavía no hay clips: su cadencia exacta. Si
  pasa de 60, se divide entre el menor entero que la baje (120000/1001 da 60000/1001; 240 da 60). Si
  baja de 10, queda en 30. El formato no cambia: sigue en 16:9 hasta que la persona elija otro.
- `media-source.ts` suma imágenes y audio, y `media://` sirve solo lo que main registró al importar
  o al abrir, no cualquier ruta con esa extensión.
- Cada medio con imagen guarda una miniatura de 320 px de su primer fotograma en `thumbs/`.

**No hacer.** Copiar los originales al proyecto. Crear un proyecto si ningún archivo vale.

**Cierre.** `pnpm exec vitest run media-import`: veinte con tres malos; respuestas en otro orden;
cancelar a mitad; una carpeta con otra dentro; un `.txt` renombrado a `.mp4`; un archivo sin
permiso; primero una imagen, después un vídeo a 23,976.

```check
file apps/desktop/src/main/services/media-import.ts
tested apps/desktop/src/main/services/media-import.ts
contains packages/contracts/src/ipc.ts "files:pickMedia"
contains packages/contracts/src/ipc.ts "media:cancelImport"
```

### [ ] Fase 3: convertir a la vista

**Objetivo.** Lo que no se puede cortar o ver tal cual se prepara, y se dice qué y por qué.

**Cambios.** `services/media-convert.ts` (nuevo), una conversión a la vez y todos los motivos en una
pasada. `apps/desktop/src/renderer/media/can-play.ts` (nuevo) prueba el original en un `<video>`
oculto: si en 5 s no pinta el primer y el último fotograma, pide copia.

| Motivo | Qué se hace | De dónde se lee |
| ------ | ----------- | --------------- |
| Cadencia variable, GIF | Cadencia fija: la común a menos del 1 % de la media o, si ninguna, 30. Cada fotograma es el más cercano en el tiempo | Todo, de la conversión |
| HDR | `zscale` y `tonemap` a BT.709 de 8 bits | Todo, de la conversión |
| Entrelazado | `bwdif`, un fotograma por cuadro | Todo, de la conversión |
| Giro que no es de 90° | Se aplica | Todo, de la conversión |
| Chromium no lo reproduce: MPEG-2, DV, ProRes, HEVC sin tarjeta | Copia para ver, con los mismos fotogramas y lado corto de 1080 como mucho | Visor, de la copia; IA y archivo, del original |

- H.264 de 8 bits con calidad 14, una clave cada 15 y sin sonido: el sonido sale siempre del
  original. Va en `converted/` del proyecto, primero como `.part`; antes del nombre final se cuentan
  sus fotogramas.
- El medio dice «Cadencia variable: se prepara a 30 fps», su avance y «Cancelar». Hasta terminar no
  se puede poner en el montaje, porque su número de fotogramas cambia. Una copia para ver no espera:
  se edita con el fotograma quieto.
- Exige libre lo que pesa el original más 500 MB, y para con menos de 200. Sin sitio, dice cuánto
  falta. Si el original cambia de identidad, la conversión se rehace.

**No hacer.** Convertir por tener otra cadencia, otro tamaño o cuatro cuartos de giro: eso lo resuelve
el contrato. Convertir sin decirlo.

**Cierre.** `pnpm exec vitest run media-convert can-play`. Con `pnpm dev`: un vídeo variable de móvil
dura lo mismo, ± 1 fotograma, y un destello con pitido cae a menos de 20 ms al principio y al final;
uno HDR; uno MPEG-2; cancelar a mitad y mirar que no quede nada; un disco lleno simulado.

```check
file apps/desktop/src/main/services/media-convert.ts
tested apps/desktop/src/main/services/media-convert.ts
file apps/desktop/src/renderer/media/can-play.ts
tested apps/desktop/src/renderer/media/can-play.ts
```

### [ ] Fase 4: formato, fondo y márgenes

**Objetivo.** Hay una acción para cada cosa del lienzo, igual desde el visor que desde el panel.

**Cambios.** `packages/contracts/src/canvas.ts` (nuevo, puro):

- `RATIO_CHOICES`, en este orden: 16:9, 4:3, 21:9, 1:1, 9:16, 4:5 y 3:4.
- `withRatio(proyecto, formato)` pasa cada clip por `reframed`, de `contrato-del-proyecto.md`. No toca
  duración, cadencia, `zoom` ni mejoras. `reframed` pone en 0 lo que ya no desborda: volver con el
  menú no recupera la posición; Ctrl Z, sí.
- `withBackground`: color `#RRGGBB` o difuso.
- `safeArea(formato)`: dos rectángulos centrados, al 93 % para la acción y al 90 % para los textos,
  las cifras de EBU R 95.

`packages/contracts/src/settings.ts` suma `safeMargins`, apagado: es de la persona, no del proyecto,
y nunca sale en el archivo.

**No hacer.** Tamaño ni fps: se eligen al exportar. Cambiar el formato por importar un vertical.

**Cierre.** `pnpm exec vitest run packages/contracts/tests/canvas.test.ts`: proyecto vacío, imagen,
clip girado, clip a 1,5× en el borde, los siete formatos ida y vuelta, y un color mal escrito.

```check
file packages/contracts/src/canvas.ts
file packages/contracts/tests/canvas.test.ts
contains packages/contracts/src/settings.ts "safeMargins"
```
