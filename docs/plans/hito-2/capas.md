# Capas: imágenes y vídeos encima del principal

## Problema y alcance

El proyecto tiene una sola pista de vídeo (`packages/contracts/src/project.ts:63-77`) y cada
fotograma, una imagen sobre negro (`backend/src/pipeline/render/framing.py:27-57`). No se puede
poner un logotipo, una foto ni un segundo vídeo encima, ni tapar una parte, ni quitar un fondo
verde.

Se gana: pistas de encima que siguen al clip sobre el que empiezan, y recorte, máscara, quitar un
color, opacidad y mezcla, también en la principal. Fuera: texto (`texto.md`), entrada, salida y
transiciones (`transiciones-y-animaciones.md`), color (`color.md`), velocidad (`velocidad.md`),
claves (`fotogramas-clave.md`) y el sonido del vídeo de encima (`audio.md`, que se integra después:
hasta entonces no suena). Quitar el fondo con IA es del hito 3 y aquí no aparece.

## Librerías antes que código

No entra ninguna. Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Quitar color, mezclar | `chromakey`, `despill`, `blend` y `overlay` del ffmpeg incluido | Solo servirían al archivo; el visor tendría que imitarlos |
| Máscara y mezcla en GPU | `pixi.js` 8.24.0, MIT, 2026-12-18 | Trae su propio escenario; el compositor ya es WebGL2 y faltan unas decenas de líneas de shader |
| Arrastrar entre pistas | `@dnd-kit/react` 0.5.4, MIT, 2026-12-18 | Anterior a la 1 y sin noción de tiempo; la línea de tiempo ya tiene sus gestos |

## Fases

### [ ] Fase 1: el proyecto guarda capas, y siguen a su clip

**Objetivo.** Las capas se guardan y se reabren igual. Recortar, acelerar, mover o borrar un clip
lleva consigo lo que empieza sobre él.

**Cambios.** En `packages/contracts/src/project.ts`:

- `layerTrackSchema`: `{ kind: 'layer', hidden, items }`, en `tracks` tras la principal; la última
  se pinta encima. Toda capa lleva `id`, `at`, `mediaId` y `Look`. El vídeo suma `Timed` y `steps`;
  la imagen, `length` en fotogramas del montaje, porque no tiene `Timed`. En una capa `fit` es
  siempre `contain` y «Tamaño» 2–200 % es `zoom` de 0,02 a 2.
- `Look` crece en clips y capas, en fracciones. `crop`: `{ top, right, bottom, left }` de 0 a 0,9;
  dos lados opuestos suman 0,95 como mucho. `mask`: `null` o
  `{ shape: 'half' | 'band' | 'circle' | 'box', size: 0,01–1, feather: 0–1, invert }`; al elegir
  una, 0,6, 0 y no. `chroma`: `null` o `{ color, strength: 0–1, feather: 0–1 }`; al marcar,
  `#00B140`, 0,4 y 0,1. `opacity`: 0–1, por defecto 1. `blend`: `normal` (por defecto), `multiply`,
  `screen`, `overlay`, `darken` o `lighten`. Los cinco se copian en `option-copy.ts`.
- Se rechaza: id repetido, medio ausente o de otro tipo, `length` menor que 1, tramo fuera del medio
  y dos intervalos `[at, at + length)` que se pisan en una pista. Una pista vacía no se guarda. Una
  capa puede acabar después del montaje: lo que pasa del final ni se ve ni se exporta. Sube
  `schemaVersion`: valores por defecto y ninguna pista.

`packages/contracts/src/follow.ts`, `follow(before, after)`, pura. Por cada capa:

1. `u` es el clip de `before` con `inicio ≤ at < fin`; `d = at − inicio`. `n` es ese clip en
   `after`. Si lo borraron, la capa se queda donde estaba, dentro del montaje: `min(at, total − 1)`.
   Con la principal vacía, no se mueve.
2. Franja de fuente bajo `d`: `lo = start + d·s`, o `start + (length − d − 1)·s` en marcha atrás;
   `hi = lo + s`. `d′ = round((lo − start′)/s′)`, o `round(length′ − (hi − start′)/s′)` en marcha
   atrás. Con `held` en uno de los dos, o si cambió el medio, `d′ = d`. No vale `clipFrameOf`: a
   0,5× movería un fotograma lo que no cambió.
3. `at′ = inicio′ + min(max(d′, 0), length′ − 1)`, con el mismo largo.
4. De abajo arriba, en cada pista se queda quien ya era de ella y empieza antes. El que lo pisa sube
   a la primera pista de encima con sitio y el mismo `hidden` o, si no hay, a una nueva que lo
   hereda.

En `features/project/lib/edits.ts`, una sola puerta, `editMain(project, edit)`, edita y después
sigue. Dividir no la usa: ningún fotograma cambia de sitio. Lo que parte y además inserta, como
congelar, sigue desde lo ya partido. En un gesto continuo `before` es el proyecto al empezar:
encadenando, ir de 1× a 4× y volver corre la capa 2 fotogramas; así, 0.

**No hacer.** Guardar en la capa a qué clip pertenece: sale de `at`. `keys`, `color`, `enter` y
`exit` son de sus planes.

**Cierre.** `pnpm exec vitest run project-layers follow`: documento anterior, capa de un fotograma,
dos contiguas, solape de uno (no), imagen puesta como vídeo (no). Con A en 0–100, B en 100–200 y una
capa en 130: B pierde 20 o 40 por la izquierda, 110 y 100; B a 2× o 0,5×, 115 y 160; A a 2×, 80; B
en marcha atrás, 169; B delante de A, 30; se borra B, 99; se borra A, 30. Y 10 000 ediciones al azar
con semilla fija (0,1 a 10×, 23,976 en 30 fps, marcha atrás, quietos): sin solapes y, mientras siga
a la vista, el mismo fotograma de fuente bajo el comienzo; al invertir el sentido se admite uno de
diferencia.

```check
contains packages/contracts/src/project.ts "layerTrackSchema"
file packages/contracts/src/follow.ts
file packages/contracts/tests/project-layers.test.ts
file packages/contracts/tests/follow.test.ts
contains apps/desktop/src/renderer/features/project/lib/edits.ts "editMain"
```

### [ ] Fase 2: el compositor pinta capas, máscara y mezcla

**Objetivo.** El visor y el archivo enseñan las capas con los mismos píxeles.

**Cambios.** `packages/compositor/src/scene.ts` añade tras la principal, de abajo arriba, las capas
no ocultas con `at ≤ f < at + length`; el fotograma de un vídeo sale de `clip-time.ts` con
`d = f − at`. `shaders/` y `painter.ts` siguen el orden común, en RGB no lineal de 0 a 1:

- **Quitar un color.** `Y = 0,2126R + 0,7152G + 0,0722B`, `c = ((B − Y)/1,8556, (R − Y)/1,5748)`, y
  `k` lo mismo del color elegido. `d = |c − k|/|k|` y `alfa = clamp((d − I)/max(S, 0,001), 0, 1)`,
  con intensidad `I` y borde `S`. Para limpiar el borde, el canal que manda en el color elegido baja
  al mayor de los otros dos con peso `clamp(1 − (d − I − S)/0,5, 0, 1)`. Con `|k| < 0,05` no hace
  nada.
- **Recorte** en la imagen sin girar. Lo que queda no cambia de tamaño ni de sitio.
- **Máscara** centrada en la imagen sin recortar, en unidades de su lado corto `m`:
  `x = (u − ½)·w/m`, `y = (v − ½)·h/m`. Distancia `D`, positiva dentro, con tamaño `t`. Mitad:
  `(t − v)·h/m`. Banda: `(t/2 − |v − ½|)·h/m`. Círculo: `t/2 − √(x² + y²)`. Cuadro:
  `min(t·w/2m − |x|, t·h/2m − |y|)`. `alfa = clamp(½ + D/2e, 0, 1)`; `e` es la mitad del borde suave
  y nunca menos de medio píxel de salida. Invertir es `1 − alfa`.
- **Mezcla.** `αs = alfa × opacidad`, `Cb` lo ya pintado, `Cs` la capa:
  `co = αs(1 − αb)Cs + αs·αb·B(Cb, Cs) + (1 − αs)αb·Cb`. El lienzo es opaco: queda
  `(1 − αs)Cb + αs·B(Cb, Cs)`. `B` vale: Normal `Cs`; Multiplicar `Cb·Cs`; Trama `Cb + Cs − Cb·Cs`;
  Superponer `2·Cb·Cs` si `Cb ≤ ½` y si no `1 − 2(1 − Cb)(1 − Cs)`; Oscurecer el menor; Aclarar el
  mayor. Las tres primeras usan la mezcla fija de la GPU; las otras copian antes a una textura la
  parte del lienzo que tapan.
- Una imagen con transparencia se sube y se filtra premultiplicada, y se divide por su alfa antes de
  tocar el color: un borde suave no deja halo.

**No hacer.** Mover o girar la máscara aparte de la imagen. Repetir las fórmulas en TypeScript.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/scene-layers.test.ts` y la prueba de
píxeles del plan 18 con `fixtures/look.json`, a ±2/255. A media opacidad, en el orden de los modos:
0,25 sobre 0,8 da 0,525, 0,500, 0,825, 0,750, 0,525 y 0,800; 0,7 sobre 0,3 da 0,500, 0,255, 0,545,
0,360, 0,300 y 0,500. `#00B140` da alfa 0; `#73D496`, 0,52; blanco, `#808080` y piel `#E0AC69`, 1 y
sin cambiar. Círculo de 0,6 en 1920×1080: se ve a 323 píxeles del centro y no a 325.

```check
matches packages/compositor/src/shaders /overlay/
file packages/compositor/tests/scene-layers.test.ts
file packages/compositor/tests/fixtures/look.json
```

### [ ] Fase 3: pistas de encima en la línea de tiempo

**Objetivo.** Soltar, mover, recortar, ocultar y quitar capas, con deshacer y con teclado.

**Cambios.**

- `features/project/lib/layer-edits.ts`, puras. Imagen nueva: 5 s, `round(5 × fps)` (150 a 30 fps,
  120 a 23,976), al 30 % y centrada. Vídeo nuevo: lo que queda de montaje, con mínimo 5 s o su
  propio largo si es menor, al 60 %. Recortar deja un fotograma como mínimo; una imagen crece sin
  tope y un vídeo hasta su material; el borde se para en el vecino. Si al soltar no cabe, rige el
  punto 4 de la fase 1.
- «Poner encima» lleva el clip a una pista de encima, en el mismo fotograma y con sus opciones; con
  un solo clip se apaga y dice por qué. «Pasar a la pista principal» entra en el corte más cercano a
  su comienzo; una imagen entra quieta (`held`, `start` 0).
- `features/timeline/LayerLane.tsx`: pistas sobre la principal, la última arriba; 40 px si hay vídeo
  y 26 si no; nombre, icono, asas y un ojo que la oculta en el visor y en el archivo. Soltar por
  encima de la principal crea capa ahí; sobre una pista con sitio, entra en ella. Con la principal
  vacía, lo soltado va a la principal. Alt+↑ y Alt+↓ cambian de pista. S divide la capa elegida.
- `features/viewer/`: un clic elige lo visible más alto bajo el puntero, contando giro y recorte. El
  marco rodea lo visible. `editor.json` en los dos idiomas.

**No hacer.** Solapes en una pista ni huecos en la principal.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/layer-edits.test.ts` y
`pnpm dev`: soltar un logotipo en 0:03, un vídeo encima y otro en el mismo sitio (nace otra pista),
recortar el clip de debajo por la izquierda, ocultar, borrar el clip, deshacer todo y reabrir.

```check
file apps/desktop/src/renderer/features/timeline/LayerLane.tsx
tested apps/desktop/src/renderer/features/timeline/LayerLane.tsx
file apps/desktop/src/renderer/features/project/lib/layer-edits.ts
file apps/desktop/tests/unit-node/renderer/layer-edits.test.ts
contains packages/i18n/src/lang/es/editor.json "Poner encima"
```

### [ ] Fase 4: Recorte, Fondo, Máscara y Mezcla en el panel

**Objetivo.** Un clip, un vídeo encima y una imagen se ajustan con las mismas piezas.

**Cambios.**

- `features/panel/video/`: `CropPart.tsx`, `BackgroundPart.tsx`, `MaskPart.tsx` y, en Básico, el
  grupo Mezcla (Modo, Opacidad). Una imagen abre la pestaña «Imagen» con las mismas partes. En
  capas, Tamaño 2–200 % sustituye a Encaje y Escala.
- Proporción, centrada: con `q = (w/h)/r`, si `q > 1` cada lado pierde `50·(q − 1)/q` %; si no,
  arriba y abajo `50·(1 − q)` %. En 1920×1080: 1:1 quita 21,875 % por lado, 4:3 12,5 y 9:16 34,18.
  Con giro de 90 o 270° se usa `1/r`: la ficha dice lo que se ve. Cada lado se para en
  `min(90, 95 − opuesto)` %.
- ☐ Quitar un color: el color se elige, se escribe o se toma con la gota sobre el visor, que da la
  media de 25 píxeles de la imagen sin tocar. Si es gris: «Ese color no se puede separar. Elige uno
  más vivo».
- Tamaño, Borde suave e Invertir de la máscara aparecen al elegir una forma.
- La pestaña IA y la cuenta de lo usado (plan 5) y el rombo ◇ (plan 7) sirven también a las capas:
  lo conecta el último de los dos planes en integrarse.

**No hacer.** Enseñar «Quitar el fondo» ni «Estabilizar».

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/LayerParts.test.tsx` y
`pnpm dev`: recortar a 1:1 un clip girado 90°, quitar el verde de un vídeo real, máscara Círculo con
borde e invertida, Trama al 40 %, todo con teclado; restablecer cada grupo y deshacer.

```check
file apps/desktop/src/renderer/features/panel/video/CropPart.tsx
file apps/desktop/src/renderer/features/panel/video/BackgroundPart.tsx
file apps/desktop/src/renderer/features/panel/video/MaskPart.tsx
file apps/desktop/tests/unit-dom/renderer/LayerParts.test.tsx
contains packages/i18n/src/lang/es/editor.json "Quitar un color"
```

### [ ] Fase 5: varios vídeos a la vez

**Objetivo.** El visor no se ahoga con muchos vídeos y el archivo los lleva todos.

**Cambios.** `features/viewer/lib/live-videos.ts`, pura, decide qué se mueve en cada fotograma:
`MAX_LIVE_VIDEOS = 4`, la principal y los tres vídeos de encima más altos que no estén ocultos. Los
demás se quedan en el fotograma con el que entraron y el visor avisa «Se mueven 4 de 6 videos. En el
archivo van todos». En pausa, todos enseñan su fotograma exacto. Un segundo antes de entrar, un
vídeo espera parado en su primer fotograma: hasta 8 `<video>` vivos, y al salir se vacía `src`. En
`preload/compositor.ts`, un lector de ffmpeg por vídeo a la vista, abierto un segundo antes y
cerrado al salir; diez seguidos en una pista nunca tienen más de dos lectores. El 4 se confirma
midiendo: cuatro vídeos 1080p30 durante 10 s pintan al menos el 95 % de sus fotogramas en la RTX
3060 Ti; si no, baja a 3 y se anota aquí.

**No hacer.** Bajar calidad en el archivo ni guardar mezclas intermedias en disco.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/live-videos.test.ts` y
`pnpm dev`: seis vídeos a la vez, pausa en tres puntos y exportación; el archivo lleva los seis, y
el primer y último fotograma de cada uno son los del visor.

```check
file apps/desktop/src/renderer/features/viewer/lib/live-videos.ts
matches apps/desktop/src/renderer/features/viewer/lib /MAX_LIVE_VIDEOS/
file apps/desktop/tests/unit-node/renderer/live-videos.test.ts
```
