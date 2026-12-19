# Integración con el escritorio: barra de tareas, avisos, abrir con y ventana

## Dolor de hoy

Un procesado o una exportación duran de minutos a horas y la persona deja la ventana detrás. Hoy,
fuera de la ventana, enhancr no dice nada:

1. **La barra de tareas no muestra progreso.** `apps/desktop/src/main/index.ts:143-151` bloquea la
   suspensión (`keepAwake`) mientras hay trabajo en marcha, pero nunca llama a
   `BrowserWindow.setProgressBar`.
2. **Terminar o fallar no avisa.** Si el procesado del proyecto acaba o una exportación falla con
   la ventana minimizada, solo se sabe al volver. No hay notificación ni `setAppUserModelId`, que
   Windows necesita para mostrarlas con el nombre de la app.
3. **«Abrir con» no hace nada.** `app.on('second-instance')` (`index.ts:104-114`) solo enfoca la
   ventana e ignora `commandLine`; el primer arranque tampoco lee `process.argv`. Arrastrar un vídeo
   al icono o abrirlo desde el Explorador deja la app donde estaba.
4. **La ventana olvida su sitio.** Nada guarda tamaño, posición ni si estaba maximizada: cada
   arranque vuelve al tamaño por defecto (`window/create-window.ts`, 1360×860).

## Ganancia

El avance del procesado y de la exportación se ve en la barra de tareas; terminar o fallar avisa
con una notificación del sistema que, al pulsarla, trae la ventana; un vídeo abierto con enhancr
llega a un proyecto; la ventana vuelve donde estaba.

## Fuera

- Botones en la miniatura de la barra de tareas: main no tiene textos traducidos y traerlos pide
  un seam nuevo; se valora cuando haya más de una orden que poner ahí.
- Asociar extensiones de vídeo en el instalador: va en el plan del instalador, que depende de la
  fase 3 de este.

## Librerías antes que código

| Pieza                       | Candidata              | Versión | Licencia | Publicada  | Decisión | Motivo                                                                                    |
| --------------------------- | ---------------------- | ------- | -------- | ---------- | -------- | ----------------------------------------------------------------------------------------- |
| Progreso en barra de tareas | —                      | —       | —        | —          | no entra | `BrowserWindow.setProgressBar` de Electron, con modos `normal` y `error`.                |
| Notificaciones              | —                      | —       | —        | —          | no entra | API `Notification` del renderer (Chromium) con textos de `@i18n`; Electron la lleva al sistema. |
| Guardar la ventana          | `electron-window-state` | 5.0.3   | MIT      | 2022-06-16 | no entra | Más de cuatro años sin publicar; son 40 líneas con `screen.getAllDisplays`.               |

## Dónde vive cada pieza

- Traducir el estado del procesado y el de la exportación a la barra de tareas, leer `argv` y
  recolocar la ventana son decisiones de main sin DOM: funciones puras en
  `apps/desktop/src/main/window/`, probadas en `desktop-node`.
- El texto de la notificación es de la interfaz: la crea el renderer, que tiene `@i18n`.
- Los mensajes nuevos entre procesos (`window:focus`, `shell:openVideo`) van en
  `packages/contracts/src/ipc.ts`.

## Fases

### [ ] Fase 1: el avance en la barra de tareas

**Objetivo.** El icono de la barra de tareas muestra el avance: el de la exportación mientras
exporta y, si no, la proporción de segmentos hechos del proyecto; rojo si lo último que terminó
falló y no hay nada en marcha; vacío cuando no hay nada.

**Cambios.**

- `apps/desktop/src/main/window/taskbar.ts` (nuevo): función pura que, del estado del procesado y
  del de la exportación, da `{ progress, mode }` para `setProgressBar`. Exportando: su progreso;
  con segmentos en marcha: hechos entre totales; último resultado fallido y nada en marcha: `error`
  al 100 %; nada: `-1`.
- `apps/desktop/src/main/index.ts`: al cambiar el estado del procesado o el de la exportación,
  aplica el resultado a `mainWindow.setProgressBar`.
- `apps/desktop/tests/unit-node/window/taskbar.test.ts` (nuevo): un caso por situación.

**No hacer.** No tocar el renderer: la píldora de la titlebar no cambia.

**Cierre.** `pnpm verify`. Con `pnpm dev`: exportar y minimizar; el icono avanza.

```check
file apps/desktop/src/main/window/taskbar.ts
tested apps/desktop/src/main/window/taskbar.ts
file apps/desktop/tests/unit-node/window/taskbar.test.ts
contains apps/desktop/src/main/index.ts "setProgressBar"
```

### [ ] Fase 2: aviso del sistema al terminar o al fallar

**Objetivo.** Con la ventana sin foco, que el proyecto quede procesado, que la exportación termine
o que algo falle muestra una notificación de Windows («Exportación terminada · *proyecto.mp4*»,
«No se pudo exportar» con el texto de `errors`). Pulsarla trae la ventana. Se apaga en Ajustes.

**Cambios.**

- `apps/desktop/src/main/index.ts`: `app.setAppUserModelId` con el id de la app antes de crear la
  ventana.
- `packages/contracts/src/ipc.ts`: comando `window:focus`, que main atiende restaurando y enfocando
  la ventana.
- `packages/contracts/src/settings.ts`: `notify: z.boolean().default(true)` en un grupo nuevo
  `notifications`.
- `features/processing/hooks/use-notifications.ts` (nuevo): lee el mensaje que decide
  `features/processing/lib/live-message.ts` (de `accesibilidad`); si lo hay, `!document.hasFocus()`
  y el ajuste lo permite, `new Notification(...)` cuyo `onclick` envía `window:focus`.
- Ajustes: `SwitchField` «Avisar al terminar» en General; `shell.json` y `settings.json` en/es con
  los textos.

**No hacer.** No avisar con la ventana enfocada ni por cada segmento: un aviso por proyecto y por
exportación.

**Cierre.** `pnpm verify`. Con `pnpm dev`: exportar un vídeo corto y cambiar a otra ventana; llega
el aviso y pulsarlo trae enhancr.

```check
contains apps/desktop/src/main/index.ts "setAppUserModelId"
contains packages/contracts/src/ipc.ts "window:focus"
contains packages/contracts/src/settings.ts "notify"
file apps/desktop/src/renderer/features/processing/hooks/use-notifications.ts
```

### [ ] Fase 3: abrir un vídeo con enhancr

**Objetivo.** `enhancr.exe ruta\a.mp4 ruta\b.mp4`, abrir con enhancr desde el Explorador o soltar
vídeos en el icono los lleva a la app, con la app cerrada o ya abierta: sin proyecto abierto crean
uno con ellos (pidiendo el nombre, como en Proyectos); con un proyecto abierto, se añaden a Medios.

**Cambios.**

- `apps/desktop/src/main/window/open-args.ts` (nuevo): función pura que, de un `argv`, devuelve las
  rutas existentes con extensión de vídeo conocida (la misma lista que el filtro del diálogo de
  abrir en `main/ipc.ts`), ignorando banderas de Electron y Chromium.
- `packages/contracts/src/ipc.ts`: evento main → renderer `shell:openVideo` con las rutas.
- `apps/desktop/src/main/index.ts`: al terminar de cargar la ventana, si `process.argv` trae
  vídeos, envía `shell:openVideo`; `second-instance` lee `commandLine` igual.
- Renderer (`app/event-pump.ts`): `shell:openVideo` los trata igual que soltarlos sobre Proyectos o
  sobre el editor.
- `apps/desktop/tests/unit-node/window/open-args.test.ts` (nuevo).

**No hacer.** No registrar asociaciones de archivo (plan del instalador).

**Cierre.** `pnpm verify`. Con `pnpm dev -- -- ruta\video.mp4` y con un segundo arranque teniendo
la app abierta: los vídeos entran al proyecto.

```check
file apps/desktop/src/main/window/open-args.ts
tested apps/desktop/src/main/window/open-args.ts
file apps/desktop/tests/unit-node/window/open-args.test.ts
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
  atómica (temporal + `rename`, con `fs/promises`) de `window.json` en `userData`.
- `apps/desktop/src/main/window/create-window.ts`: crea la ventana con esos límites, maximiza si
  tocaba y guarda `getNormalBounds()` e `isMaximized()` al cerrar.
- `apps/desktop/tests/unit-node/window/window-bounds.test.ts` (nuevo): fuera de pantalla, pantalla
  más pequeña, sin archivo.

**No hacer.** No guardar el ancho del panel de Medios ni el zoom de la línea de tiempo: no son de
la ventana.

**Cierre.** `pnpm verify`. Con `pnpm dev`: mover y redimensionar, cerrar y abrir; aparece igual.

```check
file apps/desktop/src/main/window/window-bounds.ts
tested apps/desktop/src/main/window/window-bounds.ts
file apps/desktop/tests/unit-node/window/window-bounds.test.ts
contains apps/desktop/src/main/window/create-window.ts "getNormalBounds"
```
