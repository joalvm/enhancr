# Texto sobre el vídeo

## Problema y alcance

No se puede escribir sobre la imagen: el proyecto solo conoce vídeo
(`packages/contracts/src/project.ts:62-77`) y `backend/src/pipeline/jobs/compose.py:91-124` entrega
el fotograma tal cual.

Se gana: varios textos a la vez, cada uno una capa que se coloca, se recorta y sigue a su clip como
una imagen (`capas.md`); estilo; escribir sobre el visor; y la misma letra en el visor y en el
archivo. Fuera: entrada, salida y «Escribir» (`transiciones-y-animaciones.md`), claves
(`fotogramas-clave.md`), subtítulos (hito 3), plantillas y estilo por palabra.

## Librerías antes que código

Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Decisión y motivo |
| ----- | --------- | ----------------- |
| Inter, JetBrains Mono | `@fontsource-variable/inter` y `@fontsource-variable/jetbrains-mono` 5.3.0, OFL-1.1 | Entran en el compositor: la app ya las lleva, y con dos versiones habría dos letras |
| Letra con remates | `@fontsource-variable/gelasio` 5.3.1, OFL-1.1, 2026-12-06 | Entra: 205 KB, pesos 400 a 700, cursiva y las medidas de Georgia |
| Letra de titular | `@fontsource/anton` 5.3.1, OFL-1.1, 2026-12-06 | Entra: 130 KB, condensada, un solo peso |
| Georgia, Impact | — | No se pueden repartir. Salen en la lista si el equipo las tiene |
| Fuentes del equipo | `font-list` 2.1.0, MIT, 2026-05-21 | No: lanza PowerShell para lo que da `queryLocalFonts` de Chromium |
| Partir renglones y dibujar | `canvaskit-wasm` 0.42.0, BSD-3-Clause, 2026-08-18; `harfbuzzjs` 1.6.4, MIT, 2026-10-22; `drawtext` de ffmpeg | No: 26 MB y otro motor de letra; glifos sin renglones ni emojis; solo el archivo. Chromium ya parte y dibuja en las dos ventanas |

## Fases

### [ ] Fase 1: el proyecto guarda textos

**Objetivo.** Cada texto se reabre con su contenido, su estilo, su sitio y su intervalo.

**Cambios.**

- `packages/contracts/src/project.ts`: `textLayerSchema`, otra forma de capa: `type: 'text'`, `id`,
  `at`, `length`, `text`, `font`, `bold`, `italic`, `underline`, `align`, `color`, `outline`,
  `shadow`, `box` y `Look`, del que usa `zoom`, `x`, `y`, `rotation`, `opacity` y `blend`. `text` es
  texto plano en NFC, de 0 a 2000 unidades de `length`, con `\n` como único control. `font` es un
  nombre de familia de hasta 100 caracteres, nunca una ruta. `outline`: `null` o 0,01–0,4. `shadow`:
  `null` o 0,01–1. `box`: sí o no.
- «Tamaño» 2–200 % es el cuerpo de la letra en tanto por ciento del alto del lienzo, y se guarda en
  `zoom`: así las claves de tamaño del plan 7 valen sin caso aparte. El esquema admite desde 0,01.
- `features/project/lib/text-edits.ts` (nuevo): `addText`, `setText` y `rescaleTexts`. Al cambiar de
  formato, cada `zoom` y sus claves se multiplican por `(mín(W′, H′)/H′)/(mín(W, H)/H)`, en el mismo
  paso de deshacer: de 16:9 a 9:16, 0,5625, y al volver queda como estaba. La letra guarda su
  proporción con el lado corto.
- Pegar 3000 caracteres deja los 2000 primeros sin partir un grafema y avisa. Un texto vacío se
  guarda, no se pinta y en la tira dice «Texto vacío».
- Sube `schemaVersion`. En `option-copy.ts` se copia el estilo y no `text`. Mover conserva el id;
  duplicar da otro.

**No hacer.** HTML, imágenes ni archivos de fuente dentro del documento.

**Cierre.** `pnpm exec vitest run project-text text-edits`: acentos, «e» con tilde suelta, dos
renglones, símbolos, `👨‍👩‍👧` justo en el corte de 2000, texto de un fotograma, dos contiguos,
proyecto anterior, guardar y reabrir, 16:9 a 9:16 y vuelta.

```check
contains packages/contracts/src/project.ts "textLayerSchema"
file packages/contracts/tests/project-text.test.ts
file apps/desktop/src/renderer/features/project/lib/text-edits.ts
tested apps/desktop/src/renderer/features/project/lib/text-edits.ts
```

### [ ] Fase 2: cuatro fuentes propias y las del equipo

**Objetivo.** El visor y el archivo usan la misma fuente, y si falta se dice.

**Cambios.**

- `packages/compositor/src/fonts.ts` y `fonts.css`, que cargan la ventana del editor y la de
  exportar: Inter, JetBrains Mono, Gelasio y Anton. Anton no tiene negrita ni cursiva: sus botones
  se ven en gris con el motivo, y el dato se conserva por si se cambia de fuente. En las del equipo
  decide Chromium, igual en las dos ventanas.
- Antes de dibujar se espera `document.fonts.load(fuente, texto)`, con el propio texto: cada fuente
  viene partida por alfabetos.
- `features/panel/text/installed-fonts.ts`: `queryLocalFonts()` al abrir la lista, por familias y
  con búsqueda, tras las cuatro propias. Si falla, quedan esas y lo dice. El tipo se declara aquí:
  `lib.dom` no lo trae.
- El permiso `local-fonts` se concede solo a la ventana del editor, en
  `apps/desktop/src/main/window/permissions.ts`, el archivo de `audio.md`. Si aún no está, nace aquí
  con su regla: se niega lo que no esté en la lista. La ventana de exportar no puede leer la lista,
  pero dibuja con cualquier fuente instalada por su nombre.
- Fuente ausente: si `mmmmmmmmmmlli` mide lo mismo con `"X", monospace` que con `monospace`, y con
  `"X", serif` que con `serif`, X no está. `document.fonts.check` no sirve: da por buena una familia
  que no existe. Se dibuja con Inter, el nombre se conserva y el panel avisa: «Falta la fuente X. Se
  usa Inter». El modal de exportar lo repite. En un equipo que la tenga, vuelve sola.

**No hacer.** Copiar fuentes del equipo al proyecto ni descargarlas.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/fonts.test.ts`, con medidas simuladas:
fuente propia, instalada y ausente, y una instalada que se llama Inter (gana la propia). Con
`pnpm build` y `pnpm --filter @enhancr/desktop start`, que abre la app desde disco: la lista sale y
Georgia se dibuja.

```check
file packages/compositor/src/fonts.ts
file packages/compositor/tests/fonts.test.ts
contains packages/compositor/package.json "@fontsource/anton"
matches apps/desktop/src/main /local-fonts/
```

### [ ] Fase 3: un solo dibujo para el visor y el archivo

**Objetivo.** Mismos renglones, misma caja y mismos fotogramas en los dos sitios.

**Cambios.** `packages/compositor/src/text.ts`:

- **Renglones.** Los decide Chromium: un `<div>` fuera de la vista, con cuerpo de 100 px, ancho
  `90·(W/H)/zoom` px (el 90 % del lienzo), `white-space: pre-wrap`, `overflow-wrap: anywhere`,
  `dir="auto"` y `text-rendering: geometricPrecision`. Se leen con `Range.getClientRects()`. Al
  componer siempre a 100 px, el corte no depende de la resolución. Con claves de tamaño manda la
  mayor.
- **Dibujo** en Canvas 2D, a la escala de quien pinta: la pantalla o el archivo. Nunca se amplía el
  del visor. Interlineado de 1,15 cuerpos. De atrás adelante: fondo, sombra, contorno, letra y
  subrayado. Color de contraste: `#0A0B0D`, o `#FFFFFF` si la letra tiene luminancia
  `0,2126R + 0,7152G + 0,0722B` menor que 0,25.

| Parte | Medida, en cuerpos de letra |
| ----- | --------------------------- |
| Contorno | Trazo de contraste con el ancho elegido, detrás de la letra y con uniones redondas: asoma la mitad |
| Sombra | Negra con el alfa elegido, 0,04 hacia abajo y desenfoque de 0,14, en píxeles de salida porque `shadowBlur` no sigue la escala. Una sola, del contorno si lo hay |
| Fondo del texto | Contraste al 68 %, margen de 0,3 arriba y abajo y 0,6 a los lados, esquinas de 0,25 |
| Subrayado | 0,06 de grueso, a 0,12 bajo la línea base |

- **Textura** transparente y premultiplicada, con 0,5 cuerpos de margen. Se rehace si cambia el
  contenido, el estilo o la escala, no al mover, girar o reproducir; mientras el visor cambia de
  tamaño se estira el último dibujo y al parar se rehace. Sin giro ni claves, su esquina cae en un
  píxel entero. Tope por texto, 16 384 px de lado (o `MAX_TEXTURE_SIZE`, si es menor) y 33 554 432
  en total; si pasa, se dibuja a la escala que cabe y el panel lo avisa. Caché de 256 MB: sale la
  que lleva más sin usarse.
- `letters: number | null = null` dice cuántas letras se ven: lo cablea
  `transiciones-y-animaciones.md`.
- `scene.ts` da el texto en `[at, at + length)`. En un archivo al doble de fotogramas ocupa
  `[2·at, 2·(at + length))`. Si falta una fuente propia o no se crea la textura, exportar falla con
  el motivo antes de escribir.

**No hacer.** Dibujar en cada fotograma, dejar PNG en disco ni pasar texto a un filtro de ffmpeg.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/text-layout.test.ts`, con un medidor
simulado, y la prueba de píxeles del plan 18 con `fixtures/text.json`: 1920×1080 contra 960×540,
mismos renglones y caja a ±1 px. Exportar a 1080×1920 «¡Sí! 50% "ya"» con un segundo renglón y otro
texto pegado detrás: el primer y el último fotograma de cada uno y sus vecinos son los del visor. Un
emoji sale en color, con contorno y sin él.

```check
file packages/compositor/src/text.ts
file packages/compositor/tests/text-layout.test.ts
file packages/compositor/tests/fixtures/text.json
```

### [ ] Fase 4: añadir y dar estilo desde los paneles

**Objetivo.** Un clic pone un texto en el cabezal y el panel derecho lo cambia todo.

**Cambios.**

- `features/library/TextCards.tsx`, pestaña Texto del panel izquierdo. Título: 12 % del lado corto y
  negrita. Texto: 7 %. Rótulo: 6 %, con fondo e `y` 0,24. Duran 3 s desde el cabezal, en la primera
  pista de encima con sitio; lo que pase del final se conserva. Si ya hay un texto con ese centro,
  el nuevo baja 0,1. Sin clips, las tarjetas se ven en gris: «Pon primero un video o una imagen».
- `features/panel/text/TextPart.tsx`: Letra (Texto, Fuente, Estilo, Color), ☐ Contorno (Grosor 1–40
  %, 12 al marcar), ☐ Sombra (Intensidad 1–100 %, 50 al marcar), ☐ Fondo del texto, Tamaño y
  posición, y Mezcla. Colores a mano: `#FFFFFF`, `#0A0B0D`, `#F2C14E`, `#FF7A59`, `#3DD68C`,
  `#5AA9FF`; el resto, en el selector. El marco, las guías y las flechas del visor sirven como en un
  clip.
- Si la caja del texto, con su giro, sale del lienzo: «Una parte del texto queda fuera», con
  «Ajustar»: el mayor `zoom` cuya caja cabe en el 90 % del ancho y del alto, buscado por mitades
  hasta 0,001, y el centro se mueve lo justo. Si no cabe ni al 2 %, pide dividirlo en dos.

**No hacer.** Tarjetas de estilos, ni opciones en el panel izquierdo.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/TextPart.test.tsx` y
`pnpm dev`: tres textos a la vez, pasar de 16:9 a 9:16 y volver, 2000 caracteres al 12 % y
«Ajustar», recortar a un fotograma, deshacer todo y reabrir.

```check
file apps/desktop/src/renderer/features/panel/text/TextPart.tsx
tested apps/desktop/src/renderer/features/panel/text/TextPart.tsx
tested apps/desktop/src/renderer/features/library/TextCards.tsx
contains packages/i18n/src/lang/es/editor.json "Fondo del texto"
```

### [ ] Fase 5: escribir sobre el visor

**Objetivo.** Doble clic en un texto y se escribe ahí, con su fuente, su giro y su tamaño.

**Cambios.** `features/viewer/TextEditor.tsx`: un `<textarea>` transparente sobre el texto pintado,
con la misma composición a 100 px, llevado a su sitio con `transform`. El compositor pinta la letra;
el campo pone el cursor y la selección, y por eso coinciden. Se abre con doble clic, con Intro sobre
el texto elegido y al añadirlo, ya con todo seleccionado. Esc o un clic fuera terminan. Una sesión
es un paso de deshacer; dentro, Ctrl+Z deshace lo escrito. Mientras está abierto, S, Supr, Espacio y
las flechas son del campo, y la composición de acentos y otros alfabetos no se corta. Al abrirlo, la
reproducción se detiene. El área «Texto» del panel cambia a la vez.

**No hacer.** `contenteditable`, ni pedir mejoras de IA porque cambie un texto.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/TextEditor.test.tsx` y
`pnpm dev`: escribir «¡Sí! 50%» y otro renglón con el texto girado 20° y el visor al 50 %, pulsar S
y Supr sin perder el clip, vaciarlo, deshacer la sesión entera y reabrir.

```check
file apps/desktop/src/renderer/features/viewer/TextEditor.tsx
tested apps/desktop/src/renderer/features/viewer/TextEditor.tsx
```
