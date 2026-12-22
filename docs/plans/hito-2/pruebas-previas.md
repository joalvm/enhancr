# Pruebas previas: cuatro medidas antes de construir

## Problema y alcance

Cuatro decisiones del hito se apoyan en medidas que faltan, o hechas con vídeo sintético y una sola
pasada. Si una falla con el editor ya escrito, se rehacen varios planes.

| Decisión | Lo que se sabe | Lo que falta |
| -------- | -------------- | ------------ |
| Cómo suena un corte | Con dos `<video>` alternados la imagen cambia en ±17 ms y 2 de 20 cortes saltan un fotograma | Hueco, clic y desfase del sonido |
| Un compositor WebGL2 para el visor y el archivo | 74,7 fps a 1080p y 27,9 a 4K con tres capas; los filtros de ffmpeg, 41,7 y 14,5. De 13,4 ms por fotograma, 8,3 son leer y 1,1 la GPU | Material real, 10 bits, ventana aislada y parecido entre visor y archivo |
| Cómo llega el motor a otro equipo | `runtime/` ocupa 9,3 GB en 2 421 archivos | Qué se usa y qué se puede redistribuir |
| De dónde salen las imágenes de la tira | Buscar un fotograma cuesta 16 ms con clave cada 30 y 134 ms cada 250 | Tiempo y disco para 18 000 imágenes |

Se gana que los planes 18, 4, 8, 20 y 15 arranquen con su ruta elegida y una cifra. Fuera: escribir
producto. Pintar y exportar es de `compositor.md`; reproducir, de `pantalla-del-editor.md`; la tira,
de `corte-al-fotograma.md`; el paquete, de `instalador.md`. Reglas de las cuatro medidas:

- El umbral es el de este plan y no se mueve después de medir. Si no se cumple, rige la alternativa
  escrita aquí, y el mismo commit corrige el plan que contaba con ello.
- Tres pasadas seguidas por caso. Decide la peor, no la media.
- `docs/decisions/` no existe: nace aquí con `pruebas-previas.md`. Cada sección lleva pregunta,
  umbral, equipo y versiones, material con su códec y su cadencia, comandos exactos, resultado en
  tabla, veredicto y qué cambia.
- El código de medir es desechable: vive fuera del repo y no entra a `main`. Entra el resultado.

## Librerías antes que código

No entra ninguna. Bastan ffmpeg, Electron, WebGL2, Web Audio y `Get-Process`, que ya están, y el
código se tira. Las alternativas tampoco piden una.

## Fases

### [ ] Fase 1: cómo suena un corte

**Objetivo.** Queda elegida la ruta del sonido del visor: el de dos `<video>` alternados (A) o audio
decodificado aparte y programado en Web Audio, con los `<video>` mudos (B).

**Cambios.** `docs/decisions/pruebas-previas.md` (nuevo), sección 1. Las dos rutas entran en el
mismo grafo y un `AudioWorkletNode` guarda las muestras mezcladas. La imagen lleva dibujado su
número de fotograma y se lee en `requestVideoFrameCallback`. En B, ffmpeg saca PCM por ventanas de
10 s y `AudioBufferSourceNode.start(cuándo, desde, cuánto)` las encadena.

| Qué se mide | Umbral |
| ----------- | ------ |
| Hueco o solape en el corte | ≤ 1 ms: 48 muestras a 48 kHz |
| Clic: mayor salto entre dos muestras a ±5 ms del corte | ≤ 2 veces el mayor del propio tono |
| Clip dividido sin quitar nada, frente al clip sin dividir | ≤ 1/32 768 en cada muestra |
| Desfase entre imagen y sonido | ≤ medio fotograma del montaje, 16,7 ms a 30 fps; tras 10 min sin cortes, ≤ 1 |
| 20 cortes seguidos, de 1 s cada uno | 20 sin fotograma saltado ni repetido |
| Clip de 2 fotogramas a 30 fps entre dos largos | Se ven los 2 y suena 66,7 ± 1 ms |
| De pulsar reproducir a oír | ≤ 150 ms |
| Memoria del audio de un medio de 60 min | ≤ 200 MB; entero en PCM serían 1,4 GB |

Material: tono de 440 Hz cortado en períodos enteros, para que la onda ideal no salte; voz; 44,1 y
48 kHz; mono; vídeo sin audio; 23,976 fps en un montaje a 30. Si A cumple todo, se usa A, que tiene
menos piezas; si solo cumple B, B. Si ninguna, ffmpeg mezcla el montaje en una sola pista, que se
rehace al editar, y la imagen sigue el reloj del sonido. Si lo que falla es la imagen, el clip
siguiente espera parado en su primer fotograma desde 1 s antes; si no basta, `VideoDecoder`.

**No hacer.** Medir a oído ni por el altavoz. Tapar un clic con un fundido.

**Cierre.** `pnpm plans` con la fase marcada. `git show --stat HEAD` solo enseña archivos de
`docs/`. Repetir los comandos anotados da el mismo veredicto.

```check
file docs/decisions/pruebas-previas.md
contains docs/decisions/pruebas-previas.md "## 1. Sonido en los cortes"
matches docs/decisions/pruebas-previas.md /Veredicto 1: (cumple|no cumple)/
```

### [ ] Fase 2: el compositor con material de verdad

**Objetivo.** Se sabe si un solo pintor sirve al visor y al archivo fuera del caso sintético.

**Cambios.** Sección 2. Se pintan tres capas con giro, opacidad y una tabla de color de 33³ en la
ventana oculta que usará la exportación: `sandbox: false`, `contextIsolation: true`,
`nodeIntegration: false` y página local vacía. La ventana del editor no cambia
(`apps/desktop/src/main/window/create-window.ts:16-22`).

| Qué se mide | Umbral |
| ----------- | ------ |
| Exportar con `h264_nvenc` | ≥ 60 fps a 1080p y ≥ 24 a 4K |
| Exportar a 1080p desde `ffv1` de 10 bits | ≥ 30 fps |
| Los filtros de ffmpeg con el mismo material y día | El compositor no queda por debajo |
| Ventana aislada frente a otra sin aislar | ≤ 5 % más lenta |
| Visor y archivo antes de codificar, 20 fotogramas por material | Media ≤ 1/255 por canal y 99,9 % de los píxeles a ≤ 3/255 |
| Copia H.264 frente al máster `ffv1` del mismo bloque | Media ≤ 2/255 |
| Número de fotograma en visor, archivo y máster | Igual en 200 posiciones al azar, la primera y la última |
| Memoria entre el minuto 1 y el 10 | Crece ≤ 100 MB |

Material: el máster de un bloque real (`backend/src/pipeline/jobs/block.py:42-48`); H.264 de cámara
a 1080p; HEVC de 10 bits a 4K; vertical con giro en el contenedor; 23,976 fps en un montaje a 30; un
MP4 cuya lista de edición salta los primeros fotogramas; un vídeo de un fotograma; BT.601 y BT.709,
en rango limitado y completo. La página oculta no alcanza `require` ni `process`, y se le niegan
navegar y abrir ventanas.

Alternativas. Lectura lenta: cuadros en `yuv420p` o `yuv420p10le` en vez de RGBA, y después
decodificar en la tarjeta. Colores distintos: los dos caminos suben planos YUV y los convierte el
mismo shader; el visor los saca con `VideoFrame.copyTo`. Número distinto con lista de edición: el
medio guarda cuántos saltar y se corrige `medios-y-lienzo.md`. Si con todo 1080p no llega a 30 fps,
`compositor.md` se reescribe con filtros de ffmpeg antes de empezarlo.

**No hacer.** Comparar capturas de pantalla: se leen los píxeles del lienzo.

**Cierre.** `pnpm plans` con la fase marcada. La tabla tiene una fila por material y por umbral.

```check
contains docs/decisions/pruebas-previas.md "## 2. Compositor con material real"
matches docs/decisions/pruebas-previas.md /Veredicto 2: (cumple|no cumple)/
```

### [ ] Fase 3: cuánto pesa el motor y qué se puede repartir

**Objetivo.** Cada pieza de `runtime/` tiene decisión: incluir, descargar al preparar, pedir a la
persona o quitar.

**Cambios.** Sección 3: una fila por pieza con bytes, SHA-256, origen, versión, licencia, cláusula
de redistribución, si se carga y la decisión. Punto de partida, en MB de 10⁶ bytes:

| Parte | Hoy | Dato previo, por confirmar |
| ----- | --- | -------------------------- |
| `plugins/`, familia `nvinfer_10` con CUDA y cuDNN | 3 599 | Nada de lo que la app carga la nombra |
| `plugins/vsmlrt-cuda/`, familia `nvinfer_11` | 3 992 | `vstrt_rtx.dll` solo nombra `tensorrt_rtx_1_7.dll`, de 229 |
| Los demás plugins | 315 | La app no carga `vsort`, `vsncnn`, `onnxruntime`, `DirectML` ni `fmtconv` |
| `engines/` | 493 | Compilados para esta tarjeta: no viajan |
| `models/` | 448 | Dos son CC BY-NC-SA (`models/catalog.py:67`, `models/catalog.py:79`) |
| `bin/` | 348 | ffmpeg con `--enable-gpl --enable-version3` y sin `--enable-nonfree` |
| `vs-portable/` | 132 | 28 son descargas que quedaron en `vs-temp-dl` |

No nombrar un archivo no prueba que sobre: se listan los módulos cargados de `VSPipe.exe`,
`tensorrt_rtx.exe` y `ffmpeg.exe` mientras corren las ocho mejoras, un motor nuevo y una
exportación, y todo se repite solo con ellos. Falta la licencia de ffmpeg, NVIDIA, VapourSynth, los
plugins y los modelos: se lee cada una en su origen. Se prueba si el Python de `vs-portable/`
arranca `pipeline` sin `backend/.venv` (210 MB) en una cuenta limpia, y qué queda en pie sin red,
sin modelos y sin NVIDIA.

Umbrales: con la compresión LZMA del instalador, ≤ 400 MB sin IA y ≤ 1 GB con ella; motor de IA
instalado ≤ 2 GB; ninguna descarga > 1,9 GB por archivo. Decide la primera regla que se cumpla:

1. No se carga: se quita.
2. Sin licencia escrita, o no comercial: fuera del paquete y de la descarga.
3. Se puede redistribuir y el instalador cabe en 1 GB: se incluye.
4. Se puede redistribuir y no cabe: se descarga al preparar y se comprueba su SHA-256.
5. No se puede, pero su dueño la ofrece sin cuenta: se descarga de su sitio tras aceptar la
   licencia.
6. No hay otra forma: se pide a la persona, con los pasos.

Si el motor pasa de 2 GB o cae en la regla 6, el instalador sale sin IA y el editor funciona sin
ella. Un modelo que caiga en la regla 2 sale también del catálogo, en `ajustes-y-modelos.md`. Lo que
cargue otra generación de tarjeta no se puede probar aquí: queda escrito como duda.

**No hacer.** Borrar nada de `runtime/`, empaquetar ni dar una licencia por supuesta.

**Cierre.** `pnpm py:test:gpu`, sin pruebas omitidas, en un worktree cuya `runtime/` solo tiene lo
cargado: `backend/tests/conftest.py:14` fija la del árbol. Las filas suman `runtime/` al byte.

```check
contains docs/decisions/pruebas-previas.md "## 3. Peso y licencias del motor"
contains docs/decisions/pruebas-previas.md "tensorrt_rtx_1_7.dll"
matches docs/decisions/pruebas-previas.md /Veredicto 3: (cumple|no cumple)/
```

### [ ] Fase 4: las imágenes de la tira

**Objetivo.** Se sabe si cada fotograma puede tener su imagen, dónde se guarda y cuánto tarda.

**Cambios.** Sección 4. ffmpeg saca cada fotograma a 112 px de alto, el doble de los 56 de la tira.
Se comparan archivos sueltos, láminas de 100 y no guardar nada, en JPEG y WebP. Material: 10 min a
1080p30 (18 000 imágenes), 10 min a 4K60 en HEVC, clave cada 250, 23,976 fps, vertical y un vídeo de
un fotograma.

| Qué se mide | Umbral |
| ----------- | ------ |
| Primera imagen tras importar | ≤ 300 ms |
| 64 celdas exactas: ventana de 2 560 px a 40 px por fotograma | ≤ 500 ms |
| Las 18 000 imágenes, en segundo plano | ≤ 60 s y el visor no pierde ningún fotograma de 300 |
| Disco por 10 min a 30 fps | ≤ 100 MB |
| La imagen `i` es el fotograma `i` | En 200 posiciones al azar, la primera y la última |

Si no se cumplen el total o el disco: una imagen por segundo para ver de lejos, y las exactas de lo
visible al acercar, solo en memoria y con 500 de tope. `skills/performance/SKILL.md:58-60` prohíbe
hoy sacar fotogramas a disco: si gana el disco, `corte-al-fotograma.md` cambia esa regla en el
commit que cree `services/strip.ts`; si gana la memoria, la regla se queda.

**No hacer.** Escribir el servicio. Dar por buena la imagen vecina: el corte se decide mirando esa.

**Cierre.** `pnpm plans` con la fase marcada. Cada «no cumple» del documento nombra el plan que se
corrigió en su mismo commit.

```check
contains docs/decisions/pruebas-previas.md "## 4. Imágenes para la tira"
matches docs/decisions/pruebas-previas.md /Veredicto 4: (cumple|no cumple)/
```
