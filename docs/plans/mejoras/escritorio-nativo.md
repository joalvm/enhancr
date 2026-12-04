# Integración con el escritorio: barra de tareas, avisos, abrir con y ventana

## Dolor de hoy

Un render dura de minutos a horas y la persona deja la ventana detrás. Hoy, fuera de la ventana,
enhancr no dice nada:

1. **La barra de tareas no muestra progreso.** `apps/desktop/src/main/index.ts` envía
   `queue:state` al renderer (`onQueueState`, línea ~55) y bloquea la suspensión (`keepAwake`), pero
   nunca llama a `BrowserWindow.setProgressBar`.
2. **Terminar o fallar no avisa.** Si la cola acaba o un trabajo falla con la ventana minimizada,
   solo se sabe al volver. No hay notificación ni `setAppUserModelId`, que Windows necesita para
   mostrarlas con el nombre de la app.
3. **«Abrir con» no hace nada.** `app.on('second-instance')` (línea ~104) solo enfoca la ventana
   e ignora `commandLine`; el primer arranque tampoco lee `process.argv`. Arrastrar un vídeo al
   icono o abrirlo desde el Explorador deja la app vacía.
4. **La ventana olvida su sitio.** Nada guarda tamaño, posición ni si estaba maximizada: cada
   arranque vuelve al tamaño por defecto.

## Ganancia

El avance se ve en la barra de tareas; terminar o fallar avisa con una notificación del sistema
que, al pulsarla, trae la ventana con la cola abierta; un vídeo abierto con enhancr llega al
editor; la ventana vuelve donde estaba.

## Fuera

- Botones en la miniatura de la barra de tareas (pausar/reanudar): main no tiene textos traducidos
  y traerlos pide un seam nuevo; se valora cuando haya más de una orden que poner ahí.
- Asociar extensiones de vídeo en el instalador: va en el plan del instalador, que depende de la
  fase 3 de este.

## Librerías antes que código

| Pieza                      | Decisión | Motivo                                                                                         |
| -------------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| Progreso en barra de tareas | no entra | `BrowserWindow.setProgressBar` de Electron, con modos `normal`, `paused`, `error`.             |
| Notificaciones             | no entra | API `Notification` del renderer (Chromium) con textos de `@i18n`; Electron la lleva al sistema. |
| Guardar la ventana         | no entra | `electron-window-state` lleva años sin publicar; son 40 líneas con `screen.getAllDisplays`.    |

## Dónde vive cada pieza

- Traducir el estado de la cola a la barra de tareas, leer `argv` y recolocar la ventana son
  decisiones de main sin DOM: funciones puras en `apps/desktop/src/main/window/`, probadas en
  `desktop-node`.
- El texto de la notificación es de la interfaz: la crea el renderer, que tiene `@i18n`.
- Los mensajes nuevos entre procesos (`window:focus`, `shell:openVideo`) van en
  `packages/contracts/src/ipc.ts`.

## Fases

### [ ] Fase 1: progreso de la cola en la barra de tareas

**Objetivo.** El icono de la barra de tareas muestra el avance del trabajo en curso: verde
corriendo, amarillo en pausa, rojo si el último terminó con error, vacío sin trabajo.

**Cambios.**

- `apps/desktop/src/main/window/taskbar.ts` (nuevo): función pura que, del estado de la cola (modo
  y trabajos), da `{ progress, mode }` para `setProgressBar`. En curso: su progreso; en pausa:
  `paused`; un fallo sin nada más corriendo: `error` al 100 %; nada: `-1`.
- `apps/desktop/src/main/index.ts`: en `onQueueState`, además de enviarlo al renderer, aplica el
  resultado a `mainWindow.setProgressBar`.
- `apps/desktop/tests/unit-node/window/taskbar.test.ts` (nuevo): un caso por modo.

**No hacer.** No tocar el renderer: la píldora de la titlebar no cambia.

**Cierre.** `pnpm verify`. Con `pnpm dev`: procesar, minimizar; el icono avanza; pausar lo pone en
amarillo.

```check
file apps/desktop/src/main/window/taskbar.ts
tested apps/desktop/src/main/window/taskbar.ts
contains apps/desktop/src/main/index.ts "setProgressBar"
```

### [ ] Fase 2: aviso del sistema al terminar la cola o fallar un trabajo

**Objetivo.** Con la ventana sin foco, terminar la cola o fallar un trabajo muestra una
notificación de Windows («Cola terminada · 3 vídeos», «No se pudo procesar *video.mp4*» con el
texto de `errors`). Pulsarla trae la ventana con la cola abierta. Se apaga en Ajustes.

**Cambios.**

- `apps/desktop/src/main/index.ts`: `app.setAppUserModelId` con el id de la app antes de crear la
  ventana.
- `packages/contracts/src/ipc.ts`: comando `window:focus`, que main atiende restaurando y enfocando
  la ventana.
- `packages/contracts/src/settings.ts`: `notify: z.boolean().default(true)` en un grupo nuevo
  `notifications`.
- `apps/desktop/src/renderer/app/event-pump.ts` o un módulo propio en `shell/`: al pasar la cola a
  vacía con trabajos hechos, o un trabajo a `failed`, si `!document.hasFocus()` y el ajuste lo
  permite, `new Notification(...)` cuyo `onclick` envía `window:focus` y abre la cola. La decisión
  de cuándo avisar es una función pura probada en `tests/unit-node/renderer/`.
- Ajustes: `SwitchField` «Avisar al terminar» (en *General* si ya existe el plan de Ajustes; si
  no, junto a los demás). `shell.json` y `settings.json` en/es con los textos.

**No hacer.** No avisar con la ventana enfocada ni por cada trabajo terminado dentro de una cola
que sigue: un aviso por cola.

**Cierre.** `pnpm verify`. Con `pnpm dev`: procesar un vídeo corto y cambiar a otra ventana; llega
el aviso y pulsarlo trae enhancr con la cola.

```check
contains apps/desktop/src/main/index.ts "setAppUserModelId"
contains packages/contracts/src/ipc.ts "window:focus"
contains packages/contracts/src/settings.ts "notify"
matches apps/desktop/src/renderer /new Notification\(/
```

### [ ] Fase 3: abrir un vídeo con enhancr

**Objetivo.** `enhancr.exe ruta\video.mp4`, abrir con enhancr desde el Explorador o soltar el vídeo
en el icono carga ese vídeo en el editor, con la app cerrada o ya abierta.

**Cambios.**

- `apps/desktop/src/main/window/open-args.ts` (nuevo): función pura que, de un `argv`, devuelve la
  primera ruta existente con extensión de vídeo conocida (la misma lista que el filtro del diálogo
  de abrir en `main/ipc.ts`), ignorando banderas de Electron y Chromium.
- `packages/contracts/src/ipc.ts`: evento main → renderer `shell:openVideo` con la ruta.
- `apps/desktop/src/main/index.ts`: al terminar de cargar la ventana, si `process.argv` trae un
  vídeo, envía `shell:openVideo`; `second-instance` lee `commandLine` igual.
- Renderer (`app/event-pump.ts`): `shell:openVideo` abre el vídeo como «Elegir video».
- `apps/desktop/tests/unit-node/window/open-args.test.ts` (nuevo).

**No hacer.** No registrar asociaciones de archivo (plan del instalador). No abrir más de un vídeo
(plan `recetas-y-lotes`).

**Cierre.** `pnpm verify`. Con `pnpm dev -- -- ruta\video.mp4` y con un segundo arranque teniendo
la app abierta: el vídeo aparece en el escenario.

```check
file apps/desktop/src/main/window/open-args.ts
tested apps/desktop/src/main/window/open-args.ts
contains apps/desktop/src/main/index.ts "shell:openVideo"
contains packages/contracts/src/ipc.ts "shell:openVideo"
```

### [ ] Fase 4: la ventana vuelve donde estaba

**Objetivo.** Al cerrar se guardan tamaño, posición y maximizado; al abrir se restauran, salvo que
el sitio guardado ya no caiga en ninguna pantalla (monitor desconectado): entonces va centrada con
el tamaño por defecto.

**Cambios.**

- `apps/desktop/src/main/window/window-bounds.ts` (nuevo): función pura que, de lo guardado y las
  áreas de trabajo de `screen.getAllDisplays()`, devuelve los límites a usar; y lectura y escritura
  atómica (temporal + `rename`, como `services/settings.ts`) de `window.json` en `userData`.
- `apps/desktop/src/main/window/create-window.ts`: crea la ventana con esos límites,
  maximiza si tocaba y guarda `getNormalBounds()` e `isMaximized()` al cerrar.
- `apps/desktop/tests/unit-node/window/window-bounds.test.ts` (nuevo): fuera de pantalla, pantalla
  más pequeña, sin archivo.

**No hacer.** No guardar el tamaño del inspector ni el estado de la cola: no son de la ventana.

**Cierre.** `pnpm verify`. Con `pnpm dev`: mover y redimensionar, cerrar y abrir; aparece igual.

```check
file apps/desktop/src/main/window/window-bounds.ts
tested apps/desktop/src/main/window/window-bounds.ts
contains apps/desktop/src/main/window/create-window.ts "getNormalBounds"
```
