# La pantalla del editor

## Problema y alcance

- La app conoce un solo vídeo: el estado es un archivo abierto
  (`apps/desktop/src/renderer/features/workspace/workspace.slice.ts:17-37`) y al soltar varios entra
  el primero (`apps/desktop/src/renderer/features/workspace/hooks/use-video-drop.ts:59`).
- Los proyectos existen en main (`packages/contracts/src/ipc.ts:78-82`) y ninguna pantalla los usa.
- El tiempo es una barra en segundos sobre el vídeo entero
  (`apps/desktop/src/renderer/features/workspace/viewer/TransportSeek.tsx`): no hay clips que mover
  ni cortar.

Se gana un editor de verdad: Inicio, medios, línea de tiempo, reproducción exacta y encuadre con el
puntero. Son dos pantallas, Inicio y Editor; todo lo demás se abre encima. Fuera: el panel derecho
(`panel-de-opciones.md`), la tira con imagen real, el imán y el menú del clip
(`corte-al-fotograma.md`), exportar y el resto de Inicio (`exportar-y-proyectos.md`), copias y
recuperación (`proyecto-a-salvo.md`). Cada función aparece cuando su plan la entrega: ni botones
apagados ni «próximamente».

Mientras tanto: el commit anterior a la fase 2 lleva la etiqueta `mejorador`, para quien quiera
mejorar un vídeo suelto antes de que llegue la pestaña IA. La cola vieja sigue montada y solo asoma
si tiene trabajos, hasta que `exportar-y-proyectos.md` la quite.

## Librerías antes que código

No entra ninguna. El pintor es `@enhancr/compositor`; lo demás, piezas de `@enhancr/ui`.

| Candidata | Decisión |
| --------- | -------- |
| `@xzdarcy/react-timeline-editor` 1.0.0 (MIT, 2026-01-25) | No. Cuenta en segundos y pinta con funciones por prop; aquí manda el fotograma |
| `@designcombo/timeline` 5.5.8 (2025-12-05) | No. Más de doce meses sin publicar y sin licencia en el registro |
| `@tanstack/react-virtual` 3.15.4 (MIT, 2026-12-18) | No. A la vista hay decenas de elementos: se pintan los que tocan la ventana |
| `zundo` 2.3.0 (MIT, 2024-11-17) | No. Dos años sin publicar; el historial es una pila con tope |

Ninguna función importa a otra: `app/App.tsx` las une y se hablan por `shell/`
(`.dependency-cruiser.cjs:92-100`). Lo puro va en el `lib/` de cada una. Textos en `editor.json`.

## Fases

### [ ] Fase 1: un proyecto abierto que se edita, se deshace y se guarda

**Objetivo.** Existe el documento con sus ediciones, probado sin pantalla.

**Cambios.** `features/project/` (nueva): `lib/edits.ts`, `lib/history.ts`, `project-store.ts`.
`shell/editor-store.ts` (nuevo) enseña a las demás funciones el documento, lo elegido, el cabezal, si
se reproduce y una tabla de acciones con tipos. Los elegidos son una lista desde el principio.

| Edición | Regla |
| ------- | ----- |
| Añadir | En el corte más cercano al puntero o, con «+» o doble clic, al cabezal. Un vídeo entra entero (`longest`); una imagen, 5 s |
| Dividir | Solo si el cabezal cae dentro. La parte derecha lleva id nuevo y queda elegida |
| Quitar lo de antes, lo de después | Recorta el clip bajo el cabezal hasta él |
| Recortar un borde | De un fotograma a lo que da el medio; el resto de la pista se corre |
| Eliminar | Cierra el hueco y elige el siguiente o, si no hay, el anterior. El cabezal que estaba dentro va al corte |
| Mover | A otro corte. Soltar en su sitio no hace nada |

- Todo pasa por `clip-time.ts`: ninguna edición cambia un fotograma que ya se veía.
- Historial de 100 pasos, solo de la sesión. Un gesto es un paso; Esc lo cancela sin dejar rastro.
  Deshacer devuelve también lo elegido y el cabezal.
- Guarda 800 ms después del último gesto, nunca a mitad de uno, una escritura a la vez y en orden.
  Al salir del proyecto espera a que termine. Si falla: «No se pudo guardar» con «Reintentar», y los
  cambios siguen ahí.

**No hacer.** Copias ni recuperación. Guardar el historial en disco.

**Cierre.** `pnpm exec vitest run edits history project-store`. Mil ediciones al azar, con semilla
fija, y deshacer todo deja el documento del principio; clip de un fotograma; dividir en el borde;
borrar el último clip; una respuesta de guardado que llega tarde.

```check
file apps/desktop/src/renderer/features/project/lib/edits.ts
file apps/desktop/src/renderer/features/project/lib/history.ts
file apps/desktop/src/renderer/features/project/project-store.ts
tested apps/desktop/src/renderer/features/project/project-store.ts
file apps/desktop/src/renderer/shell/editor-store.ts
tested apps/desktop/src/renderer/shell/editor-store.ts
```

### [ ] Fase 2: Inicio y el marco del editor

**Objetivo.** La app abre en la lista de proyectos; «Nuevo proyecto» lleva al editor vacío.

**Cambios.**

- `features/home/` (nueva): `HomeView.tsx` y `ProjectCard.tsx`, con miniatura, nombre, duración y
  fecha, del último editado al más viejo. Sin proyectos, solo «Nuevo proyecto» y una línea.
- «Nuevo proyecto» abre el editor en 16:9 y no pregunta nada, ni el nombre: sale «Sin nombre» y se
  cambia en la barra de título. Un proyecto sin medios ni cambios se borra solo al volver.
- `app/App.tsx` elige entre Inicio y Editor. La barra de título lleva volver, nombre, «Guardado» y
  ajustes; nada de modelos ni de tarjeta gráfica.
- `app/EditorScreen.tsx` (nuevo) reparte: medios a la izquierda (`clamp(248px, 20vw, 288px)`), visor
  al centro y línea de tiempo abajo (272 px). Mínimo 1040 × 640. La columna derecha llega con su
  plan; hasta entonces ese ancho es del visor.
- Sale la pantalla vieja: `Workspace.tsx`, `SourceFacts.tsx`, `viewer/` y `hooks/` de
  `features/workspace/`, con sus pruebas. Se quedan `inspector/`, `lib/` y `store/`: los retiran
  `panel-de-opciones.md` y `procesado-visible.md`.

**No hacer.** Un diálogo de proyecto nuevo, sugerencias ni plantillas.

**Cierre.** `pnpm exec vitest run HomeView EditorScreen`. Con `pnpm dev`: crear, volver sin tocar nada
(no queda), crear, nombrar, cerrar y reabrir; 200 proyectos; a 1040 × 640 en claro y en oscuro.

```check
file apps/desktop/src/renderer/features/home/HomeView.tsx
tested apps/desktop/src/renderer/features/home/HomeView.tsx
file apps/desktop/src/renderer/app/EditorScreen.tsx
tested apps/desktop/src/renderer/app/EditorScreen.tsx
no-file apps/desktop/src/renderer/features/workspace/Workspace.tsx
no-file apps/desktop/src/renderer/features/workspace/viewer/TransportSeek.tsx
```

### [ ] Fase 3: el panel de Medios

**Objetivo.** Importar, ver qué pasa con cada archivo y llevarlo al montaje.

**Cambios.** `features/library/` (nueva): `MediaPanel.tsx`, `MediaTile.tsx` y `hooks/use-import.ts`,
sobre `medios-y-lienzo.md`.

- «Importar», soltar archivos en cualquier parte del editor o Ctrl O. Soltados sobre la línea de
  tiempo entran además en ese corte.
- Dos columnas: miniatura, nombre, duración y una marca si ya está en el montaje. Mientras se analiza
  o se prepara, el avance va en su sitio. Un fallo dice el motivo en una línea y deja quitarlo.
- Arrastrar, doble clic o «+» lo añaden. Quitar un medio usado pregunta: «También se quitan sus 3
  clips». Es un paso de deshacer.
- Vacío: «Importar» y «Arrastra aquí tus videos y fotos».

**No hacer.** Carpetas, etiquetas ni buscador de medios. Pestañas de Audio, Texto o Transiciones.

**Cierre.** `pnpm exec vitest run MediaPanel use-import`. Con `pnpm dev`: 30 archivos de una vez, uno
dañado, uno variable y uno sin permiso; quitar uno usado y deshacer.

```check
file apps/desktop/src/renderer/features/library/MediaPanel.tsx
tested apps/desktop/src/renderer/features/library/MediaPanel.tsx
tested apps/desktop/src/renderer/features/library/MediaTile.tsx
file apps/desktop/src/renderer/features/library/hooks/use-import.ts
```

### [ ] Fase 4: la línea de tiempo

**Objetivo.** Los clips se ven a escala y se eligen, mueven, dividen y recortan.

**Cambios.**

- `packages/ui/src/lib/timeline-scale.ts` (nuevo, puro): píxeles por fotograma, fotograma bajo un
  píxel y marcas de la regla: de 1, 2, 5, 10 y 15 fotogramas y de 1, 2, 5, 10, 20, 30 y 60 s, con al
  menos 64 px entre números. Al acercar dice «0:08» y «12 f».
- `packages/ui/src/components/media/` (nuevos): `TimelineRuler.tsx`, `TimelineClip.tsx` y
  `TimelinePlayhead.tsx`, sin dominio.
- `features/timeline/` (nueva): `Timeline.tsx`, `TimelineToolbar.tsx`, `hooks/use-clip-drag.ts` y
  `hooks/use-editor-keys.ts`. La barra: deshacer, rehacer, dividir, quitar lo de antes, quitar lo de
  después, eliminar, zoom.
- Zoom de «todo cabe» a 24 px por fotograma; `corte-al-fotograma.md` lo lleva a uno solo. Con Ctrl y
  rueda, el fotograma bajo el puntero no se mueve. Mayús Z, todo.
- Se pintan solo los clips y marcas que tocan la ventana. Al arrastrar cerca del borde, se desplaza.
- Teclas: Espacio; ← y → un fotograma; con Mayús, un segundo; ↑ y ↓ cortes; S o Ctrl B dividir; Q y W
  quitar lo de antes y lo de después; Supr; Ctrl Z; Ctrl Mayús Z. Callan mientras se escribe o hay un
  modal. Varios a la vez se eligen desde `panel-de-opciones.md`.

**No hacer.** Leer el estado desde `packages/ui`. Onda ni imágenes en la tira.

**Cierre.** `pnpm exec vitest run timeline-scale Timeline use-clip-drag`. Con `pnpm dev`: 2 h a 60 fps
con 500 clips a 60 cuadros por segundo de pantalla al desplazar; dividir en el 412, borrar lo de
antes, mover el borde al 413 con →, y deshacer tres veces.

```check
file packages/ui/src/lib/timeline-scale.ts
tested packages/ui/src/lib/timeline-scale.ts
file packages/ui/src/components/media/TimelineClip.tsx
file apps/desktop/src/renderer/features/timeline/Timeline.tsx
file apps/desktop/src/renderer/features/timeline/TimelineToolbar.tsx
tested apps/desktop/src/renderer/features/timeline/hooks/use-clip-drag.ts
```

### [ ] Fase 5: reproducir sin perder un fotograma

**Objetivo.** El visor enseña el fotograma exacto del cabezal y cruza los cortes sin tropiezo.

**Cambios.** `features/viewer/` (nueva): `ViewerStage.tsx`, `TransportBar.tsx`, `lib/playback.ts` y
`hooks/use-playback.ts`. Unos `<video>` ocultos dan la imagen y `@enhancr/compositor` la pinta.

- WebGL rechaza un vídeo de otro origen: `window/media-protocol.ts:11-18` suma `corsEnabled`, la
  respuesta permite solo el origen de la ventana y el `<video>` pide `crossOrigin="anonymous"`.
- En pausa: se busca `(n + 0,5)·den/num`, se confirma por el `mediaTime` de
  `requestVideoFrameCallback` y, hasta que llega el pedido, se queda el último pintado. De varias
  búsquedas seguidas vale la última.
- Al reproducir: la ruta de imagen y sonido que eligió `pruebas-previas.md`. El clip siguiente espera
  parado en su primer fotograma desde 1 s antes.
- El lienzo mide lo que ocupa en pantalla, sin pasar del tamaño del proyecto. Pantalla completa con su
  botón; Esc sale.
- Al llegar al final se para en el último fotograma; reproducir desde ahí vuelve al principio.
- Un medio que falta o no abre deja un recuadro con su nombre; lo demás sigue.

**No hacer.** Bajar la exactitud para ir más rápido. Sonido al arrastrar el cabezal.

**Cierre.** `pnpm exec vitest run playback`. Con `pnpm dev` y vídeos con su número pintado, a 24000/1001
y 30000/1001: 200 saltos al azar sin un número equivocado; 20 cortes seguidos de 1 s sin saltar ni
repetir; dos clips de un fotograma; reproducir 10 min sin crecer más de 100 MB.

```check
file apps/desktop/src/renderer/features/viewer/ViewerStage.tsx
tested apps/desktop/src/renderer/features/viewer/TransportBar.tsx
file apps/desktop/src/renderer/features/viewer/lib/playback.ts
contains apps/desktop/src/main/window/media-protocol.ts "corsEnabled"
```

### [ ] Fase 6: encuadrar con el puntero

**Objetivo.** El clip elegido se mueve, escala y gira sobre el visor, y el formato se cambia ahí.

**Cambios.**

- `features/viewer/FrameBox.tsx` y `lib/frame-drag.ts` (nuevos): arrastrar mueve; las esquinas
  escalan desde el centro, de 10 a 1000 %; el asa redonda gira. Escriben `x`, `y`, `zoom` y
  `rotation` con la misma acción que usará el panel.
- Se pega al centro y a los bordes del lienzo a menos de 7 px de pantalla, y a −90, 0, 90 y 180° a
  menos de 4°, con guía a la vista. Con Ctrl no se pega.
- Con el recuadro enfocado, las flechas mueven una milésima del lienzo; con Mayús, una centésima.
- El clip sigue agarrable fuera del lienzo. Si sus asas quedan fuera de la vista, «Ver entero» aleja;
  Ctrl y rueda acercan la vista sin tocar el clip.
- `FormatMenu.tsx`: los siete formatos de `RATIO_CHOICES`, junto al reproductor.
- `docs/DESIGN.md`, regla dura 5, y `skills/ui-design/references/layout.md` cuentan la pantalla que
  hay.

**No hacer.** Tamaño ni fps de salida. Animar.

**Cierre.** `pnpm exec vitest run frame-drag FrameBox`. Con `pnpm dev`, un 16:9 en 9:16: llenar,
correr hasta el borde (`x` 1,080), girar 90, cambiar de formato y volver con Ctrl Z. Cada gesto es un
paso.

```check
file apps/desktop/src/renderer/features/viewer/FrameBox.tsx
tested apps/desktop/src/renderer/features/viewer/FrameBox.tsx
file apps/desktop/src/renderer/features/viewer/lib/frame-drag.ts
file apps/desktop/src/renderer/features/viewer/FormatMenu.tsx
absent skills/ui-design/references/layout.md "tira de la cola 48"
```
