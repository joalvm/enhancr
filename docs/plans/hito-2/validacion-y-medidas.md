# Montaje real, límites y medidas

## Problema y alcance

Cada plan prueba su pieza. Falta probar que juntas dan el archivo que se vio, y saber cuánto aguanta
el editor:

- Ninguna prueba abre la app: los seis proyectos de `vitest.config.ts:11-82` se quedan en funciones
  y componentes.
- `HANDLE_FRAMES = 2` y los tamaños de bloque (`packages/contracts/src/blocks.ts:1-10`) son una
  suposición: nadie midió si el borde de un bloque se aparta de una pasada continua.
- No hay cifras de fluidez, memoria, disco ni velocidad con el editor completo.

Se gana una prueba que monta, guarda, reabre y exporta como una persona, y
`docs/decisions/medidas-del-editor.md`, con cada cifra, su umbral y la decisión que confirma o
cambia. Reglas de medir:

- Cada tabla lleva SHA, Windows, tarjeta y controlador, Electron, ffmpeg, modelos y receta,
  resolución, cadencia, caché fría o caliente y disco libre. Preparar un modelo se mide aparte.
- Tres pasadas por caso: se anotan mediana y rango, y decide la peor. El umbral no se mueve después.
  Lo que no se ejecutó se escribe como no cubierto.
- Una desviación de imagen, tiempo o datos bloquea el cierre. Una velocidad 15 % peor que la
  anterior, con la misma máquina y receta, se investiga antes de cerrar.

Fuera: cada corte contra el visor, que ya prueba `tools/cuts/check-cuts.mjs`
(`exportar-y-proyectos.md`); comparar modelos; otro equipo; el tamaño del instalador
(`instalador.md`). Chromium no reproduce `ffv1`: está comprobado, y por eso cada bloque lleva su
copia H.264.

## Librerías antes que código

Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Abrir y manejar la app | `playwright-core` 1.66.1, Apache-2.0, 2026-12-17 | **Entra**, versión exacta, en `devDependencies`. Contesta los diálogos nativos desde main y espera por rol. A `tools/cuts/` le bastaban cuatro órdenes por el puerto de depuración; aquí pasan de cincuenta y las usan también `accesibilidad.md` e `instalador.md`. `@playwright/test` no: ya está Vitest |
| Comparar imagen y sonido | `psnr` y `astats` del ffmpeg incluido | Ya están |
| Leer el archivo exportado | `mediabunny` 1.66.8, MPL-2.0, 2026-12-15 | No entra: ffmpeg decodifica cualquier cuadro |

## Fases

### [ ] Fase 1: un bloque es el mismo vídeo

**Objetivo.** Se sabe con cifras que unir bloques da lo mismo que procesar el clip de una pasada.

**Cambios.**
- `backend/tests/jobs/test_block_identity.py` (nuevo, marca `gpu`): por cada una de las ocho
  opciones y por una cadena larga, procesa un clip numerado (`backend/tests/support/clips.py:42`) de
  una pasada con `jobs/stream.py` y por bloques con `jobs/block.py`, con los mismos pasos y color.
- Primero cuenta cuadros y marcas de tiempo; después alinea por índice. Cada cuadro da PSNR ≥ 40 dB
  a igual escala, formato, rango y profundidad; idéntico vale infinito. Se anotan el peor cuadro y
  el peor borde. Con un cuadro quitado a propósito, la prueba falla.
- «Reducir parpadeo» y «Suavizar movimiento» miran al vecino: se repiten con `HANDLE_FRAMES` 0, 2 y
  8, y queda el menor que cumpla en todos los bordes. Si no es 2, cambian `blocks.ts` y
  `backend/src/pipeline/render/blocks.py:17-18`, y la caché sube de versión.
- Se repite con los tramos de `procesado-visible.md`: solo el medio de un vídeo, un fotograma y
  marcha atrás.

**No hacer.** Comparar la copia H.264 como si no perdiera nada. Cambiar el tamaño de bloque: fase 2.

**Cierre.** `pnpm py:test:gpu`. La tabla por opción y la decisión quedan en el documento.

```check
file backend/tests/jobs/test_block_identity.py
file docs/decisions/medidas-del-editor.md
contains docs/decisions/medidas-del-editor.md "HANDLE_FRAMES"
```

### [ ] Fase 2: cuánto tarda y cuánto ocupa la IA

**Objetivo.** La espera y el disco que promete la app salen de medidas; el tamaño de bloque,
también.

**Cambios.**
- `backend/tests/jobs/test_block_measures.py` (nuevo, marca `gpu`): partir un clip en 60 no añade ni
  un bloque y lo procesado tiene la suma exacta de cuadros. Escribe los tiempos en un JSON.
- Un minuto a 480p, 720p y 1080p, con una opción y con la cadena más cargada: segundos hasta el
  primer bloque, total, cuadros por segundo y «Disco por minuto» del máster y de la copia.
  Referencia en la RTX 3060 Ti: ×2 a 26,6, 7 y 2,3 cuadros por segundo; a 1080p, 0,78 GB el máster
  `ffv1` y 0,1 la copia.
- Bloques de 2, 4, 8, 16 y 30 s frente a un tamaño fijo. Gana el que enseña antes el primero sin
  alargar el total más de un 5 %. Si cambia `BLOCK_SECONDS`, la caché sube de versión y se repite la
  fase 1.
- Lo que promete la pestaña IA se aparta de lo medido un 25 % como máximo; si no, se corrige su
  referencia.

**No hacer.** Sumar el arranque del motor a la velocidad estable.

**Cierre.** `pnpm py:test:gpu`. Las tablas y las decisiones quedan en el documento.

```check
file backend/tests/jobs/test_block_measures.py
contains docs/decisions/medidas-del-editor.md "Disco por minuto"
```

### [ ] Fase 3: un montaje completo, de abrir a exportar

**Objetivo.** Una prueba monta desde la pantalla, cierra, reabre, exporta y compara el archivo con
lo que enseñó el visor.

**Cambios.**
- `vitest.e2e.config.ts` (nuevo), aparte para que `pnpm test:ts` no la ejecute; `knip.config.ts` la
  conoce.
- `apps/desktop/tests/e2e/support/app.ts` (nuevo): abre la app compilada con perfil y proyectos en
  `mkdtemp`, contesta los diálogos y, en `finally`, cierra, borra y comprueba que la GPU queda
  libre.
- `apps/desktop/tests/e2e/support/media.ts` (nuevo) crea los medios con ffmpeg y el código de
  `tools/cuts/frame-code.mjs`, cuyo número de fotograma pasa de 12 a 18 bits. Son 1080p a 24000/1001
  con estéreo; 1080p a 60 con giro de 90° en el contenedor; 4K a 30 en HEVC de 10 bits; 480p a 25
  sin sonido; un PNG con transparencia; y música a 44,1 kHz con un pulso por segundo.
- `apps/desktop/tests/e2e/montage.test.ts` (nuevo): importa los seis, corta dos veces en un
  fotograma dado y borra lo de en medio, pasa a 9:16, anima posición y tamaño con dos claves, pone
  el PNG encima, escribe un texto, añade música con fundido, acelera un clip a 2×, cambia el color
  de otro, pone una transición, mejora solo el de 480p, deshace tres pasos y los rehace.
- **Imagen.** En el primer y el último cuadro de cada clip, en cada clave, a mitad de la transición
  y al entrar y salir texto y capa, el cuadro del archivo, reducido al tamaño del visor, da PSNR de
  luma ≥ 30 dB contra el lienzo y se le parece más que sus dos vecinos. Donde se lee el código, el
  número es el mismo.
- **Sonido y duración.** Cada pulso cae a ±10 ms de su sitio y el número de cuadros es exacto.
- **Reabrir.** El documento es idéntico, el visor enseña los mismos cuadros y no se pide ningún
  bloque. Tampoco al mover, cortar, escribir o mezclar después de mejorar.
- De la app recién abierta al archivo de un solo vídeo, 5 acciones como máximo y sin pasar por
  Ajustes. Se anotan los segundos hasta la primera imagen y hasta el archivo.

**No hacer.** Sembrar un `project.json`: se monta con clics y teclas. Usar vídeos personales.

**Cierre.** `pnpm build` y `pnpm exec vitest run --config vitest.e2e.config.ts montage`. Exportar un
cuadro más tarde a propósito la pone en rojo.

```check
contains package.json "playwright-core"
file vitest.e2e.config.ts
file apps/desktop/tests/e2e/support/app.ts
file apps/desktop/tests/e2e/support/media.ts
file apps/desktop/tests/e2e/montage.test.ts
```

### [ ] Fase 4: los límites

**Objetivo.** Los montajes extremos se editan, se guardan y salen con su duración exacta.

**Cambios.** `apps/desktop/tests/e2e/limits.test.ts` (nuevo), con el mismo arnés:

| Caso | Qué tiene que pasar |
| ---- | ------------------- |
| 200 clips de cinco medios | Cada corte, en su cuadro. Deshacer hasta el tope y rehacer deja el mismo documento |
| Vídeo de 2 h a 23,976: 172 628 cuadros | Ir al final enseña el último. Exportado entero, el pulso final cae a ±1 cuadro |
| 23,976 y 60 juntos, en montajes a 24, 30 y 60 | En 100 posiciones se ve el cuadro `floor(start + d·s)` |
| Clip de un fotograma entre dos largos; vídeo de un solo fotograma | Se ve y sale una vez |
| 4K a 60 en vertical, exportado a 4K | 2160 × 3840, sin estirar ni girar dos veces |
| Lado impar, 10 bits, mono, 5.1, 96 kHz | Entra con su color y su sonido, o se rechaza al importar con su motivo; nunca falla al exportar |
| 48 cuadros a 24 fps con corte, clave, dos textos y música | 2 s exactos. Con «Suavizar movimiento» ×2, a 48 fps, 96 cuadros en los mismos 2 s |
| Montaje vacío, solo música, solo texto | Exporta lo que hay o dice por qué no puede |

**No hacer.** Subir una tolerancia para que un caso pase: el fallo se arregla en su paquete.

**Cierre.** `pnpm exec vitest run --config vitest.e2e.config.ts limits`. La exportación de 2 h se
corre una sola vez, al cerrar la fase.

```check
file apps/desktop/tests/e2e/limits.test.ts
contains docs/decisions/medidas-del-editor.md "Vídeo de 2 h"
```

### [ ] Fase 5: fluidez, memoria, apertura y velocidad

**Objetivo.** El editor completo cumple estas cifras en la RTX 3060 Ti, a 60 Hz y compilado.

**Cambios.** `apps/desktop/tests/e2e/fluency.test.ts` (nuevo) mide y escribe un JSON:

| Qué | Umbral |
| --- | ------ |
| Arrastrar un clip, recortarlo o acercar, 5 s cada gesto, con 200 clips | ≥ 285 de los 300 cuadros pintados y ninguno a más de 50 ms del anterior |
| Dividir, borrar o deshacer con 200 clips | ≤ 50 ms hasta verlo |
| Ir a un punto al azar, con clave cada 30 y cada 250 | ≤ 50 y ≤ 200 ms hasta ver ese cuadro |
| Reproducir 60 s a 1080p30 con tres capas y 20 cortes | ≥ 99 % de los 1 800 cuadros; ninguno perdido ni repetido en los 3 de cada lado de un corte; ningún hueco de sonido > 1 ms |
| Reproducir 60 s de un 4K30 | ≥ 95 % de los cuadros |
| Memoria con 200 clips, sin contar el motor de IA | ≤ 1,5 GB entre todos los procesos |
| Memoria al reproducir en bucle, del minuto 1 al 10 | Crece ≤ 100 MB |
| Abrir la app, desde el segundo arranque | Inicio en < 1 s |
| Abrir el proyecto de 200 clips | Primer cuadro en ≤ 2 s |
| Exportar con tres capas, texto, color y `h264_nvenc` | ≥ 60 fps a 1080p y ≥ 24 a 4K, como en `pruebas-previas.md`. El compositor solo, sin el editor, dio 74,7 y 27,9 |

- Manda la secuencia de números leída en el lienzo. `getVideoPlaybackQuality()` solo acompaña: con
  cero cuadros descartados la imagen puede estar quieta.
- Lo que no cumpla se aísla en el caso más pequeño y se arregla en su paquete. Cambiar de motor o de
  librería exige el mismo caso medido antes y después.

**No hacer.** Medir con `pnpm dev`, que no es lo que se instala. Bajar la calidad del archivo.

**Cierre.** `pnpm build` y `pnpm exec vitest run --config vitest.e2e.config.ts fluency`, sin otra
carga en la tarjeta.

```check
file apps/desktop/tests/e2e/fluency.test.ts
contains docs/decisions/medidas-del-editor.md "Fluidez"
contains docs/decisions/medidas-del-editor.md "Memoria"
```

### [ ] Fase 6: fallar sin perder nada

**Objetivo.** Ningún fallo toca los originales ni deja restos, y siempre hay cómo seguir.

**Cambios.** `apps/desktop/tests/e2e/recovery.test.ts` (nuevo). En todos los casos, los originales
conservan su SHA-256:

| Caso | Qué tiene que pasar |
| ---- | ------------------- |
| Lote con un archivo bueno, uno cortado a la mitad, uno sin decodificador y uno de cadencia variable | Entra lo que vale, el variable se prepara y cada rechazo dice su motivo |
| Un original cambia de sitio con el proyecto cerrado | Se abre, dice cuál falta y al enlazarlo todo sigue igual |
| Detener al preparar el modelo, al mejorar y al escribir | En 2 s no queda proceso ni archivo a medias propio; los ajenos siguen ahí |
| Matar la app al mejorar y al exportar | Al abrir está lo último guardado y sin restos |
| Cambiar una mejora y deshacer; liberar el material y reabrir | Cero bloques rehechos; tras liberar, ninguno hasta «Mejorar» o «Exportar» |
| Sin motor y sin modelos | Se corta, se escribe y se exporta sin que nada pida instalarlos |
| Disco lleno, a mano y con un disco virtual de 500 MB | Al importar, mejorar y exportar para, dice cuánto falta y conserva el proyecto |

**No hacer.** Dar por recuperado un caso porque no salió un error: se mira el disco.

**Cierre.** `pnpm verify`, `pnpm py:test:gpu` y las cuatro pruebas de la app sobre el mismo SHA. El
documento cierra con la tabla «Montaje completo»: caso, resultado, causa y comando.

```check
file apps/desktop/tests/e2e/recovery.test.ts
contains docs/decisions/medidas-del-editor.md "Montaje completo"
```
