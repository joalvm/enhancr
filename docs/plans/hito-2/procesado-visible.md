# Mejorar con IA: se sabe cuánto tarda, se detiene y se compara

## Problema y alcance

- Los bloques se cuentan desde el inicio del medio, de 2, 4, 8, 16 y 30 s
  (`packages/contracts/src/blocks.ts:7`). Un clip de 15 s sacado del minuto 4 obliga a hacer 30 o
  60 s. Diez minutos ampliados a 4K son entre 16 y 20 GB.
- Una sola receta para todo el pedido (`packages/contracts/src/processing.ts:71-76`): dos clips no
  pueden llevar mejoras distintas.
- Detener deja terminar lo que está en la tarjeta (`apps/desktop/src/main/services/processing.ts:89`):
  en 4K, hasta siete minutos.
- Nada dice cuánto va a tardar ni enseña el resultado en el montaje.

Medido en una RTX 3060 Ti: ampliar ×2 va a 26,6 fps desde 480p, a 7 desde 720p y a unos 2,3 de 1080p a
4K. Un minuto de máster a 1080p ocupa 0,78 GB; su copia para ver, 0,1.

Se gana la pestaña IA: se encienden mejoras, se ve cuánto tardan, se empieza, se detiene y se compara.
Fuera: guardar combinaciones (`preajustes-propios.md`), preparar modelos (`ajustes-y-modelos.md`),
cámara lenta fluida (`velocidad.md`) y avisar al terminar (`escritorio-nativo.md`).

## Librerías antes que código

No entra ninguna. El motor, los modelos y el planificador ya están; falta pedirles lo justo.

## Fases

### [ ] Fase 1: procesar solo lo que se usa

**Objetivo.** Un clip de 15 s procesa 15 s, esté donde esté en su vídeo.

**Cambios.**

- `packages/contracts/src/used.ts` (nuevo, puro). `usedRanges(proyecto)`: por medio y receta, los
  tramos `[inicio, fin)` de fuente que se ven, unidos y en orden. Cuenta clips y vídeos encima, y no
  los desactivados. Marcha atrás usa los mismos; quieto, un fotograma; acelerado, el tramo entero.
- `packages/contracts/src/blocks.ts` deja la rejilla. `missing(usado, hecho)` resta, y
  `ordersFor(falta, desde)` corta en pedidos de 2, 4, 8, 16 y 30 s a partir del cabezal y después hacia
  atrás. Un hueco de menos de 1 s se agranda hasta 1 s si el medio lo tiene: alargar un clip de a un
  fotograma no crea cien archivos.
- `blockRequestSchema` lleva `start` y `end` en vez de `index`; `jobs/block.py` y `render/blocks.py`
  toman ese tramo con sus vecinos. Los archivos se llaman por su tramo.
- `placeInBlocks` busca qué tramo cubre un fotograma. Si dos lo cubren, vale el primero.
- El pedido es una lista de medio, receta y tramos: cada clip lleva la suya.
- `services/processing-material.ts`: la receta suma identidad del archivo (bytes y fecha), versión del
  modelo y versión del formato. Reemplazar el vídeo en la misma ruta no reutiliza lo viejo.

**No hacer.** Rehacer al cortar, mover o cambiar la velocidad: el material es del medio.

**Cierre.** `pnpm exec vitest run used blocks processing` y `pnpm py:test`. Un clip de 15 s en el minuto
4: 15 s justos. Partirlo en diez: nada nuevo. Alargarlo 2 s: 2 s. Dos clips que se solapan en la fuente:
una vez. Un fotograma; medio de un fotograma; 23,976; todo desactivado, nada.

```check
file packages/contracts/src/used.ts
file packages/contracts/tests/used.test.ts
contains packages/contracts/src/blocks.ts "ordersFor"
no-match packages/contracts/src/processing.ts /index: z\.number/
no-match backend/src/pipeline/render/blocks.py /def blocks_between/
```

### [ ] Fase 2: detener de verdad

**Objetivo.** Al detener, la tarjeta queda libre en 2 s y lo terminado se conserva.

**Cambios.**

- `blocks.cancel`, por id, en `packages/contracts/src/backend-protocol.ts`, `protocol.py`, `app.py` y
  `jobs/service.py`: termina el árbol de procesos, espera a que salga, borra solo lo suyo y da un único
  final. Un id viejo no toca al siguiente.
- `services/processing.ts`: `stop()` lo pide. Estados: «Esperando la tarjeta gráfica», «Mejorando»,
  «Deteniendo» y «Detenido».
- Lo que llega tarde se reconoce por proyecto y número de pedido, y se descarta. Cambiar una mejora con
  algo en curso es otro pedido.
- El disco se mira antes de cada tramo y durante la escritura (`jobs/disk_room.py`): si va a quedar
  menos de 1 GB, para y dice cuánto falta. No reintenta solo.
- El equipo no se suspende mientras se mejora.

**No hacer.** Pausar: detener y seguir ya lo son, porque lo hecho se queda.

**Cierre.** `pnpm py:test` y `pnpm exec vitest run processing`: detener antes de empezar, a media
escritura y a la vez que el último aviso; dos veces seguidas; cerrar la app a la mitad. En `pnpm dev`,
detener en 4K y mirar en el Administrador de tareas que no quede nada.

```check
contains packages/contracts/src/backend-protocol.ts "blocks.cancel"
file backend/tests/jobs/test_block_cancel.py
file backend/tests/jobs/test_block_disk_space.py
```

### [ ] Fase 3: la pestaña IA

**Objetivo.** Elegir mejoras de un clip en el panel derecho y saber cuánto tardarán.

**Cambios.** `features/panel/ai/` (nueva): `AiPart.tsx`, `AiOption.tsx`, `ReadyMixes.tsx`, `AiFoot.tsx`
y su `lib/`, con lo que sirve de `features/workspace/lib/` y sus pruebas. Sale
`features/workspace/`. `lib/panel-map.ts` suma la pestaña a clip y a vídeo encima.

- Arriba, plegado, «Combinaciones listas»: Restaurar video antiguo, Ampliar a 4K, Movimiento más fluido,
  Anime y dibujo. Elegir una reemplaza las casillas; un Ctrl Z las devuelve.
- Ocho filas con casilla: Aumentar resolución (×2, ×3, ×4), Quitar ruido, Suavizar movimiento, Enfocar,
  Suavizar bandas de color, Reducir parpadeo, Suavizar ruido residual y Añadir grano de cine. Encendida,
  abre lo suyo debajo.
- La que no sirve se apaga y dice por qué: «No hace falta: ya está en 4K», «No hace falta: se grabó a 60
  fps». La cuenta de fps incluye la velocidad del clip.
- Pie fijo: «Mejorar ≈ 7 min», «Quitar todo» y «Aplicar a todo». El tiempo sale de los fotogramas que
  faltan y de lo medido en este equipo por receta y tamaño; antes de la primera vez, de la referencia.
  Sin dato: «Mejorar». Con todo hecho, «Listo».
- `aiSeconds` del modal de exportar toma la misma cuenta, para todo el montaje.
- Sin NVIDIA o sin motor, la pestaña lo dice una vez arriba y ofrece Ajustes.

**No hacer.** Empezar solo al encender una casilla. Nombres de modelos en las filas.

**Cierre.** `pnpm exec vitest run AiPart AiFoot estimate`. Con `pnpm dev`: dos clips del mismo vídeo con
mejoras distintas; vídeo 4K a 60; imagen elegida (no hay pestaña IA); recorrerla con teclado.

```check
file apps/desktop/src/renderer/features/panel/ai/AiPart.tsx
tested apps/desktop/src/renderer/features/panel/ai/AiPart.tsx
tested apps/desktop/src/renderer/features/panel/ai/AiFoot.tsx
no-file apps/desktop/src/renderer/features/workspace/lib/options.ts
```

### [ ] Fase 4: empezar, ver el avance y seguir editando

**Objetivo.** «Mejorar» empieza por lo que se está viendo y deja editar mientras tanto.

**Cambios.** `features/processing/` (nueva): `processing-store.ts`, `ProcessingBar.tsx` y
`lib/clip-progress.ts`.

- Solo empieza con «Mejorar», o al exportar. Primero el tramo del cabezal, después hacia delante y por
  último lo de atrás; mover el cabezal reordena lo que no ha empezado.
- El pie pasa a «Mejorando 34 %, ≈ 4 min» con «Detener». En la línea de tiempo, una raya fina bajo el
  clip dice hecho, en curso y pendiente. Con otro clip elegido, el avance sigue en la barra de título.
- Todo se puede editar. Lo que sobra tras un cambio no se empieza; el tramo que está en la tarjeta y ya
  no hace falta, se detiene. Volver a la receta de antes encuentra su material.
- Reproducir tiene prioridad: el visor no baja de su cadencia.
- Un fallo dice el clip, el motivo y «Reintentar», y sigue con los demás.
- Exportar espera su turno: lo que falta va delante de lo que se pidió con «Mejorar».

**No hacer.** Cola con lista. Bloquear el panel mientras trabaja.

**Cierre.** `pnpm exec vitest run processing-store clip-progress`: receta A, B y A con respuestas atrasadas;
borrar el clip en curso; cambiar de proyecto a mitad; un tramo que falla y dos que no. Con `pnpm dev`,
cortar y mover clips mientras mejora.

```check
file apps/desktop/src/renderer/features/processing/processing-store.ts
tested apps/desktop/src/renderer/features/processing/processing-store.ts
file apps/desktop/src/renderer/features/processing/ProcessingBar.tsx
tested apps/desktop/src/renderer/features/processing/lib/clip-progress.ts
```

### [ ] Fase 5: ver y comparar

**Objetivo.** El visor enseña lo mejorado en cuanto existe, y el original a un toque.

**Cambios.**

- `features/viewer/lib/playback.ts` toma la copia para ver del tramo si está y el original si no. Las
  rutas las da main como `playbackRef`; la pantalla nunca arma una carpeta. El cambio entre uno y otro
  no mueve el encuadre: mide lo mismo en el lienzo.
- `features/viewer/Compare.tsx` (nuevo): «Comparar» en la barra del visor, solo con algo mejorado bajo
  el cabezal. Una línea vertical que se arrastra, original a la izquierda. Con flechas, 1 %; con Mayús,
  10 %. Los dos lados son el mismo fotograma.
- Con más fps, el lado original repite fotogramas, como es en realidad.
- Una copia que falta o está dañada deja ver el original y se rehace desde el máster; si el máster
  también falla, cuenta como pendiente.

**No hacer.** Comparar mejoras entre sí. Tratar la copia como el resultado final: el archivo sale del
máster.

**Cierre.** `pnpm exec vitest run playback Compare`. Con `pnpm dev`: reproducir de un tramo hecho a uno
sin hacer sin salto ni destello; comparar en pausa y en marcha; borrar una copia con el editor abierto.

```check
file apps/desktop/src/renderer/features/viewer/Compare.tsx
tested apps/desktop/src/renderer/features/viewer/Compare.tsx
contains packages/contracts/src/processing.ts "playbackRef"
```

### [ ] Fase 6: el espacio que ocupa

**Objetivo.** Se sabe cuánto ocupa lo mejorado y se recupera lo que ya no sirve.

**Cambios.** `services/processed-space.ts` (nuevo), con dos órdenes distintas:

| Orden | Qué borra | Cuándo |
| ----- | --------- | ------ |
| `project:prune` | Recetas y tramos que ningún clip usa y que Ctrl Z tampoco puede devolver | Solo, al cerrar el proyecto y después de guardar |
| `project:releaseProcessed` | Todo lo mejorado de ese proyecto | «Liberar espacio…», en el menú del proyecto en Inicio: dice cuántos GB y cuánto tardaría en rehacerse |

- Antes de «Mejorar», si no cabe, el pie dice cuánto falta: máster y copia, por los fotogramas que
  faltan. Con espacio de sobra no se menciona.
- No borra nada mientras se escribe o se exporta. Solo toca `processed/` de ese proyecto.
- Ajustes › Almacenamiento usa estas mismas órdenes.

**No hacer.** Borrar material de un proyecto abierto sin pedirlo. Tocar originales ni copias de respaldo.

**Cierre.** `pnpm exec vitest run processed-space`: receta que comparten dos clips, cierre con error al
guardar (no borra), proyecto que exporta, enlace que sale de la carpeta. Con `pnpm dev`: liberar 2 GB y
volver a mejorar.

```check
file apps/desktop/src/main/services/processed-space.ts
tested apps/desktop/src/main/services/processed-space.ts
contains packages/contracts/src/ipc.ts "project:prune"
contains packages/contracts/src/ipc.ts "project:releaseProcessed"
```
