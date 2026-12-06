# Las pasadas del modelo se guardan en disco y los flujos caben en la tarjeta

## Dolor de hoy

Medido el 2026-12-04 y el 2026-12-05 con la app compilada, en una RTX 3060 Ti de 8 GB con 23,9 GB
de RAM:

1. **Los pasos de la cadena corren a la vez.** `backend/src/pipeline/jobs/stream.py` lanza un solo
   VSPipe con toda la cadena (`render/chain.py`) y cada modelo abre sus propios flujos. Ampliar un
   720p a 4K son dos pasadas de `2x-LiveActionV1`; con 4 flujos en cada una la tarjeta ocupa 7,8 GB
   de vídeo y unos 3 GB de memoria compartida, y el trabajo no pasa del 6 % en 150 s. A una cadena
   de ampliar y suavizar le pasa lo mismo.
2. **Un flujo cuesta diez veces lo que dice el motor.** `engines/fit.py` dimensiona con la «Total
   Activation Memory» que trae trtexec (hasta 155 MB por megapíxel). Lo medido al correr: unos
   1,5 GB por megapíxel de entrada y por flujo en `2x-LiveActionV1`, 1,4 en `drunet_deblocking` y
   0,63 en `rife-4.26`. Con los 4 flujos por defecto, denoising en 1080p pide 11 GB e interpolación
   en 4K, 21 GB. Windows no falla: los deja seguir por memoria compartida y el trabajo avanza a
   0,04–0,5 fps (deudas 2 y 5 de `pulido-cola-y-errores.md`). Con 16 flujos la RAM también se agota
   y ahí sí muere: `cudaMalloc … failed: out of memory`.
3. **No hay dónde dejar una pasada.** `AGENTS.md` prohíbe escribir fotogramas a disco, así que las
   pasadas no pueden más que convivir en un grafo.

## Ganancia

Un solo modelo en la tarjeta a la vez: 720p a 4K en dos pasadas y ampliar más suavizar terminan
en 8 GB con sus 4 flujos. Cada paso usa los flujos que caben según lo que cuesta su modelo, así
que ningún trabajo se arrastra por memoria compartida mientras la tarjeta tenga sitio para un
flujo. El costo es disco: cada corte escribe una pasada sin pérdida en la carpeta temporal del
trabajo y la borra al terminar.

## Fuera

- Reutilizar una pasada guardada entre intentos: hoy cada intento empieza del vídeo.
- Cortar por ventanas de unos segundos para que un vídeo largo no guarde la pasada entera.
- Trocear RIFE: no trocea. Con un flujo cabe en 8 GB a 4K.
- Subir los flujos por encima de lo que pide Ajustes, o bajar de uno.
- Calibrar el costo de cada modelo en cada máquina, en vez de por tipo (ampliación, denoising,
  interpolación).

## Deudas

- Si el backend muere con un trabajo a medias —la app se cierra a la fuerza, o el proceso cae—, la
  carpeta temporal del trabajo se queda en `%TEMP%`: nada la barre al arrancar. En esta máquina
  había 14 carpetas `enhancr-*` que suman 526 MB (dos de ellas, 155 y 371 MB). Con las pasadas en
  disco pueden ocupar gigas. Visto al cerrar la fase 1. Lo resuelve una barrida al arrancar de las
  carpetas `enhancr-*` que ningún backend vivo está usando.
- Al cerrar la fase 1, con la app compilada: el denoising en 1080p con los 4 flujos por defecto
  ya corre por memoria compartida (3,6 GB, a 0,2 fps), y el suavizado ×2 de un 4K llega a 8,8 GB
  compartidos y deja unos 230 MiB de RAM libre, al borde de agotarla. Es lo que reparte la fase 3.

## Librerías antes que código

| Pieza                               | Candidata                      | Decisión        | Motivo                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Códec sin pérdida para las pasadas  | `ffv1` del ffmpeg del runtime  | entra (ya está) | No es una dependencia nueva: `ffmpeg -encoders` del runtime lo lista. Probado el 2026-12-05: más de 120 fps en 1080p y 50 en 4K en esta máquina, y `lsmas` relee el archivo muestra por muestra igual en 4:2:0 de 8 y 10 bits, 4:2:2 de 10, 4:4:4 de 16 y gris de 16, con los mismos fotogramas y la misma cadencia, también a 24000/1001. |
| H.264 sin pérdida (`libx264 -qp 0`) | —                              | no entra        | No escribe 4:2:2 ni 4:4:4 de 16 bits, familias que la cadena ya deja en el archivo final.                                                                                                                                                    |
| HEVC o AV1 sin pérdida por NVENC    | —                              | no entra        | Usa la tarjeta que la pasada siguiente necesita libre.                                                                                                                                                      |
| Contenedor de las pasadas           | Matroska (`-f matroska`)       | entra (ya está) | El mismo muxer que escribe `.part.mkv` hoy; `lsmas` lo abre sin índice (`cache=0`).                                                                                                                                                         |

## Dónde vive cada pieza

- Dónde se corta la cadena solo necesita tamaños: `backend/src/pipeline/render/legs.py` (stdlib),
  junto a `sizing.py`, que ya decide cuántas pasadas lleva una ampliación.
- Leer una pasada solo lo hace VSPipe: `steps.resume` en `render/steps.py`; `chain.py` consume la
  entrada `entry` del plan.
- Los tramos los corre `jobs/stream.py`, cada tubería `jobs/pipe_run.py`; `jobs/execute.py` entrega
  la carpeta temporal del trabajo en vez de un `plan.json` ya escrito.
- El avance de todo el trabajo es del backend y no cruza ninguna frontera nueva: `jobs/tally.py`
  produce los mismos eventos de progreso de hoy.
- `disk-space` cruza backend → main → renderer: va en `backendErrorCodeSchema`
  (`packages/contracts/src/backend-protocol.ts`) y en `backend/src/pipeline/errors.py`, que lo
  refleja. `jobErrorCodeSchema` lo hereda solo.
- Lo que cuesta un flujo por tipo de modelo y el reparto viven en VSPipe, que es quien ve el bloque
  real: `render/stream_fit.py` (stdlib). La memoria de la tarjeta la lee el backend al armar el
  plan y se la entrega en `plan["gpu"]`.
- Las pasadas viven en la carpeta temporal del trabajo (`tempfile.mkdtemp(prefix="enhancr-")`),
  que `execute.py` ya borra al terminar bien, mal o cancelado.

## Fases

### [x] Fase 1: la cadena se corta donde están los modelos y cada pasada se guarda en disco

**Objetivo.** En una cadena con más de un modelo, cada uno corre solo: lo que produce se guarda sin
pérdida y el siguiente lo lee del disco. Un 720p ampliado a 4K en dos pasadas termina en una tarjeta
de 8 GB.

**Cambios.**

- `backend/src/pipeline/render/legs.py` (nuevo, stdlib): `split(steps, width, height)`, que devuelve
  los tramos (`Leg.steps`, `Leg.saved`). Un tramo empieza en cada paso que corre un modelo —
  ampliación, interpolación, restauración con denoising o con rostros — y se lleva los pasos baratos
  que lo siguen hasta el modelo siguiente; los pasos baratos anteriores al primer modelo quedan con
  el primero. Una ampliación que `sizing.route` resuelve en dos pasadas son dos tramos: el primero
  lleva el paso con `passes: 1`; el segundo lo repite tal cual, que desde la pasada guardada es una
  sola pasada. Las medidas del vídeo salen de `system.probe.read`.
- `render/upscale.py`: `passes` en el paso limita cuántas pasadas corre ese tramo.
- `render/chain.py` y `render/steps.py`: `steps.resume(saved, first)` abre la pasada anterior
  (`LWLibavSource`, `cache=0`), le devuelve la cadencia y el número de fotogramas que el tramo
  anterior anunció — si no coinciden, el guion falla diciendo los dos números — y las etiquetas de
  color del vídeo original, que trae `first`, un fotograma suyo. `chain.py` arranca el clip desde
  ella cuando el plan trae `entry`; el color, el formato de salida y el anuncio siguen saliendo del
  vídeo original.
- `jobs/stream.py`: `render_stream` recorre los tramos. Cada uno corre por `jobs/pipe_run.py`
  (nuevo), el mismo `VSPipe → ffmpeg` de hoy. Los que no son el último escriben `pass-<n>.mkv` en
  la carpeta temporal con `ffv1` (todo fotogramas clave, sin pérdida, Matroska) y dejan en el
  registro del trabajo una línea:
  `Pass 1 of 3 saved: 1920×1080, 48 frames, 412 MB`. El último elige codificador como hasta ahora.
- `jobs/execute.py`: entrega la carpeta temporal en `RenderContext.workspace` y deja de escribir
  `plan.json`; cada tramo escribe el suyo.
- `jobs/tally.py` (nuevo): el avance de todo el trabajo. Cada tramo pesa como los fotogramas que
  escribe; `frame` y `totalFrames` siguen siendo los del archivo final, así el porcentaje no
  retrocede entre tramos y el tramo único cuenta igual que hoy.
- Tests: `tests/render/test_legs.py` (nuevo), `tests/jobs/test_tally.py` (nuevo) y
  `tests/test_job_chain.py` (nuevo: la cadena de tres pasos deja una pasada guardada y su avance no
  retrocede entre tramos; una ampliación de 160×96 a 720p en dos pasadas termina en 1200×720 y la
  carpeta temporal desaparece).
- Docs: `AGENTS.md` (el mandato del disco), `skills/performance/SKILL.md` (pipeline de video),
  `docs/ARCHITECTURE.md` (módulo `jobs.execute` e invariantes).

**No hacer.** No escribir nada a disco en las cadenas de un solo modelo: son la mayoría y no ganan
nada. No guardar audio en las pasadas: sale del original en el muxing, como hoy. No cambiar el
momento en que se elige el codificador (tras el anuncio del último tramo). No conservar ni reutilizar
pasadas: se borran con la carpeta temporal.

**Cierre.** `pnpm verify` en verde (incluye `py:test`, que corre los trabajos reales). Con la app
compilada: un 720p ampliado a 4K termina en 3840×2160, su registro dice `×2 twice` y
`Pass 1 of 2 saved: 1920×1080`, y la memoria compartida se queda cerca de 1 GB; «Restaurar video
antiguo» (ampliar y suavizar) termina igual; `%TEMP%` no conserva ninguna carpeta `enhancr-*` de
esos trabajos.

**Cerrada (2026-12-05).** `pnpm verify` en verde y, aparte, la suite GPU entera (42 pruebas, que
`verify` no corre). Con la app compilada en una RTX 3060 Ti de 8 GB:

- Un 720p de 288 fotogramas ampliado a 4K termina en 3840×2160 en unos 180 s. Su registro dice
  `Pass 1 of 2 saved: 1920×1080, 288 frames, 6 MB` y luego `Upscale to 3840×2160 · ×2 once`, y la
  memoria compartida no pasa de 955 MiB (3 GB y sin pasar del 6 % en 150 s antes de la fase). La
  línea de la ruta, `Upscale to 3840×2160 · ×2 twice, via 1920×1080`, se vio en la primera medición
  de la fase y la afirma el test real de las dos pasadas.
- «Restaurar video antiguo» sobre un 1080p (denoising, ampliación a 4K y suavizado ×2) termina en
  3840×2160 a 48 fps en unos 475 s, con `Pass 1 of 3 saved: 1920×1080, 48 frames, 25 MB` y
  `Pass 2 of 3 saved: 3840×2160, 48 frames, 54 MB`. El avance pasa por 25 %, 50 % y 100 %.
- `%TEMP%` no ganó ninguna carpeta `enhancr-*` con esos dos trabajos. Las 14 que había ya estaban
  (deuda de arriba).

Verlo en la app destapó un fallo de la propia fase: al acabar cada tramo el avance anunciaba
100 % y luego volvía a 60 %, porque el final de un tramo se contaba como el final del archivo.
Ahora el final de un tramo dice lo que queda por delante y solo el del último dice que no queda
nada. Lo afirma `test_a_chain_of_models_runs_one_at_a_time_and_saves_what_the_one_before_made`.

Dos cosas de más trajo el cierre. `stream.py` pasó de las 200 líneas de código que permiten los
guardas, y el trabajo de una sola tubería se fue a `jobs/pipe_run.py` (nuevo): `stream.py` se
quedó con los tramos, las pasadas guardadas y el codificador. Y las pruebas de las cadenas de
varios tramos están en `tests/test_job_chain.py`, por el tope de 250 de `tests/test_job.py`.

Los clips de prueba son sintéticos y pesan poco: sus pasadas ocupan 6, 25 y 54 MB. Con vídeo real
ocupan mucho más (sin medir aquí).

```check
file backend/src/pipeline/render/legs.py
tested backend/src/pipeline/render/legs.py
file backend/tests/render/test_legs.py
file backend/src/pipeline/jobs/tally.py
tested backend/src/pipeline/jobs/tally.py
file backend/src/pipeline/jobs/pipe_run.py
tested backend/src/pipeline/jobs/pipe_run.py
contains backend/src/pipeline/render/steps.py "def resume"
contains backend/src/pipeline/render/steps.py "SetFrameProps"
contains backend/src/pipeline/render/upscale.py "passes"
contains backend/src/pipeline/jobs/stream.py "ffv1"
contains backend/src/pipeline/jobs/stream.py "saved:"
absent backend/src/pipeline/jobs/execute.py "plan.json"
contains AGENTS.md "ffv1"
```

### [x] Fase 2: el disco lleno tiene nombre

**Objetivo.** Un trabajo cuyas pasadas no caben en el disco se detiene en los primeros segundos y
dice cuánto necesita y cuánto hay, en vez de morir a mitad con «ffmpeg exited with code 1».

**Cambios.**

- `packages/contracts/src/backend-protocol.ts`: `'disk-space'` en `backendErrorCodeSchema`, con su
  comentario.
- `backend/src/pipeline/errors.py`: `DISK_SPACE = "disk-space"`.
- `backend/src/pipeline/jobs/disk_room.py` (nuevo, stdlib): `DiskWatch`, que reconoce en el registro
  de ffmpeg `no space left on device` y `not enough space`; `projected(written, frame, total)`, los
  bytes que ocupará la pasada si el ritmo de sus primeros fotogramas sigue (`None` antes de
  `MIN_FRAMES`); `overflows(projected, written, free)`; y `shortfall`, el juicio entero: lee la
  cuenta que ffmpeg lleva de la pasada (`-progress`, a un archivo de la carpeta temporal: fotogramas
  tomados y bytes escritos en el mismo instante) y pregunta a `shutil.disk_usage`.
- `jobs/stream.py` y `jobs/pipe_run.py`: mientras se escribe una pasada, una vez por segundo,
  `shortfall`: si la pasada no cabe, se detiene el tramo y el trabajo falla con `disk-space`,
  nombrando las dos cifras. El espacio libre entra como parámetro (`disk_free=shutil.disk_usage`
  escrito en la llamada) para que el test lo finja.
- `jobs/render_check.py`: `disk_full=`, igual que `out_of_memory=`, para cuando ffmpeg llega a
  quejarse.
- `packages/i18n/src/lang/en/errors.json` y `es/errors.json`: clave `disk-space`. Español: «El disco
  se llenó al guardar una pasada del video. Libera espacio y vuelve a intentarlo.»
- Tests: `tests/jobs/test_disk_room.py` (nuevo: las marcas, la cuenta de ffmpeg, la proyección, la
  decisión, el código final y el corte con procesos fingidos) y `tests/test_job_chain.py` (un
  trabajo real con el espacio libre fingido se detiene con `disk-space` y deja la carpeta temporal
  limpia).

**No hacer.** No estimar el espacio antes de empezar: el ritmo de la primera docena de fotogramas
dice más que el tamaño en crudo, que es de cinco a diez veces el real. No ofrecer cambiar la carpeta
temporal.

**Cierre.** `pnpm verify` en verde. El test real del corte temprano pasa: el trabajo se detiene
antes del primer tramo entero y su error dice las dos cifras.

**Cerrada (2026-12-05).** `pnpm verify` en verde y la suite GPU entera (43 pruebas). El test real
del corte temprano finge el espacio libre desde dentro del backend —`Backend(before=…)` corre Python
antes de arrancarlo y allí `shutil.disk_usage` dice que no queda un byte; todo lo demás es real—: un
720p a 4K en dos pasadas, la primera por bloques de 64 para que no se le escape, se detiene con
`disk-space` 15 s después de lanzarse (diez de ellas preparando el motor), unos 2 s después de
empezar a escribir la pasada, con la primera docena de fotogramas escritos. Su error dice
`the pass still needs about 10 MB and the disk has 0 MB left`; no se guarda ninguna pasada, la
carpeta de salida queda vacía, la temporal desaparece y no queda ningún VSPipe ni ffmpeg vivo.

El ritmo de la pasada se lee de la cuenta que lleva ffmpeg, no del tamaño del archivo y el contador
de VSPipe como estaba escrito arriba. Medido en una pasada real de 144 fotogramas: VSPipe solo
suelta su contador de tarde en tarde (`Frame: 1`, `Frame: 5`, `Frame: 115`, fin) y el tamaño que
Windows informa de un archivo abierto va con retraso y a saltos (ya tenía 3,5 MB cuando el contador
decía 5). Con esas dos cifras la proyección salía hasta diez veces de más y habría detenido pasadas
que caben. La cuenta de ffmpeg da los fotogramas tomados y los bytes escritos en el mismo instante.

Límite sabido: la proyección es el promedio de lo escrito hasta entonces. Una primera docena más
pesada que el resto del video puede detener una pasada que sí cabría; una más ligera se detecta
cuando el promedio sube, y si el disco se llena antes, ffmpeg se queja y el trabajo falla con el
mismo `disk-space`. El archivo final no se proyecta: empieza con un fotograma clave mucho más
pesado que el promedio.

En la app compilada, en una ventana real de 1280×800, con un trabajo ya fallado con `disk-space`
en la cola: el detalle dice «El disco se llenó al guardar una pasada del video. Libera espacio y
vuelve a intentarlo.» en dos líneas dentro de su caja (377 px, sin recorte), la cifra cruda aparece
al pasar el ratón (`the pass still needs about 10 MB and the disk has 0 MB left`) y no ofrece
«Reintentar por bloques». Igual en oscuro y en claro.

```check
contains packages/contracts/src/backend-protocol.ts "'disk-space'"
contains backend/src/pipeline/errors.py "DISK_SPACE"
contains packages/i18n/src/lang/es/errors.json "disk-space"
file backend/src/pipeline/jobs/disk_room.py
tested backend/src/pipeline/jobs/disk_room.py
contains backend/src/pipeline/jobs/render_check.py "disk_full"
contains backend/src/pipeline/jobs/stream.py "disk_free"
```

### [x] Fase 3: cada modelo recibe los flujos que caben en la tarjeta

**Objetivo.** Los flujos de Ajustes son un máximo: cada modelo usa los que caben según lo que cuesta
uno. Denoising en 1080p e interpolación en 4K van en 8 GB sin memoria compartida. Saldan esto las
deudas 2 y 5 de `pulido-cola-y-errores.md`.

**Cambios.**

- `backend/src/pipeline/render/stream_fit.py` (nuevo, stdlib): lo medido los días citados arriba, en
  MB por megapíxel de entrada y por flujo — ampliación 1536, denoising 1365, interpolación 634 — y
  `HEADROOM_MB = 2048` para todo lo demás (la app, VSPipe, el codificador).
  `fit_streams(requested, shown, cost, memory_mb)` recibe el tamaño que ve el modelo y devuelve los
  flujos y lo que gasta cada uno: nunca más de los pedidos, nunca menos de uno, y los pedidos si la
  memoria no se conoce.
- `render/plan.py`: el plan lleva `gpu: {"memoryMb": …}` con `system.info.gpu_memory_mb()`, y cada
  inferencia del plan lleva la misma cifra: es la inferencia quien recorta.
- `system/info.py`: `gpu_memory_mb()` leía solo dígitos y el driver escribe «8192 MiB»; ahora pide
  la cifra sin unidades y lee el número que venga primero.
- `render/inference.py`: `infer` gana `cost=` (MB por megapíxel) y reparte: el modelo ve el bloque
  que `tile_for` decide o el fotograma entero. Recorta los flujos y lo dice en stderr:
  `Streams: 2 of 4 — about 2.8 GB each, 6.0 GB to share`.
- `render/upscale.py`, `render/restore.py` y `render/steps.py` (`_interpolate`): pasan su costo.
  Los rostros no: sus modelos son fijos, de 512 px, y van a un flujo.
- `packages/i18n/src/lang/en/settings.json` y `es/settings.json`: `streamsHint` dice que es un
  máximo. Español: «Más flujos aceleran el proceso. Cada modelo usa a lo sumo los que caben en la
  memoria de la gráfica.»
- Tests: `tests/render/test_stream_fit.py` (nuevo), `tests/render/test_plan.py` (`gpu`),
  `tests/system/test_info.py` (nuevo: lo que la tarjeta dice de sí misma) y
  `tests/test_job_streams.py` (nuevo: un denoising en 1080p con 16 flujos pedidos termina y su
  registro dice los flujos que le quedan; una interpolación de un 4K, igual).

**No hacer.** No tocar `engines/fit.py`: elige el techo del motor con la cifra de trtexec y no
decide cuántos flujos corren. No calibrar por modelo. No subir flujos por encima de lo pedido.

**Cierre.** `pnpm verify` en verde. Con la app compilada: denoising en 1080p con 16 flujos termina
(antes moría con `gpu-memory`) y su registro dice los flujos recortados; interpolación ×2 de un 4K
con los 4 de por defecto va a un flujo, sin memoria compartida, y arranca sin esperar dos minutos.

**Cerrada (2026-12-06).** `pnpm verify` en verde y la suite GPU entera (45 pruebas). Con la app
compilada, en la RTX 3060 Ti de 8 GB:

- El denoising en 1080p con 16 flujos pedidos termina en 33 s y su registro dice
  `Streams: 2 of 16 — about 2.8 GB each, 6.0 GB to share`. La tarjeta ocupa 6,4 GB y la memoria
  compartida baja de 3,6 GB a 0,5 GB: antes corría a 0,2 fps por memoria compartida y ahora a 1,8.
- La interpolación ×2 de un 4K con los 4 de por defecto va a un flujo
  (`Streams: 1 of 4 — about 5.2 GB each, 6.0 GB to share`), arranca en 3 s y termina en 18 s. La
  tarjeta ocupa 4,7 de 8 GB y la memoria compartida baja de 8,8 GB a 1,2 GB, de los que 0,35 ya
  estaban antes de empezar. Lo que queda no es un derrame: la tarjeta no se llena.
- La cadena que moría con un fallo real de memoria y volvía a morir con el reintento por bloques
  —ampliación de 1080p a 4K a 4 flujos y suavizado ×2 en 4K a 16— termina en 42 s:
  `Streams: 3 of 4` en la ampliación y `Streams: 1 of 16` en el suavizado.

Antes hubo que arreglar `gpu_memory_mb()`: en esta máquina devolvía `None`, porque el driver
(621.24) escribe «8192 MiB» y el código esperaba solo dígitos. Sin eso ninguna tarjeta habría
dicho su memoria y ningún modelo habría recortado flujos. Con arreglo, la app muestra también los
8 GB de la tarjeta en la barra y en Ajustes. Los motores de esta máquina ya estaban compilados en
su techo máximo y se reutilizan: nada se recompila.

Lo visible, en una ventana real: la ayuda nueva cabe en una línea (620 px) en oscuro y en claro,
en cómoda y en compacta; la barra dice «NVIDIA GeForce RTX 3060 Ti · 8 GB · lista» sin recortarse
a 1280 ni a 1024 de ancho.

```check
file backend/src/pipeline/render/stream_fit.py
tested backend/src/pipeline/render/stream_fit.py
contains backend/src/pipeline/render/inference.py "fit_streams"
contains backend/src/pipeline/render/plan.py "memoryMb"
contains backend/src/pipeline/render/upscale.py "MB_PER_MEGAPIXEL"
contains packages/i18n/src/lang/es/settings.json "a lo sumo los que caben"
```
