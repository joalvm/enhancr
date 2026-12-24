# Escritorio: barra de tareas, avisos, abrir con y ventana

## Problema y alcance

Mejorar o exportar dura de minutos a horas y la persona deja la ventana detrás. Fuera de ella,
enhancr no dice nada:

- Ni el icono enseña avance ni nada avisa al terminar o fallar: `apps/desktop/src/main/index.ts` no
  usa `setProgressBar` ni `setAppUserModelId`.
- Solo la cola vieja evita que el equipo se suspenda (`apps/desktop/src/main/index.ts:70`).
- «Abrir con» y soltar un vídeo en el icono no hacen nada: el segundo proceso solo trae la ventana
  (`apps/desktop/src/main/index.ts:138-148`) y el primero no lee sus argumentos. Además, el que no
  consigue el candado pide salir y sigue ejecutando el arranque
  (`apps/desktop/src/main/index.ts:32-46`).
- La ventana nace siempre en 1360 × 860, con un mínimo de 1024 cuando el editor pide 1040
  (`apps/desktop/src/main/window/create-window.ts:9-12`).

Se gana ver el avance sin abrir la ventana, saber cuándo volver, entrar desde el Explorador y
encontrar la ventana en su sitio. Fuera: registrar extensiones (`instalador.md`), botones en la
miniatura de la barra, varias ventanas y recordar anchos de panel.

## Librerías antes que código

No entra ninguna. Barra, energía y pantallas son de Electron, y el aviso es el `Notification` de
Chromium, que ya tiene los textos traducidos. `electron-window-state` 5.0.3 (MIT) no se publica
desde el 25 de noviembre de 2018 y son 40 líneas sobre `screen.getAllDisplays()`.

## Fases

### [ ] Fase 1: avance en el icono y equipo despierto

**Objetivo.** El icono enseña lo que está en marcha y el equipo no se suspende hasta que acaba.

**Cambios.** `apps/desktop/src/main/window/work-status.ts` (nuevo, puro) convierte el estado de la
exportación, las mejoras y la preparación de modelos en barra y energía. Manda la primera fila que
se cumpla:

| Situación | Barra | Despierto |
| --------- | ----- | --------- |
| Exportando, incluidas las mejoras que haga antes | Su avance | Sí |
| Mejorando | Segundos hechos entre pedidos | Sí |
| Preparando un modelo | El avance de `ajustes-y-modelos.md` | Sí |
| Nada en marcha y lo último falló | Roja, al 100 % | No |
| Nada | Ninguna | No |

- `index.ts` tiene una sola función que aplica el resultado y sustituye a `keepAwake` y al
  `powerSaveBlocker` que la exportación trae de `exportar-y-proyectos.md`. Escribe en la barra
  cuando cambia un 1 % y suelta `powerSaveBlocker` en menos de 1 s al éxito, fallo, cancelación o
  caída del motor. El rojo se va al enfocar la ventana.
- Cerrar la tapa suspende igual. Con `powerMonitor`, si 30 s después de volver no hay avance, la
  tarea se detiene y falla con «El equipo se suspendió». Lo hecho se conserva y «Reintentar» sigue
  desde ahí.

**No hacer.** Mantener encendida la pantalla. Enseñar un avance que el editor no enseñe.

**Cierre.** `pnpm exec vitest run work-status`: una prueba por fila, y fallo seguido de otra tarea.
Con `pnpm dev`: exportar, minimizar y ver el icono; `powercfg /requests`, como administrador, lista
enhancr solo mientras trabaja.

```check
file apps/desktop/src/main/window/work-status.ts
tested apps/desktop/src/main/window/work-status.ts
matches apps/desktop/src/main /setProgressBar/
matches apps/desktop/src/main /powerMonitor/
```

### [ ] Fase 2: un aviso cuando hay que volver

**Objetivo.** Con la ventana sin foco, lo que termina o falla avisa una vez, y pulsar el aviso la
trae.

**Cambios.**
- `index.ts`: `app.setAppUserModelId('app.enhancr.desktop')` antes de crear la ventana, el mismo id
  que pondrá el instalador; en desarrollo, `process.execPath`. Sin él, Windows no enseña el aviso.
- `apps/desktop/src/renderer/shell/hooks/use-notifications.ts` (nuevo) lee `shell/live-message.ts`,
  de `accesibilidad.md`: lo que se anuncia y lo que se avisa no pueden discrepar. Una mejora pedida
  o una exportación da un aviso, no uno por bloque ni por clip.
- Título y una línea: «Exportación terminada» · «noche.mp4»; «No se pudo exportar» · el motivo. Uno
  nuevo de la misma tarea sustituye al anterior con `tag`. Cancelar no avisa.
- `apps/desktop/src/main/window/permissions.ts`, que `audio.md` deja negando todo lo que no está en
  su lista, admite `notifications` para la ventana del editor.
- Al pulsarlo, `window:focus` (nueva en `packages/contracts/src/ipc.ts`) restaura la ventana y la
  enfoca, con el resultado de la exportación a la vista.
- «Avisar al terminar» en Ajustes › General, sí de fábrica: `notifications.whenDone` en
  `packages/contracts/src/settings.ts`.

**No hacer.** Avisar con la ventana enfocada. Pedir permiso: Windows ya deja silenciar la app.

**Cierre.** `pnpm exec vitest run use-notifications`: enfocada, sin foco, apagado, dos mejoras
seguidas y un fallo. Con `pnpm dev`: exportar, cambiar de ventana y pulsar el aviso.

```check
matches apps/desktop/src/main /setAppUserModelId/
contains packages/contracts/src/ipc.ts "window:focus"
file apps/desktop/src/renderer/shell/hooks/use-notifications.ts
tested apps/desktop/src/renderer/shell/hooks/use-notifications.ts
```

### [ ] Fase 3: abrir un vídeo o un proyecto con enhancr

**Objetivo.** «Abrir con», soltar en el icono o `enhancr.exe a.mp4 b.mov` llevan esos archivos a la
app, esté abierta o cerrada.

**Cambios.**
- El proceso sin candado entrega sus argumentos y sale antes de `whenReady`, sin crear ni borrar
  nada.
- `apps/desktop/src/main/window/open-args.ts` (nuevo): de los argumentos y su carpeta de trabajo
  saca medios y proyecto. Salta el ejecutable y las banderas, resuelve rutas relativas, quita
  repetidas y respeta el orden. Vale lo que admite el importador, con una lista común en vez de la
  de `apps/desktop/src/main/ipc.ts:18-21`.
- Un proyecto es su carpeta o su `project.json`, dentro de la carpeta de proyectos. Uno de fuera se
  rechaza: «Ese proyecto no está en tu carpeta de proyectos». Lo que falta o no se admite se dice
  por su nombre, y lo demás entra.
- `apps/desktop/src/main/services/open-requests.ts` (nuevo): el Explorador lanza un proceso por
  archivo y sin orden fijo, así que lo que llega en 500 ms es una sola petición, por orden natural
  de nombre. Se guarda hasta que la pantalla la confirma; confirmada, no se repite aunque se
  recargue.
- Evento `shell:openPaths`. En Inicio crea un proyecto y lo abre; en el editor los añade a Medios,
  sin tocar la línea de tiempo; un proyecto guarda el actual y lo cambia. Mientras se exporta
  espera: «Se abrirá al terminar la exportación».

**No hacer.** Importar una carpeta entera ni copiar los originales. Registrar extensiones.

**Cierre.** `pnpm exec vitest run open-args open-requests`: espacios, tildes, ruta de red, archivo
que ya no está, 40 vídeos de una vez y llegada a mitad de una exportación. Después,
`pnpm dev -- -- "D:\mi vídeo.mp4"`, y otra vez con la app abierta.

```check
file apps/desktop/src/main/window/open-args.ts
tested apps/desktop/src/main/window/open-args.ts
file apps/desktop/src/main/services/open-requests.ts
tested apps/desktop/src/main/services/open-requests.ts
contains packages/contracts/src/ipc.ts "shell:openPaths"
```

### [ ] Fase 4: la ventana donde estaba

**Objetivo.** Vuelve con su tamaño, su sitio y su estado, y siempre a la vista.

**Cambios.** `apps/desktop/src/main/window/window-bounds.ts` (nuevo): una función pura decide con lo
guardado y las áreas de trabajo de los monitores.

| Caso | Resultado |
| ---- | --------- |
| Nada guardado, o no se entiende | 1360 × 860, centrada en el monitor principal y recortada a su área |
| Se ven al menos 200 × 44 px de la barra de título en algún monitor | Donde estaba |
| No se ven: monitor desconectado o cambiado de sitio | Mismo tamaño, centrada en el principal |
| Más grande que su monitor | Recortada a él |
| Estaba maximizada | Maximizada en su monitor; al restaurar, el tamaño de antes |
| Área menor que 1040 × 640, como 1366 × 768 al 150 % | Ocupa el área entera, y el mínimo baja con ella |

- El mínimo pasa a 1040 × 640. `window.json` vive en `userData` y se escribe en un temporal con
  `rename`, 500 ms después del último cambio y al cerrar. Guarda `getNormalBounds()` y si estaba
  maximizada; nunca minimizada ni a pantalla completa.
- La ventana oculta que exporta no guarda ni restaura nada.

**No hacer.** Guardar anchos de panel, zoom ni pestaña: son de la pantalla.

**Cierre.** `pnpm exec vitest run window-bounds`: una prueba por fila, con escalas distintas por
monitor y con coordenadas negativas. Con `pnpm dev`: mover, maximizar, cerrar y abrir; repetir sin
el segundo monitor.

```check
file apps/desktop/src/main/window/window-bounds.ts
tested apps/desktop/src/main/window/window-bounds.ts
matches apps/desktop/src/main /getNormalBounds/
```
