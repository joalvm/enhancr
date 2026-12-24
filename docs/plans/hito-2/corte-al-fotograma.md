# Cortar en el fotograma exacto

## Problema y alcance

Cortar «donde cambia la imagen» falla por poco: quedan uno o dos fotogramas de la otra toma. Mientras
las dos mitades tienen el mismo encuadre no se nota. Al mover una, esos fotogramas se quedan donde
estaban y el vídeo da un parpadeo. Pasa por tres motivos:

- El zoom no llega a separar un fotograma del siguiente: `pantalla-del-editor.md` lo deja en 24 px.
- La tira no enseña qué imagen hay en cada uno, así que se corta a ciegas.
- Nada avisa de que quedó un resto.

Medido con `scdet` a 320 px de ancho: los cambios de imagen de un minuto a 1080p30 salen en 1,9 s, 5
de 5 en su fotograma. Buscar un fotograma suelto cuesta 16 ms con clave cada 30 y 134 ms cada 250.

Se gana ver, encontrar y cortar en el fotograma que se quiere, y un aviso si algo quedó. Fuera:
exportar con la prueba de cada corte (`exportar-y-proyectos.md`), congelar (`velocidad.md`), separar
el audio (`audio.md`) y poner encima (`capas.md`), que suman su línea al menú.

## Librerías antes que código

No entra ninguna. El ffmpeg incluido trae `scdet` y saca las imágenes. PySceneDetect haría lo mismo
desde Python con OpenCV detrás, y la detección tiene que funcionar sin el motor de IA.

## Fases

### [ ] Fase 1: acercarse hasta un fotograma

**Objetivo.** Un fotograma ocupa hasta 200 px, y cortar ahí es pulsar justo en la línea.

**Cambios.**

- `packages/ui/src/lib/timeline-scale.ts`: `MAX_FRAME_PX = 200`. Desde 8 px por fotograma la regla
  marca cada uno y el que está bajo el cabezal se sombrea entero.
- El deslizador va en escala logarítmica de «todo cabe» al máximo: cada paso multiplica igual. `+` y
  `−` avanzan un 25 %. Doble clic en el deslizador alterna entre todo y un fotograma.
- Al acercar con botones o teclas, el centro es el cabezal; con Ctrl y rueda, el puntero.
- El cabezal cae siempre en el borde izquierdo de un fotograma: nunca entre dos.
- A 200 px por fotograma, 2 h a 60 fps miden 86 millones de píxeles, más de lo que un navegador deja
  desplazar: la tira se pinta relativa a la ventana, con su propia barra de desplazamiento.

**No hacer.** Un segundo control de zoom «de precisión».

**Cierre.** `pnpm exec vitest run timeline-scale`: ida y vuelta de píxel a fotograma en 10 000 puntos,
al principio y al final de 2 h a 60 fps, sin un error de redondeo. Con `pnpm dev`: del total a un
fotograma en un gesto.

```check
contains packages/ui/src/lib/timeline-scale.ts "MAX_FRAME_PX"
file apps/desktop/src/renderer/features/timeline/TimelineScroll.tsx
tested apps/desktop/src/renderer/features/timeline/TimelineScroll.tsx
```

### [ ] Fase 2: la imagen de cada fotograma

**Objetivo.** La tira enseña lo que hay de verdad en cada sitio; de cerca, la imagen de ese
fotograma y no la de su vecino.

**Cambios.** `apps/desktop/src/main/services/strip.ts` y
`apps/desktop/src/renderer/features/timeline/FrameStrip.tsx` (nuevos), por la ruta que eligió
`pruebas-previas.md` en su veredicto 4.

| Zoom | Qué se ve |
| ---- | --------- |
| Una celda abarca varios fotogramas | El primero de la celda, exacto a ± medio ancho de celda |
| 40 px o más por fotograma | Una imagen por fotograma: la de ese número |

- La celda pide su fotograma con `sourceFrameAt`: vale igual acelerado, en marcha atrás, quieto o a
  otra cadencia. Al dividir o recortar no se pide nada nuevo.
- Mientras llega, la celda tiene el gris del clip. Nunca una imagen vecina en su lugar.
- Lo visible primero; al desplazar, lo que salió de la vista se cancela. 500 imágenes en memoria como
  mucho. Reproducir tiene prioridad.
- Clips de menos de 24 px, sin imagen. Un medio que falta, tampoco.
- Si gana guardar en disco, el mismo commit cambia la regla de `skills/performance/SKILL.md:58-60`.

**No hacer.** Sacar imágenes con el `<video>` del visor. Tapar con la imagen el nombre del clip.

**Cierre.** `pnpm exec vitest run strip`, con vídeos con número pintado: 200 posiciones, la primera y
la última, a 23,976 en 30, a 0,5×, a 3× y hacia atrás. Con `pnpm dev`: 64 celdas exactas en 500 ms o
menos y ningún fotograma perdido al reproducir.

```check
file apps/desktop/src/main/services/strip.ts
file apps/desktop/tests/unit-node/services/strip.test.ts
file apps/desktop/src/renderer/features/timeline/FrameStrip.tsx
tested apps/desktop/src/renderer/features/timeline/FrameStrip.tsx
```

### [ ] Fase 3: dónde cambia la imagen

**Objetivo.** La app encuentra los cambios de toma y deja saltar a ellos.

**Cambios.**

- `apps/desktop/src/main/services/image-changes.ts` (nuevo): `scdet` a 320 px, una vez por medio, al
  importar y en segundo plano. Guarda los números de fotograma en `<proyecto>/changes/`, con la
  identidad del medio. El cambio `k` es el primer fotograma de la toma nueva.
- Umbral 10 de `scdet`. Dos cambios a menos de 3 fotogramas son uno: un destello no es una toma.
- En la tira, una marca corta en el borde superior del clip desde 2 px por fotograma.
- ↑ y ↓ saltan al corte o cambio anterior y siguiente.
- «Dividir en cada cambio de imagen», en el menú del clip, como un solo paso de deshacer.
- Un fundido no tiene un fotograma de cambio: no se marca. Un medio sin cambios no enseña nada.

**No hacer.** Dividir solo. Usar un modelo de IA. Marcar sobre la regla.

**Cierre.** `pnpm exec vitest run image-changes`, con vídeos de cambios conocidos: 20 de 20 exactos en
cortes secos; cero en un fundido de 1 s; cero en un destello de un fotograma; medio de un fotograma;
2 h en segundo plano sin frenar el visor; cancelar al cerrar.

```check
file apps/desktop/src/main/services/image-changes.ts
tested apps/desktop/src/main/services/image-changes.ts
contains packages/i18n/src/lang/es/editor.json "Dividir en cada cambio de imagen"
```

### [ ] Fase 4: avisar de los restos

**Objetivo.** Ningún corte deja uno, dos o tres fotogramas de otra toma sin que se diga.

**Cambios.** `features/timeline/lib/leftovers.ts` (nuevo, puro) y `LeftoverNotice.tsx`.

- Hay resto si un cambio de imagen cae a 1, 2 o 3 fotogramas del montaje de un borde del clip, y el
  borde es un corte de verdad: si el clip vecino continúa la misma fuente (`continuesSource`) y los
  dos tienen el mismo encuadre, todavía no se ve y no se avisa. Se avisa en cuanto uno se mueve.
- En el borde sale un triángulo. Al pulsarlo, o justo después de cortar: «Quedan 2 fotogramas de otra
  toma. Si encuadras distinto cada pedazo, se ve un parpadeo.», con «Ajustar el corte» y «Dejarlo
  así».
- «Ajustar el corte» lleva el corte al cambio: los restos pasan al vecino si continúa la fuente; si
  no, se recortan. Un paso de deshacer.
- «Dejarlo así» se recuerda por clip y borde (`keepLeftover`, en el proyecto) hasta que ese borde se
  mueva. Sube `schemaVersion`.
- `shell/editor-store.ts` da la cuenta de restos. El modal de exportar la enseña con «Revisar», que
  lleva al primero: lo conecta el último en integrarse entre este plan y `exportar-y-proyectos.md`.

**No hacer.** Mover un corte sin permiso. Avisar durante un arrastre. Tapar la tira con el aviso.

**Cierre.** `pnpm exec vitest run leftovers`: resto de 1, 2, 3 y 4 (el 4 no avisa); al principio y al
final; clip de dos fotogramas, los dos de otra toma; a 0,5× y a 2×; cadencias mezcladas; aceptar,
deshacer y volver a cortar.

```check
file apps/desktop/src/renderer/features/timeline/lib/leftovers.ts
tested apps/desktop/src/renderer/features/timeline/lib/leftovers.ts
file apps/desktop/src/renderer/features/timeline/LeftoverNotice.tsx
contains packages/contracts/src/project.ts "keepLeftover"
contains packages/i18n/src/lang/es/editor.json "Ajustar el corte"
```

### [ ] Fase 5: imán y marcadores

**Objetivo.** Lo que se arrastra cae justo donde interesa, y un punto se puede señalar.

**Cambios.**

- `features/timeline/lib/snap.ts` (nuevo, puro): cortes, cabezal, cambios de imagen, marcadores y
  principio y fin del montaje. Pega a menos de 8 px un borde y a menos de 6 el cabezal; gana el más
  cercano y, a igual distancia, el corte. No pega cuando un fotograma ocupa 8 px o más: ahí se elige a
  mano. Nunca con el propio origen.
- Botón de imán en la barra y N. Con Ctrl sostenido se invierte mientras dura el arrastre.
- `packages/contracts/src/project.ts`: `markers`, fotogramas del montaje, sin repetir y en orden. M
  pone o quita uno en el cabezal. Se arrastran por la regla. Son del montaje: al borrar un clip
  anterior no se mueven, y los que quedan más allá del final se conservan sin pintarse.

**No hacer.** Nombre, color ni lista de marcadores. Pegar mientras se reproduce.

**Cierre.** `pnpm exec vitest run snap`. Con `pnpm dev`: arrastrar un borde hasta un cambio de imagen a
tres niveles de zoom y soltar siempre en su fotograma.

```check
file apps/desktop/src/renderer/features/timeline/lib/snap.ts
file apps/desktop/tests/unit-node/renderer/snap.test.ts
contains packages/contracts/src/project.ts "markers"
```

### [ ] Fase 6: el menú del clip

**Objetivo.** Lo que se usa menos está a un clic derecho, y no en la barra.

**Cambios.** `features/timeline/ClipMenu.tsx` y `features/project/lib/clipboard.ts` (nuevos). El mismo
menú sale con «…» en la barra y con la tecla de menú.

| Opción | Regla |
| ------ | ----- |
| Copiar, Cortar, Pegar (Ctrl C, X, V) | Pega en el corte más cercano al cabezal, con ids nuevos. Vale entre proyectos si el archivo existe |
| Duplicar (Ctrl D) | Detrás del original |
| Dividir (Ctrl B), Dividir en cada cambio de imagen | Apagadas si no hay dónde |
| Reemplazar… | Elige otro medio: conserva largo, encuadre y mejoras. Si el nuevo es más corto, lo dice y acorta |
| Desactivar (V) | `disabled`: ocupa su sitio, se ve el fondo y no suena. En la tira queda a media luz |
| Mover antes, Mover después | Para quien no arrastra |
| Eliminar (Supr) | |

`disabled` va en el contrato y en `sceneAt`. «Copiar opciones» y «Pegar opciones» ya las pone
`panel-de-opciones.md`; los demás planes suman su línea.

**No hacer.** Submenús. Opciones del panel repetidas aquí.

**Cierre.** `pnpm exec vitest run clipboard ClipMenu`: pegar dos veces, pegar con el proyecto vacío,
reemplazar por uno más corto y por una imagen, todos los clips desactivados. Con `pnpm dev`, solo con
el teclado.

```check
file apps/desktop/src/renderer/features/timeline/ClipMenu.tsx
tested apps/desktop/src/renderer/features/timeline/ClipMenu.tsx
file apps/desktop/src/renderer/features/project/lib/clipboard.ts
contains packages/contracts/src/project.ts "disabled"
```
