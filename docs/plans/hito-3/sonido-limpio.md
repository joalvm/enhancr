# Sonido limpio

## Problema y alcance

Una entrevista grabada con el móvil trae viento, calle y una voz que sube y baja. Hoy el editor solo
cambia el volumen (`../hito-2/audio.md`).

Se gana quitar ruido, dejar la voz clara y pareja, y separar la voz de la música, cada uno con una
casilla en Audio. El original no se toca. Fuera: quitar eco, clonar o cambiar voces, y separar
instrumentos.

`audio-material.ts` ya deja el sitio: `SoundRecipe` dice qué tratamiento lleva cada sonido.

## Librerías antes que código

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Ruido | `afftdn`, en el ffmpeg incluido | Punto de partida. Quita soplido constante, no viento ni voces de fondo |
| Ruido | DeepFilterNet3, programa `deep-filter` 0.5.6 para Windows (MIT o Apache-2.0, a elegir, código y pesos; 25 MB; 2023-08-31) | **Candidata**, a 48 kHz y con procesador. Tiene tres años: se admite porque es un programa cerrado, sin red, que recibe un WAV y da otro. La fase 1 decide si gana a `afftdn` por lo bastante |
| Ruido | GTCRN (MIT, 2026-08-03) | No: trabaja a 16 kHz y apaga los agudos |
| Ruido | `clearvoice` 0.1.2 (Apache-2.0, 2025-07-11) | No: arrastra PyTorch, más de 2 GB |
| Voz pareja | `speechnorm`, `acompressor`, `equalizer` y `deesser`, en el ffmpeg incluido | **Entran** |
| Separar | Demucs 4.1.0 (código MIT) | **No**: su autor dice que la licencia de los pesos no está clara |
| Separar | Mel-Band RoFormer de voz (ficha MIT, 870 MB, 2026-04-22) | **Candidata**, si la fase 1 confirma licencia, calidad y memoria |

## Fases

### [ ] Fase 1: medir y elegir

**Objetivo.** Se sabe qué se entrega y con qué, oído y medido.

**Cambios.** `tools/bench/sound.mjs` y `docs/decisions/sonido-limpio.md` (nuevos). Seis grabaciones
reales de un minuto: calle, viento, ventilador, restaurante, voz lejana y voz con música.

| Qué | Pasa si |
| --- | ------- |
| Quitar ruido | El fondo baja 15 dB o más en las pausas; la voz, menos de 1 dB; y una prueba a ciegas lo prefiere en cinco de seis. Con procesador, a más de cinco veces el tiempo real |
| Separar | La música baja 20 dB bajo la voz, cabe en 8 GB de memoria de vídeo, y su ficha permite uso y reparto |

Se mide también cuántas muestras corre cada uno el sonido: se compensan. Lo que no pasa no se entrega, y
su fila no aparece.

**No hacer.** Aceptar una licencia por la etiqueta sin leer la ficha.

**Cierre.** `node tools/bench/sound.mjs` repite la tabla. La decisión queda escrita.

```check
file tools/bench/sound.mjs
file docs/decisions/sonido-limpio.md
contains docs/decisions/sonido-limpio.md "Licencia"
```

### [ ] Fase 2: quitar el ruido de fondo

**Objetivo.** Una casilla limpia el sonido de un clip o de un audio, y su intensidad cambia al instante.

**Cambios.** `apps/desktop/src/main/services/sound-cleaning.ts` y
`features/panel/audio/NoisePart.tsx` (nuevos). «Quitar ruido de fondo (IA)»: «Viento, calle,
ventilador», Intensidad de 1 a 100 %.

- Limpia el medio entero una vez y lo guarda en `audio/` del proyecto por su receta. Cortar, mover o
  acelerar no lo repite.
- La intensidad mezcla: `original·(1 − k) + limpio·k`, alineados a la muestra. Moverla no espera.
- Empieza al marcar la casilla: un minuto tarda segundos. Mientras tanto se oye el original, y la fila
  dice cuánto falta, con «Detener».
- Estéreo: cada canal con su limpieza y la misma ganancia, para que la voz no se corra de lado.
- «Igualar el volumen» mide después de limpiar.

**No hacer.** Limpiar al importar. Volver a pasar por MP3 o AAC.

**Cierre.** `pnpm exec vitest run sound-cleaning`: silencio digital sin inventar ruido, un tono puro,
audio de 0,1 s, 2 h, detener, y un pulso que sigue en su muestra. Con `pnpm dev`: 0, 50 y 100 % en marcha.

```check
file apps/desktop/src/main/services/sound-cleaning.ts
tested apps/desktop/src/main/services/sound-cleaning.ts
file apps/desktop/src/renderer/features/panel/audio/NoisePart.tsx
contains packages/i18n/src/lang/es/editor.json "Quitar ruido de fondo"
```

### [ ] Fase 3: mejorar la voz

**Objetivo.** Una voz lejana o irregular se entiende sin tocar el volumen a mano.

**Cambios.** `services/voice-clarity.ts` (nuevo): quita lo de debajo de 80 Hz, realza de 2 a 5 kHz, frena
las eses y empareja. Va después del ruido. «Mejorar la voz»: «Más clara y pareja», Intensidad.

- La intensidad escala los ajustes, de nada a 6 dB de realce y 3:1 de compresión. Se rehace al soltar.
- Techo de −1 dBTP: nunca recorta.
- Sin la marca «IA»: aquí no hay un modelo. La etiqueta sale solo donde sí lo hay.

**No hacer.** Ecualizador a la vista. Tocar el tono.

**Cierre.** `pnpm exec vitest run voice-clarity`: voz que varía 12 dB queda en 4 o menos, silencio sin
subir el soplido, y un sonido ya al máximo sin recortes.

```check
file apps/desktop/src/main/services/voice-clarity.ts
tested apps/desktop/src/main/services/voice-clarity.ts
contains packages/i18n/src/lang/es/editor.json "Mejorar la voz"
```

### [ ] Fase 4: separar la voz de la música

**Objetivo.** Quedarse con la voz o con la música de una grabación. Solo si la fase 1 lo aprobó.

**Cambios.** `backend/src/pipeline/jobs/separate.py` y `services/voice-split.ts` (nuevos). «Separar voz y
música (IA)», con «Dejar: La voz» o «La música».

- Trabaja en trozos de 8 s con 1 s de solape y fundido, por la misma línea de espera que las mejoras.
- Guarda la voz; la música es el original menos la voz. Así las dos suman el original y cambiar de una a
  otra no espera.
- Si la tarjeta no tiene memoria, lo dice y no se pone. Sin NVIDIA, la fila se bloquea con su motivo.
- El modelo se prepara desde Ajustes › Modelos, y antes de bajarlo dice cuánto pesa.

**No hacer.** Dos pistas nuevas en la línea de tiempo: quien quiera las dos, duplica el audio.

**Cierre.** `pnpm py:test` y `pnpm exec vitest run voice-split`: las dos suman el original a menos de
−60 dB, sin saltos en los solapes, mono, 0,5 s y detener.

```check
file backend/src/pipeline/jobs/separate.py
tested backend/src/pipeline/jobs/separate.py
file apps/desktop/src/main/services/voice-split.ts
tested apps/desktop/src/main/services/voice-split.ts
```
