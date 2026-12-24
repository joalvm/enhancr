# Velocidad

## Problema y alcance

Un clip son dos fotogramas de la fuente (`packages/contracts/src/project.ts:45-60`): no cabe otra
velocidad. El sonido se corta sin cambiar de ritmo (`backend/src/pipeline/encode/cut.py:66-78`) y la
interpolación solo sirve para subir los fps del archivo
(`backend/src/pipeline/render/steps.py:125-141`). El plan 17 entrega el tiempo (`clip-time.ts`, con
`speed`, `reversed` y `held`); falta quien lo cambie, lo reproduzca, lo haga sonar y le ponga los
fotogramas que faltan.

Se gana la pestaña Velocidad: de 0,1 a 10×, por velocidad o por duración, marcha atrás, congelar un
fotograma y cámara lenta fluida. Un vídeo encima no tiene marcha atrás ni congelar; una música o una
voz, solo Velocidad, Duración y tono.

Fuera: curvas de velocidad. La fase 4 necesita `audio.md` integrado: de ahí salen el material de
audio y su caché.

## Librerías antes que código

No entra ninguna. Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Ritmo sin cambiar el tono | `soundtouchjs` 0.3.0, LGPL-2.1, 2026-02-04 | El ffmpeg incluido trae `rubberband`: 120 s a 0,5× en 2,0 s |
| Lo mismo | `rubberband-wasm` 3.3.0, GPL-2.0, 2024-12-23; `signalsmith-stretch` 1.3.2, MIT, 2025-06-27 | Más de doce meses sin publicar |
| Vídeo hacia atrás | `mediabunny` 1.66.8, MPL-2.0, 2026-12-15 | Descodifica en la ventana, pero ir de clave en clave hacia atrás repetiría el trabajo en cada pasada |

## Fases

### [ ] Fase 1: acelerar y frenar el mismo tramo

**Objetivo.** La velocidad o la duración cambian cuánto dura el clip, nunca qué parte se ve.

**Cambios.**
- `features/project/lib/speed-edits.ts` (nuevo, puro). `T = length × speed` es lo que dura el tramo
  a 1× y no cambia. `length′ = max(1, ⌈T/10⌉, min(round(T/v), ⌊10·T⌋))` y `speed′ = T/length′`, sin
  redondear y nunca menor que 0,1. Si el clip pasaba del final del medio, `T` baja antes a
  `(N − start)/r`, con `r` los fps del medio entre los del montaje: si no, sale más largo que
  `longest` y el contrato lo rechaza. Redondear solo el largo y dejar la velocidad exacta enseñaría,
  hacia atrás, fotogramas de la toma vecina.
- La cifra enseña el número más corto, hasta dos decimales, que da ese largo: 100 fotogramas a 3×
  quedan en 33, son 3,0303× y se lee «3».
- Duración en segundos: la misma regla con `length′ = round(segundos × fps)`. En un clip quieto
  escribe `length` directo, de un fotograma a 10 minutos, y Velocidad se apaga.
- Lo que sigue se recoloca solo; lo de encima, por la regla de `capas.md`. Un vídeo encima o un
  sonido conserva `at` y cambia su final. El cabezal se queda sobre el mismo fotograma de la fuente
  (`clipFrameOf`). Un arrastre calcula siempre desde el clip de antes del gesto.
- `features/panel/speed/SpeedPart.tsx`: Velocidad 0,1–10× (`log`, centésimas, pega en 1) y Duración.
  ↺ vuelve a 1×. `features/timeline/SpeedBadge.tsx`: «0,5×» en el clip si no va a 1×. En el visor,
  `playbackRate` del `<video>`.

**No hacer.** Tocar `clip-time.ts`, los fundidos ni las claves: siguen en su sitio.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/speed-edits.test.ts`. 100 a
7×, 14; 101 a 2×, 51; 104 a 10×, 11 y se lee «9,5»; 5 a 10×, 1 y se lee «5»; uno solo no acelera y a
0,1× dura 10; 300 a 0,33×, 909. 40 000 idas y vueltas al azar, con 23,976 en 30: mismo largo y
ningún fotograma fuera del tramo; el que pasaba del final puede perder uno.

```check
file apps/desktop/src/renderer/features/project/lib/speed-edits.ts
tested apps/desktop/src/renderer/features/project/lib/speed-edits.ts
file apps/desktop/src/renderer/features/panel/speed/SpeedPart.tsx
tested apps/desktop/src/renderer/features/panel/speed/SpeedPart.tsx
tested apps/desktop/src/renderer/features/timeline/SpeedBadge.tsx
```

### [ ] Fase 2: marcha atrás y velocidades altas

**Objetivo.** Un clip hacia atrás o a 10× se reproduce seguido en el visor y sale igual en el
archivo.

**Cambios.**
- «Marcha atrás» en `SpeedPart.tsx`: cambia `reversed` y nada más.
- `apps/desktop/src/preload/frame-reading.ts` (nuevo, puro): lo que `frame-reader.ts`, de
  `compositor.md`, pide a ffmpeg cuando la velocidad no es 1×.
  Con `s ≥ 1`, `select` deja pasar solo los fotogramas que se ven: los `n` del tramo que cumplen
  `sourceFrameAt(clipFrameOf(n)) = n`, escrito como expresión en los dos sentidos. Hacia atrás,
  `reverse` guarda todo en memoria: se lee en trozos de `⌊1 GB / bytes por fotograma⌋`, entre 1 y
  300 (40 a 4K de 10 bits), del último al primero.
- `services/retimed-copy.ts` (nuevo, main), para el visor. Un `<video>` no va hacia atrás, y hacia
  delante no da abasto a partir de unos 500 millones de píxeles por segundo: 1080p30 a más de 8×,
  4K30 a más de 2×. En esos casos ffmpeg prepara una copia: H.264 de 8 bits, lado corto de 1080 como
  mucho, una clave cada 15, sin sonido, y cada fotograma una vez en el orden en que se ve. Hacia
  atrás, en trozos de `⌊256 MB / (ancho × alto × 1,5)⌋`: 82 a 1080p.
- La copia sale de lo que se ve, el original o lo mejorado con IA, con 2 s de montaje de margen por
  lado para estirar el clip y para las transiciones. Sirve a todo clip que caiga en su misma
  rejilla: dividir o recortar no la rehace. Vive en `retimed/` del proyecto, y al cerrarlo se borran
  las que ningún clip usa.
- Mientras se prepara: en pausa, el fotograma exacto; al reproducir, los que lleguen y «Preparando
  la vista». Sin disco, lo mismo sin copia: editar y exportar siguen.

**No hacer.** Usar la copia en el archivo ni bloquear la edición mientras se hace.

**Cierre.** `pnpm exec vitest run frame-reading retimed-copy`. Con un vídeo que lleva su número
pintado, a 0,1, 0,33, 2, 7,3 y 10×, hacia delante y hacia atrás, los números del archivo son los de
`sourceFrameAt`, uno a uno; también a 23,976 fps, con un solo fotograma y con el disco lleno. En
`pnpm dev`, un 4K hacia atrás y a 10×; dividirlo no vuelve a preparar nada. Medir ahí los 500
millones en la RTX 3060 Ti y anotar aquí el valor.

```check
file apps/desktop/src/main/services/retimed-copy.ts
tested apps/desktop/src/main/services/retimed-copy.ts
file apps/desktop/src/preload/frame-reading.ts
tested apps/desktop/src/preload/frame-reading.ts
contains packages/i18n/src/lang/es/editor.json "Marcha atrás"
```

### [ ] Fase 3: congelar un fotograma

**Objetivo.** El fotograma del cabezal se queda quieto 2 segundos, o los que se quiera.

**Cambios.**
- `freezeAt(project, id, d)` en `speed-edits.ts`: divide en `d` y mete un clip quieto de
  `round(2 × fps)` fotogramas (60 a 30 fps, 48 a 23,976). Su `start` es la posición del fotograma
  que se ve. En el primero del clip entra delante, sin dividir; en el último, detrás.
- El clip nuevo copia apariencia y mejoras con los valores que tenían en ese fotograma, sin claves,
  sin sonido y sin transición. Queda elegido. Es un paso de historial. Su largo se cambia en
  Duración o arrastrando su borde.
- Lo de encima se recoloca después de partir (`capas.md`).
- `features/panel/speed/FreezeButton.tsx`: «Congelar este fotograma». Se apaga con el cabezal fuera
  del clip y en uno ya quieto.

**No hacer.** Guardar una foto en disco: el clip quieto lee el mismo medio.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/FreezeButton.test.tsx` y
`speed-edits.test.ts`: en el primero, en medio, en el último, en un clip de uno, hacia atrás y a
10×. El montaje crece justo 60 fotogramas, las dos mitades enseñan lo de antes y un Ctrl Z lo
deshace. En `pnpm dev`, congelar sobre un movimiento con claves: no hay salto al entrar ni al salir.

```check
contains apps/desktop/src/renderer/features/project/lib/speed-edits.ts "freezeAt"
tested apps/desktop/src/renderer/features/panel/speed/FreezeButton.tsx
contains packages/i18n/src/lang/es/editor.json "Congelar este fotograma"
```

### [ ] Fase 4: el sonido sigue a la imagen

**Objetivo.** A otra velocidad, cada sonido cae con su imagen, con el tono de siempre o cambiado.

**Cambios.**
- `services/tempo-audio.ts` (nuevo, main) da a `audio-material.ts` la receta que dejó abierta
  (`SoundRecipe`): toma del material del medio el tramo del clip, con el mismo margen de 2 s, y
  guarda el resultado al lado. La clave: medio, tramo, velocidad, sentido y tono. `mixer.ts` lo lee
  a su paso; volumen y fundidos van después.
- Con el tono de siempre, `rubberband=tempo=v`. Corre el sonido una cantidad fija por velocidad, de
  −43 ms a 0,25× a +21 ms a 4×, que no sigue una fórmula: se le antepone 1 s de silencio con un clic
  en 0,5 s, se busca el clic a la salida y se corta `0,5/v` después. `atempo` no sirve: a 0,5×
  oscila de −37 a −5 ms y a 0,25× pierde 160.
- «Cambiar el tono del audio» encendido (`pitch`): `asetrate` y `aresample`, con 0,7 ms de error.
- Hacia atrás se leen las muestras del final al principio, de 1 MB en 1 MB: `areverse` guarda el
  tramo entero en memoria.
- Fuera de 0,25–4× el clip calla y el panel lo dice: «Sin sonido por debajo de 0,25× y por encima de
  4×». A 4×, una voz de 5 sílabas por segundo va a 20 y no se entiende; por debajo de 0,25× se oye
  como eco.
- Mientras se prepara, el clip calla en el visor y el panel dice «Preparando el sonido». Exportar lo
  espera.

**No hacer.** Un segundo camino de sonido: el visor y el archivo usan el mismo material.

**Cierre.** `pnpm exec vitest run tempo-audio`. Un clic por segundo a 0,25, 0,5, 1,5, 2 y 4×, hacia
delante y hacia atrás: cada uno a ±5 ms de su sitio y el largo exacto en muestras. Medio sin sonido,
sonido más corto que la imagen, 44,1 kHz mono y detener a mitad.

```check
file apps/desktop/src/main/services/tempo-audio.ts
tested apps/desktop/src/main/services/tempo-audio.ts
contains packages/i18n/src/lang/es/editor.json "Cambiar el tono del audio"
```

### [ ] Fase 5: cámara lenta fluida

**Objetivo.** Un clip frenado se mueve en cada fotograma en vez de repetir.

**Cambios.**
- `features/panel/speed/lib/slow-motion.ts` (nuevo, puro), con `s` de `stepOf`:

| Caso | Qué dice el grupo |
| ---- | ----------------- |
| Velocidad de 1× o más | Apagado: «Baja la velocidad para usarla». Si estaba encendida, vuelve al frenar |
| Velocidad menor y `s ≥ 1`: 60 fps a 0,5× en un montaje de 30 | Apagado: «Este video ya tiene los fotogramas que hacen falta» |
| `s < 1` | «Crea los fotogramas que faltan». Propone `⌈1/s − 0,1⌉`, entre 2 y 4: ×2 a 0,5×, ×3 a 0,33×, ×4 a 0,25× |
| `fpsMedio × velocidad × m` pasa de 60 | Ese multiplicador se apaga, con su motivo |

- Es el mismo paso `interpolate` de «Suavizar movimiento» (`packages/contracts/src/job.ts:64-75`):
  encenderlo aquí lo enciende en la pestaña IA. El tope de hoy cuenta sin la velocidad
  (`features/workspace/lib/frame-rate.ts:16-18`) y pasa a contarla: 30 fps a 0,25× admite ×4.
- `features/panel/speed/SmoothSlow.tsx`: Cuánto ×2 / ×3 / ×4 y Resultado `30 → 60 fps`; el pie, con
  el tiempo y «Mejorar», es el de `procesado-visible.md`.
- El compositor pinta el fotograma de `masterFrameAt`, sin mezclar. Por debajo de 0,25× cada uno se
  repite. En un cambio de toma el intermedio repite el anterior (`render/steps.py:182-189`). Cambiar
  la velocidad no obliga a mejorar otra vez: el material es del medio, no del clip.

**No hacer.** Un modelo nuevo, ni mezclar dos fotogramas cuando la IA está apagada: se repiten.

**Cierre.** `pnpm exec vitest run slow-motion SmoothSlow`: cada fila de la tabla y 23,976 en 30. En
`pnpm dev`, un 30 fps a 0,5× con ×2: ningún fotograma repetido salvo el último, con un corte de toma
en medio y hacia atrás; pasar a 0,25× no vuelve a pedir IA.

```check
file apps/desktop/src/renderer/features/panel/speed/SmoothSlow.tsx
tested apps/desktop/src/renderer/features/panel/speed/SmoothSlow.tsx
tested apps/desktop/src/renderer/features/panel/speed/lib/slow-motion.ts
contains packages/i18n/src/lang/es/editor.json "Cámara lenta fluida"
```
