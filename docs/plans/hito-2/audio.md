# Sonido: volumen, música y voz

## Problema y alcance

El sonido sale solo de los medios de vídeo (`backend/src/pipeline/jobs/export.py:236-257`) y se pega
tramo a tramo, sin volumen ni segunda pista (`backend/src/pipeline/encode/cut.py:45-78`). No se
puede bajar una voz, poner música, grabar una explicación ni ver la onda.

Se gana: volumen, fundidos y nivel en cada clip; pistas de música y voz; la onda; y la misma mezcla
en el visor y en el archivo. Desde aquí suenan también los vídeos de encima. Fuera: cruzar el sonido
en un corte (`transiciones-y-animaciones.md`), las claves de volumen (`fotogramas-clave.md`), el
tono al acelerar (`velocidad.md`), y quitar ruido, mejorar la voz y separar la música, que son del
hito 3 y aquí no aparecen. Usa `follow`, de `capas.md`: ese plan se construye antes.

## Librerías antes que código

No entra ninguna: ffmpeg convierte y mide, Chromium toca y graba. Registro leído el 22 de diciembre
de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Onda | `wavesurfer.js` 8.1.5, BSD-3-Clause, 2026-12-21; `peaks.js` 4.0.0, LGPL-3.0, 2025-08-30 | Traen su reproductor y su pista; aquí son 100 números por segundo sobre la tira que ya hay. La segunda lleva más de un año sin publicar |
| Mezclar con tope | `DynamicsCompressorNode` de Chromium; `alimiter` de ffmpeg | Uno solo sirve al visor y el otro, al archivo |
| Igualar el volumen | `loudnorm` de ffmpeg | En una pasada cambia la dinámica. `ebur128` da la misma medida de 10 min, −22,4 LUFS, en 0,5 s contra 13,8, y la ganancia se aplica en la mezcla |
| Grabar | `MediaRecorder`; `audiobuffer-to-wav` 1.0.0, MIT, 2022-06-13 | Opus, sin control de la primera muestra; y cuatro años sin publicar para 44 bytes de cabecera |

## Fases

### [ ] Fase 1: el proyecto guarda sonido

**Objetivo.** Música, voz y volumen se guardan, se cortan y se deshacen como lo demás.

**Cambios.**

- `packages/contracts/src/project.ts`: `soundTrackSchema`, `{ kind: 'sound', muted, items }`,
  después de las capas. Cada sonido lleva `id`, `mediaId`, `at`, `Timed`, `Heard` y `follows`.
  `heardSchema`, en clips, vídeos de encima y sonidos: `volume` de −60 a 20 dB (0; −60 es silencio),
  `mutedAudio` (no; en un vídeo de encima, sí), `fadeIn` y `fadeOut` de 0 a 10 s (0), `level` (no) y
  `pitch` (no; lo cablea `velocidad.md`). Sube `schemaVersion`.
- `clockOf` cuenta un audio en sus muestras, así que `clip-time.ts` sirve igual: a 44,1 kHz en un
  montaje a 29,97, un fotograma son 1471,47 muestras y `start` no se redondea.
- Se rechaza: medio sin sonido, tramo fuera del medio y solape en una pista. Contiguos y huecos
  valen. Lo que pasa del final del montaje se conserva y no suena.
- `features/project/lib/sound-edits.ts` (nuevo, puro): `addSound`, `separateAudio`, mover, recortar
  y dividir. Lo que no cabe va a la primera pista con sitio o a una nueva. «Separar el audio del
  video» crea «Audio de noche.mp4» con el mismo sitio, tramo, volumen y fundidos, con `follows`, y
  silencia el clip; todo en un paso.
- La música importada no se mueve al reordenar; la voz grabada y el audio separado siguen a su clip
  con `follow`. Dividir un clip deja el mismo volumen a los dos lados.

**No hacer.** Usar la duración de la música como reloj del montaje.

**Cierre.** `pnpm exec vitest run project-sound sound-edits`: proyecto anterior, medio sin sonido,
tramo vacío, solape de un fotograma (no), dos contiguos, música más larga que el montaje, separar y
deshacer, borrar el clip de una voz, reabrir.

```check
contains packages/contracts/src/project.ts "soundTrackSchema"
file packages/contracts/tests/project-sound.test.ts
file apps/desktop/src/renderer/features/project/lib/sound-edits.ts
tested apps/desktop/src/renderer/features/project/lib/sound-edits.ts
```

### [ ] Fase 2: material de sonido y onda

**Objetivo.** Cada medio que suena tiene sus muestras listas y su onda, también uno de 2 h.

**Cambios.**

- `services/audio-material.ts`: la primera vez que un medio hace falta, ffmpeg escribe
  `<proyecto>/audio/<huella>.pcm`, 48 kHz, estéreo, 16 bits, en una pasada y desde la primera pista
  de sonido, como hoy (`backend/src/pipeline/system/probe.py:44-53`). La huella sale de la ruta, el
  tamaño y la fecha del original. La muestra 0 es el instante del fotograma 0: lo que empieza antes
  se recorta y lo que empieza después se rellena. Mono va igual a los dos canales con `pan`: la
  conversión de fábrica baja 3 dB. De ahí leen el visor y el archivo.
- `recipe: SoundRecipe = PLAIN_SOUND` dice qué tratamiento lleva: lo cablean `velocidad.md` (tono) y
  el hito 3 (limpieza).
- `services/waveform.ts`: 100 picos por segundo, un byte cada uno, en un hilo aparte. Avisa cada 250
  ms y la onda aparece de izquierda a derecha. Se guarda junto al material.
- Medido con un AAC de 10 min: 0,4 s, 115 MB y 0,3 s más de onda. Uno de 2 h pide 1,4 GB, 720 KB de
  onda y unos 8 s. Antes de empezar se exige ese sitio más 500 MB; si falta, el clip se edita sin
  sonido, dice cuánto falta y exportar avisa. Almacenamiento puede borrarlo: se rehace.

**No hacer.** Decodificar un archivo entero en memoria. Sacar sonido de una copia mejorada.

**Cierre.** `pnpm exec vitest run audio-material waveform`, con ffmpeg de verdad: WAV y MP3, 44,1
kHz, mono y 5.1, un vídeo cuyo sonido empieza 0,5 s tarde, uno sin sonido y uno cortado a la mitad.
Un pulso cae en su muestra exacta. Al cancelar, en 2 s no queda proceso ni archivo a medias.

```check
file apps/desktop/src/main/services/audio-material.ts
tested apps/desktop/src/main/services/audio-material.ts
file apps/desktop/src/main/services/waveform.ts
tested apps/desktop/src/main/services/waveform.ts
```

### [ ] Fase 3: una sola mezcla, y sale en el archivo

**Objetivo.** El archivo lleva todo lo que suena, a su volumen, sin saturar.

**Cambios.**

- `packages/compositor/src/gain.ts`: `10^(dB/20)`, y 0 si está silenciado o a −60. Aparición
  `sen(π/2·t/fadeIn)` y desaparición igual, al revés; si juntas pasan de la duración, se encogen en
  proporción. Se calcula cada 480 muestras y entre medias va en recta.
  `volumeAt: (frame: number) => number`, constante por defecto, es el sitio de `valueAt('volume')`:
  lo conecta, con su rombo, el último en integrarse entre este plan y `fotogramas-clave.md`.
- `packages/compositor/src/mixer.ts`: qué suena entre dos muestras del montaje, con las que da un
  lector. El fotograma `f` empieza en `round(f·48000·den/num)`: a 29,97, el 1 en la 1602, el 5 en la
  8008 y el 100 en la 160 160. La muestra `m` de un sonido es la
  `round(start/cadencia·48000 + (m − at·48000·den/num)·speed)` de su material. Así dividir no corre
  ninguna; sumando tramos ya redondeados se corre una en el 9 % de los cortes. Suma en coma
  flotante; los huecos son silencio.
- Tope de −1 dBFS (0,891), con anticipo de 240 muestras (5 ms) y vuelta en 100 ms, la misma ganancia
  para los dos canales. Ese dB es sitio para lo que añade el códec. Actúa donde suenan dos o más, o
  uno con ganancia de más de 0 dB: un sonido solo y sin tocar sale con las muestras que entraron.
- `services/loudness.ts`: «Igualar el volumen» suma `−16 − medido`, de −20 a 20 dB. Se mide el medio
  entero, no el clip: al dividir, las mitades suenan igual. −16 LUFS es el techo que recomienda la
  AES para escuchar en línea; −23, el de televisión, en un portátil queda bajo. Con menos de 0,4 s o
  silencio, 0 dB.
- `preload/compositor.ts` escribe esa mezcla por bloques de 1 s. Mandan los fotogramas del montaje,
  no la música. Si nada suena, el archivo sale sin pista de sonido y no es un fallo.

**No hacer.** Normalizar la mezcla sin que se pida. Acelerar el sonido porque el archivo lleve más
fotogramas.

**Cierre.** `pnpm exec vitest run gain mixer loudness` y exportar 100 cortes a 29,97, a esa cadencia
y al doble: cada pulso en su muestra antes de codificar y, en el archivo, a menos de 10 ms,
descontado el retardo que declara el códec. Dividir en 100 sitios da la mezcla de antes, muestra a
muestra. Dos sonidos a tope no pasan de 0,891. Clips sin sonido, solo música, y nada que suene.

```check
file packages/compositor/src/gain.ts
file packages/compositor/tests/gain.test.ts
file packages/compositor/src/mixer.ts
tested packages/compositor/src/mixer.ts
file apps/desktop/src/main/services/loudness.ts
file apps/desktop/tests/unit-node/services/loudness.test.ts
```

### [ ] Fase 4: el visor suena como el archivo

**Objetivo.** Se oye la mezcla de verdad, a tiempo con la imagen.

**Cambios.** Sea cual sea la ruta que eligió `pruebas-previas.md`, desde aquí los `<video>` van
mudos: no dan sus muestras exactas ni admiten el mismo tope.

- `features/viewer/lib/sound-clock.ts`: `AudioContext` a 48 kHz, y su tiempo menos `outputLatency`
  dice el fotograma. `mixer.ts` va 500 ms por delante, en bloques de 100 ms, y un `AudioWorklet` los
  toca. Un cambio de volumen rehace la cola desde 50 ms por delante: se oye antes de 100 ms.
- `audio:read`, en `packages/contracts/src/ipc.ts`, trae de main las muestras por tramos. Con
  `fetch` habría que abrir la CSP de `apps/desktop/src/renderer/index.html:7-10`.
- La imagen sigue al sonido. Hasta un fotograma o 40 ms, lo menor, no se toca; hasta 100 ms,
  `playbackRate` de 0,97 a 1,03; más, salta a su sitio. El sonido adelantado se nota desde 45 ms
  (UIT-R BT.1359-1).
- Al pausar, cerrar, borrar o perder el archivo, calla y libera. «Comparar» no cambia lo que se oye.
  Arrastrar el cabezal no suena.

**No hacer.** Contar el tiempo con temporizadores.

**Cierre.** `pnpm exec vitest run sound-clock` y `pnpm dev`: pulsos con destello durante 10 min a
29,97, a 40 ms o menos en el minuto 10; saltar atrás, «Comparar», quitar los auriculares, un vídeo
sin sonido, veinte sonidos a la vez. Repetirlo con `pnpm build` y
`pnpm --filter @enhancr/desktop start`.

```check
file apps/desktop/src/renderer/features/viewer/lib/sound-clock.ts
tested apps/desktop/src/renderer/features/viewer/lib/sound-clock.ts
contains packages/contracts/src/ipc.ts "audio:read"
```

### [ ] Fase 5: pistas de sonido y pestaña Audio

**Objetivo.** Poner música, verla y ajustarla, y cambiar el sonido de cualquier clip.

**Cambios.**

- `features/timeline/SoundLane.tsx`: pistas bajo la principal, con onda, nombre, asas y un altavoz
  que calla la pista; la principal lleva el suyo, y la onda bajo la tira. Mover, recortar, dividir,
  imán, Alt+↑ y Alt+↓ funcionan como en una capa; el borde se para en el vecino y lo dice.
- `features/library/AudioCards.tsx`, pestaña Audio del panel izquierdo: «Importar audio», con el
  filtro de audio del importador de `medios-y-lienzo.md`, y la lista con nombre y duración. Un clic
  pone el sonido en el cabezal, a −6 dB, hasta su final o el del montaje. No crea un clip ni cambia
  el lienzo. Sin clips, en gris con el motivo.
- `features/panel/audio/AudioPart.tsx`: Sonido (Volumen −60–20 dB, Aparición y Desaparición 0–10 s,
  Silenciar, Separar el audio del video) y ☐ Igualar el volumen, que enseña cuánto sube o baja:
  «+4,2 dB». Separar no sale en música ni voz, y se apaga con su motivo si el clip está silenciado.
  Un clip sin sonido enseña todo en gris: «Este video no tiene sonido».

**No hacer.** Enseñar opciones del hito 3. Ecualizador, efectos o medidor de nivel.

**Cierre.** `pnpm exec vitest run SoundLane AudioCards AudioPart` y `pnpm dev`: dos músicas
separadas, llevar una al fotograma 24, recortarla, acortar el vídeo, volumen a −60 y a 20, separar
el audio y mover el clip, deshacer todo y reabrir. Sin ratón.

```check
tested apps/desktop/src/renderer/features/timeline/SoundLane.tsx
tested apps/desktop/src/renderer/features/library/AudioCards.tsx
tested apps/desktop/src/renderer/features/panel/audio/AudioPart.tsx
contains packages/i18n/src/lang/es/editor.json "Separar el audio del video"
```

### [ ] Fase 6: grabar la voz

**Objetivo.** Hablar sobre el montaje y que quede en su sitio, aunque algo falle a mitad.

**Cambios.**

- `apps/desktop/src/main/window/permissions.ts`: hoy Electron concede cualquier permiso que pida la
  página. `setPermissionRequestHandler` y `setPermissionCheckHandler` niegan lo que no esté en una
  lista: entran `fullscreen`, lo único que la app usa hoy, y `media` si pide solo audio y lo pide la
  ventana del editor. `texto.md` suma las fuentes.
- `features/library/VoiceCard.tsx`: «Tu voz», «Grabar desde el cabezal». Con dos micrófonos o más,
  un selector. Cuenta 3, 2, 1 sobre el visor; Esc la cancela sin dejar nada. Mientras graba, el
  montaje se ve y no suena, para que no entre por el micrófono, y el editor solo atiende a «Parar» y
  Esc. Para sola al final del montaje; sin clips, en gris con el motivo.
- Un `AudioWorklet` saca la señal sin cancelación de eco, limpieza ni ganancia automática, y
  `services/voice.ts` la añade cada 100 ms a `<proyecto>/voice/<id>.part.wav`, 48 kHz, mono, 16
  bits, 5,8 MB por minuto. La cabecera se reescribe cada 5 s. Al parar pierde el `.part`, entra como
  «Voz 1», con `follows` y descontada la latencia de entrada, y queda elegida. Si al abrir hay un
  `.part.wav`, va a la lista de Audio: un cierre a la fuerza pierde 5 s como mucho. Es un original:
  limpiar el almacenamiento no la toca.

| Qué falla | Qué pasa |
| --------- | -------- |
| Windows no deja usar el micrófono | Lo dice, con un botón a esa página de Configuración |
| No hay micrófono, u otro programa lo tiene | Lo dice; no empieza |
| Se desconecta a mitad, o quedan menos de 200 MB | Para, guarda lo grabado y lo pone en la pista |
| 3 s por debajo de −50 dBFS | «No se oye nada. ¿Está encendido el micrófono?», y sigue |

**No hacer.** Pedir el micrófono antes de pulsar «Grabar», ni grabar en Opus.

**Cierre.** `pnpm exec vitest run voice permissions` y `pnpm dev` con el micrófono simulado de
Chromium (`--use-file-for-fake-audio-capture`) y uno de verdad: una palmada queda a 40 ms o menos de
su imagen; desenchufar a mitad, cerrar la app a la fuerza, Esc en la cuenta, borrar la voz y
deshacer.

```check
file apps/desktop/src/main/window/permissions.ts
tested apps/desktop/src/main/window/permissions.ts
file apps/desktop/src/main/services/voice.ts
tested apps/desktop/src/main/services/voice.ts
contains packages/i18n/src/lang/es/editor.json "Grabar desde el cabezal"
```
