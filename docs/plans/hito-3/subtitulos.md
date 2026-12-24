# Subtítulos

## Problema y alcance

El editor pone textos a mano (`../hito-2/texto.md`). Subtitular diez minutos así son unas doscientas
frases, cada una con su tiempo. En otros editores es una función de pago o pide subir el audio.

Se gana crearlos desde el sonido del montaje, sin conexión, corregirlos en una lista, importarlos y
exportarlos aparte o dentro del vídeo. Fuera: traducir, distinguir quién habla y resaltar palabra por
palabra.

## Librerías antes que código

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Reconocer | `whisper.cpp`, compilación b5907 para Windows (MIT, 2026-11-20). Con procesador, 8 MB; con CUDA 12.4, 701 MB | **Entra** como programa aparte, igual que ffmpeg: se lanza, se lee y se termina por su pid. La de procesador; la de CUDA, solo si la fase 1 la justifica |
| Modelo | `ggml-large-v3-turbo-q5_0` (547 MiB) o `ggml-small` (466 MiB), pesos MIT | Lo elige la fase 1 |
| Saltar silencios | `ggml-silero-v6.2.0` (MIT, menos de 1 MB), incluido en `whisper.cpp` | **Entra**: sin él, inventa frases donde nadie habla |
| Lo mismo en Python | `faster-whisper` 1.2.1 (MIT, 2025-10-31) sobre `ctranslate2` 4.9.4 | No. Más de doce meses sin publicar, y ata la función al motor de IA |
| Leer y escribir `.srt` | A mano | Son bloques de número, tiempos y texto |

## Fases

### [ ] Fase 1: medir y elegir

**Objetivo.** Se sabe con qué modelo, a qué velocidad y con cuántos errores.

**Cambios.** `tools/bench/subtitles.mjs` y `docs/decisions/subtitulos.md` (nuevos). Diez minutos de
español de verdad en cuatro trozos: voz limpia, calle con viento, dos personas y música debajo. Los dos
modelos, con procesador y con CUDA. Se anota: palabras mal, segundos por minuto de audio, memoria y
desvío de los tiempos contra marcas puestas a mano.

Pasa el que tenga hasta un 10 % de palabras mal con voz limpia, 25 % en la calle, desvío mediano de
hasta 150 ms y más rápido que el tiempo real con procesador. CUDA entra si la espera baja a la tercera
parte. Si ninguno pasa, el plan para aquí y se dice.

**No hacer.** Medir con voz sintética. Subir audio a ningún sitio.

**Cierre.** `node tools/bench/subtitles.mjs` repite la tabla. La decisión queda escrita.

```check
file tools/bench/subtitles.mjs
file docs/decisions/subtitulos.md
contains docs/decisions/subtitulos.md "Palabras mal"
```

### [ ] Fase 2: los subtítulos son parte del proyecto

**Objetivo.** Se guardan, siguen a los clips y se pintan igual en el visor y en el archivo.

**Cambios.** `packages/contracts/src/captions.ts` (nuevo, puro) y `captions` en el proyecto: un estilo y
una lista de frases `{ id, at, length, text }` en fotogramas del montaje. Sube `schemaVersion`.

- Siguen al clip sobre el que empiezan, con `follow` de `capas.md`. A diferencia de una capa, si el trozo
  donde empieza la frase ya no está en el montaje, la frase se quita: nadie la dice. Nunca hay dos a la
  vez.
- Una frase: hasta dos líneas de 42 letras, de 1 a 7 s y 2 fotogramas de aire con la siguiente. Se parte
  en la puntuación; si no hay, entre palabras.
- El estilo es el de `texto.md`, uno para todas: fuente, tamaño, color, borde, fondo y alto en el
  lienzo. Se pintan con `packages/compositor/src/text.ts`, por encima de todo lo demás.

**No hacer.** Un estilo por frase. Guardar los tiempos de cada palabra en el proyecto.

**Cierre.** `pnpm exec vitest run captions`: frase de un fotograma, 23,976, borrar el clip de en medio,
una palabra de 60 letras, emoji, texto de derecha a izquierda. La prueba de píxeles suma
`captions.json`.

```check
file packages/contracts/src/captions.ts
file packages/contracts/tests/captions.test.ts
file packages/compositor/tests/fixtures/captions.json
```

### [ ] Fase 3: crearlos desde el sonido

**Objetivo.** «Crear subtítulos» los deja puestos en su sitio, con su avance y su «Detener».

**Cambios.** `apps/desktop/src/main/services/transcribe.ts` (nuevo).

- Escucha el montaje ya armado: el sonido de los clips y la voz grabada, sin la música. A 16 kHz, un
  canal. Así los cortes y la velocidad ya están contados.
- Pregunta solo el idioma, con «Detectar» marcado. Dice antes el tiempo y, la primera vez, los MB del
  modelo.
- Las frases van apareciendo en la lista. Detener deja las que ya salieron. Terminar es un paso de
  deshacer.
- Si ya hay subtítulos: «Reemplazar los 84 que hay» o «Solo donde faltan».
- Sin voz: «No se oyó a nadie hablar». Una frase que se repite tres veces seguidas se descarta: es un
  error conocido de estos modelos.
- Lo oído se guarda por la huella del sonido: si no cambió, volver a crear no espera.

**No hacer.** Crear solos al importar. Corregir el texto por cuenta propia.

**Cierre.** `pnpm exec vitest run transcribe`: montaje sin sonido, silencio de 10 min, detener, programa
que se cae, disco lleno. Con `pnpm dev`, sin conexión: una entrevista de 5 min.

```check
file apps/desktop/src/main/services/transcribe.ts
tested apps/desktop/src/main/services/transcribe.ts
contains packages/i18n/src/lang/es/editor.json "Crear subtítulos"
```

### [ ] Fase 4: corregirlos en una lista

**Objetivo.** Leer, corregir y ajustar sin soltar el teclado.

**Cambios.** `features/panel/captions/` (nueva): `CaptionList.tsx`, `CaptionRow.tsx` y
`CaptionStyle.tsx`. Con un subtítulo elegido, el panel enseña Subtítulos, Estilo y Animación. En la línea
de tiempo, una fila propia: `features/timeline/CaptionLane.tsx`.

- Cada fila: tiempo y frase. Pulsarla lleva el cabezal; la que suena queda marcada y a la vista.
- Enter parte la frase en el cursor y reparte el tiempo por letras. Retroceso al principio la une con la
  anterior. Supr, vacía, la quita. Todo se deshace.
- Los bordes se arrastran con el mismo imán y no pasan sobre la vecina.
- «Buscar y reemplazar» sobre todas, en un paso.
- 5000 frases sin que la lista se trabe: solo se pinta lo que se ve.

**No hacer.** Una ventana aparte. Una segunda forma de escribir estilo.

**Cierre.** `pnpm exec vitest run CaptionList CaptionLane`. Con `pnpm dev`: corregir 20 frases solo con el
teclado.

```check
file apps/desktop/src/renderer/features/panel/captions/CaptionList.tsx
tested apps/desktop/src/renderer/features/panel/captions/CaptionList.tsx
file apps/desktop/src/renderer/features/timeline/CaptionLane.tsx
```

### [ ] Fase 5: importar y exportar

**Objetivo.** Entran y salen como `.srt` y `.vtt`, y se elige si van dentro del vídeo.

**Cambios.** `packages/contracts/src/subtitle-file.ts` (nuevo, puro).

- Lee UTF-8, con o sin marca, y Windows-1252; coma o punto en los milisegundos; números que faltan o se
  repiten; `<i>` y `<b>`, que se quitan. Una frase rota se salta y se dice cuántas fueron.
- Lo que cae después del final del montaje no entra y se avisa.
- Al exportar: «Subtítulos en la imagen», encendido, y «Subtítulos aparte», que escribe
  `<nombre>.srt` junto al vídeo. Sin subtítulos: «No hay subtítulos», apagado.
- Ida y vuelta por `.srt` no cambia ni una letra, y los tiempos, menos de un fotograma.

**No hacer.** `.ass`. Meter la pista dentro del contenedor.

**Cierre.** `pnpm exec vitest run subtitle-file`: archivo vacío, de 5000 frases, con finales de línea de
Windows, tiempos que se pisan. Abrir el `.srt` en VLC.

```check
file packages/contracts/src/subtitle-file.ts
file packages/contracts/tests/subtitle-file.test.ts
contains packages/i18n/src/lang/es/editor.json "Subtítulos aparte"
```
