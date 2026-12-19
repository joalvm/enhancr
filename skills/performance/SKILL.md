---
name: performance
description: Estándar de rendimiento de la app de escritorio — presupuestos de render, disciplina de re-render en React, reglas del proceso main (nada bloqueante), del puente IPC y del pipeline de video. Usar al escribir o revisar cualquier código que se ejecute en el renderer, en el main o en el backend de inferencia.
---

# Performance

Rendimiento es una decisión de diseño, no un parche de después. Cada capa tiene presupuestos
y reglas propias; una violación se revisa como un bug.

## Presupuestos

| Superficie                     | Presupuesto                                             |
| ------------------------------ | ------------------------------------------------------- |
| Interacción del shell (click)  | respuesta visible en 1 frame (16 ms)                    |
| Evento de progreso de job      | sin re-render de vistas que no lo muestran              |
| Proceso main                   | ninguna operación de disco o red síncrona               |
| Arranque en frío               | primera pantalla en <1 s (sin IPC bloqueante al montar) |
| Puente IPC                     | snapshots pequeños, nunca streams crudos de video       |

## Renderer (React)

- Un componente que muestra progreso se suscribe por **selector** al campo exacto que pinta
  (`useJobs((s) => s.jobs.find(...)?.progress)`), nunca al store entero. Un re-render de la
  sidebar o de la titlebar por un tick de progreso es un bug.
- Los eventos del pipeline llegan a una frecuencia alta (uno por frame procesado). Nada de
  procesar la línea completa en el renderer: el main ya reduce a `JobState`; el renderer solo
  actualiza el store. Si un evento necesita throttle o muestreo, se hace **en el main**, que es
  quien conoce al consumidor.
- Listas: la clave es el id del dato. Una lista de jobs no reordena el DOM entero en cada tick.
- Sin trabajo en el cuerpo del componente: lo derivado se deriva en render barato o memo por
  costura real (dos renderizados medidos), no por instinto.
- No montar vistas ocultas: la vista que no se ve no existe en el árbol.

## Proceso main

- Ninguna llamada síncrona de disco, red o proceso: `fs/promises`, `spawn`, todo asíncrono.
  El main bloqueado congela la titlebar y la cola entera.
- El store de jobs persiste en cada transición con **escritura atómica** (tmp + rename), pero
  el estado vivo vive en memoria; el disco no está en el camino de la UI.
- Los pipes de video (y4m crudo) nunca cruzan el puente IPC: el video fluye
  `vspipe → ffmpeg` en el backend; el main solo recibe métricas y logs ya recortados.
- Un solo proceso de backend conectado; reconexión con backoff, sin lluvia de spawns.
- `powerSaveBlocker` activo solo mientras hay trabajo: bloquear el sueño fuera de horas de
  trabajo gasta batería por nada.

## Puente IPC

- Los comandos son request/response con snapshot de estado, no observables por comando.
- Los eventos van por un único canal (`event`) discriminado por tipo; añadir un canal nuevo
  por feature abre demasiadas costuras.
- Todo lo que cruza está validado con el esquema del paquete de contratos, en los dos lados.

## Pipeline de video (backend python)

- El objetivo es saturar la GPU: streams concurrentes y prefetch del frame server antes que
  micro-optimizar kernels.
- Ninguna fase extrae fotogramas sueltos a disco —ni imágenes PNG ni cachés de índices—.
  Extraer frames a PNG es una regresión arquitectónica, no una opción.
- A disco van dos cosas y ninguna más. Primero, **lo que un modelo le pasa al siguiente**: la
  cadena se corta donde está cada modelo (`render/legs.py`) y cada tramo corre en su propio pipe
  de streaming, así un modelo tiene la tarjeta para sí solo; los tramos que no son el último se
  guardan sin pérdida con `ffv1` (todo fotogramas clave, Matroska) en la carpeta temporal del
  trabajo, el siguiente los lee con `LWLibavSource` y la carpeta se borra al terminar. Una cadena
  de un solo modelo —la mayoría— no escribe nada de esto. Segundo, el **material procesado del
  proyecto** (`jobs/block.py`): cada bloque deja un máster `ffv1` y una copia H.264 que el
  navegador reproduce, escritos de una sola pasada de GPU, y su ficha JSON, que se escribe la
  última: un bloque está hecho cuando su ficha existe. Vive en la carpeta del proyecto y se borra
  con él.
- El encode sigue a la inferencia en el mismo proceso de tubería; el muxing (audio, subtítulos)
  es la única segunda pasada, y se hace sin re-encode.

## Medir antes de mover

Una optimización sin medición es una hipótesis, no una mejora: se cronometra el antes y el
después con el mismo caso y se anota el número en el commit o PR. Sin número, no se acepta.
