# Validación y medidas: lo que los números deciden al final

## Dolor de hoy

Nada del editor nuevo está medido. Sus planes deciden con criterio, no con datos: el tamaño de los
bloques (`BLOCK_SECONDS`, de 2 a 30 s), el contexto con que se renderizan (`HANDLE_FRAMES = 2`), la
copia en H.264 para el navegador y el reproductor con `<video>` por capas. Hoy el backend solo sabe
de un vídeo entero por trabajo (`jobs/execute.py`), así que todavía no hay con qué medir. Y nadie ha
probado qué pasa con un vídeo de cadencia variable, de 10 bits, girado o sin sonido.

## Ganancia

Al cerrar, un documento con las cifras del editor: que un bloque es el mismo vídeo que el render
entero, cuánto tarda un clip entero frente al mismo clip partido en muchos, cuánto tarda y ocupa
exportar, cuánto disco pide un minuto de vídeo y cómo se reproduce. Cada cifra confirma o cambia
una decisión.

## Decisiones

- **Las medidas van al final**, como se decidió: primero la base y toda la funcionalidad.
- **Se mide con lo mismo que se prueba**: clips sintéticos de `backend/tests/support/clips.py` y un
  vídeo de referencia propio, de un minuto a 1080p y 24 fps.
- **Las cuentas son tests con la marca `gpu`**: fallan si no cumplen lo de abajo y se ejecutan con
  `pnpm py:test:gpu`. Las cifras y lo que deciden se escriben en
  `docs/decisions/medidas-del-editor.md`.
- **Solo cambian cuatro cosas** según lo que salga: `BLOCK_SECONDS`, `HANDLE_FRAMES`, la copia H.264
  de cada bloque y el motor del reproductor. Un motor con WebCodecs o `mediabunny` solo entra si la
  fase 3 lo pide.
- **Lo que no se puede medir con test se mide a mano**, con el procedimiento escrito en la fase.

## Qué se considera bueno

- Un bloque es el render entero: cada fotograma se aparta de él menos de 40 dB de PSNR.
- Partir un clip no reprocesa: los mismos bloques antes y después de los cortes.
- Un minuto de vídeo en minutos: el objetivo del repo. Si no sale, se anota la cifra como deuda.
- Al reproducir no se pierde ningún fotograma por cambiar de fuente en un corte.

## Fuera

- Comparar modelos entre sí: cada uno ya se eligió en su momento.
- Medir en otra máquina que no sea la del usuario.
- La instalación y su tamaño: `instalador`.

## Librerías antes que código

| Pieza          | Candidata   | Versión | Licencia  | Publicada  | Decisión              | Motivo                                                               |
| -------------- | ----------- | ------- | --------- | ---------- | --------------------- | -------------------------------------------------------------------- |
| PSNR            | ffmpeg     | ya está | —         | —          | ya está               | Su filtro `psnr` compara dos archivos fotograma a fotograma.          |
| Reproductor    | `mediabunny` | 1.66.5 | MPL-2.0   | 2026-11-26 | no entra todavía      | Decodifica en el renderer por WebCodecs: solo si la fase 3 lo pide.   |

## Dónde vive cada pieza

- Los tests de medida, junto a los demás de GPU: `backend/tests/`.
- El documento con las cifras: `docs/decisions/`, donde van las decisiones por escrito.
- Lo que acepta la app al importar cruza procesos: `packages/contracts/src/media.ts`; la regla de
  qué vídeo entra a un proyecto es del panel de Medios: `features/library/lib/`.

## Fases

### [ ] Fase 1: un bloque es el mismo vídeo

**Objetivo.** Un test de GPU renderiza un clip entero con cada clase de opción y, del mismo clip,
todos sus bloques. Compara fotograma a fotograma: el bloque tiene que dar lo mismo que el render
entero en su mismo índice. Con las opciones temporales prueba `HANDLE_FRAMES` 0, 2 y 8 y anota a
partir de cuál los bordes ya no se apartan: esa es la medida que decide el contexto.

**Cambios.**

- `backend/tests/test_block_identity.py` (nuevo, marca `gpu`): por clase de opción, el PSNR mínimo y
  el del peor borde.
- `docs/decisions/medidas-del-editor.md` (nuevo): la tabla por opción y por contexto, y la decisión
  sobre `HANDLE_FRAMES`.
- `packages/contracts/src/blocks.ts` y `backend/src/pipeline/render/blocks.py`: `HANDLE_FRAMES` toma
  el valor que salga, si cambia.

**No hacer.** No tocar el tamaño de bloque: fase 2.

**Cierre.** `pnpm py:test:gpu` y `pnpm verify`.

```check
file backend/tests/test_block_identity.py
file docs/decisions/medidas-del-editor.md
contains backend/tests/test_block_identity.py "gpu"
```

### [ ] Fase 2: tiempos y disco

**Objetivo.** El mismo minuto de referencia, medido: clip entero; el mismo clip partido en muchos
clips con todas las opciones encendidas; y la exportación, con y sin bloques pendientes. Se anota el
tiempo hasta el primer bloque visible, el total, lo que tarda exportar y los MB por minuto de vídeo
que ocupa el material procesado, por resolución y por número de opciones. Con los tamaños 2, 4, 8,
16 y 30 s frente a uno fijo, se decide si `BLOCK_SECONDS` se queda.

**Cambios.**

- `backend/tests/test_block_measures.py` (nuevo, marca `gpu`): afirma lo estructural —partir un clip
  no añade bloques, y la exportación dura la suma exacta de fotogramas— y escribe los tiempos en un
  informe JSON.
- `docs/decisions/medidas-del-editor.md`: las tablas de tiempos y de disco, y las decisiones sobre
  `BLOCK_SECONDS` y el aviso de disco lleno.

**No hacer.** No optimizar aquí: si una cifra no cumple, se anota como deuda con su número.

**Cierre.** `pnpm py:test:gpu` y `pnpm verify`.

```check
file backend/tests/test_block_measures.py
contains docs/decisions/medidas-del-editor.md "Disco por minuto"
```

### [ ] Fase 3: reproducción

**Objetivo.** Con la app abierta, tres comprobaciones escritas: que el navegador no reproduce el
máster `ffv1` y sí la copia H.264; que al reproducir veinte cortes seguidos no se pierde ningún
fotograma por el cambio de fuente (`getVideoPlaybackQuality()` en la consola, antes y después); y
cuánta memoria ocupa el renderer con sesenta clips en la línea de tiempo.

**Cambios.**

- `docs/decisions/medidas-del-editor.md`: las tres medidas, el procedimiento para repetirlas y la
  decisión que sale de cada una.
- Si `ffv1` se reproduce, la copia de cada bloque sobra: se anota como deuda con el disco que ahorra.
- Si se pierden fotogramas en los cortes, se anota un spike de `mediabunny` con la cifra que tiene
  que superar.

**No hacer.** No cambiar el reproductor en esta fase: solo medir y decidir.

**Cierre.** `pnpm verify`. El documento trae las tres medidas con fecha.

```check
contains docs/decisions/medidas-del-editor.md "ffv1"
contains docs/decisions/medidas-del-editor.md "fotogramas perdidos"
```

### [ ] Fase 4: lo que el editor rechaza, con su motivo

**Objetivo.** Cada vídeo al límite tiene un comportamiento probado: entra y sale bien, o no entra y se
dice por qué. Cadencia variable, archivo girado y un tamaño o una cadencia distintos del lienzo se
rechazan al importar. Diez bits, tamaño impar, sin sonido y sonido de otra frecuencia o de otros
canales funcionan.

**Cambios.**

- `packages/contracts/src/media.ts`: `variableFrameRate` y `rotation` en `videoProbeSchema`;
  `backend/src/pipeline/system/probe.py` los entrega.
- `features/library/lib/media-accept.ts` (nuevo, puro): dado un sondeo y el proyecto abierto, entra
  o no, y con qué motivo. `MediaRow` muestra el motivo del vídeo que no entró.
- `backend/src/pipeline/encode/cut.py`: cada clip ajusta su sonido a la frecuencia y a los canales
  del primer medio.
- `backend/tests/test_limits.py` (nuevo): un caso por límite.
- Tests: `apps/desktop/tests/unit-node/renderer/media-accept.test.ts`.
- `docs/decisions/medidas-del-editor.md`: la tabla de límites.

**No hacer.** No girar ni adaptar el vídeo al lienzo: entra cada uno con su plan.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`. Con `pnpm dev`: soltar un vídeo de móvil girado y ver
que Medios dice por qué no entra.

```check
file apps/desktop/src/renderer/features/library/lib/media-accept.ts
tested apps/desktop/src/renderer/features/library/lib/media-accept.ts
contains packages/contracts/src/media.ts "variableFrameRate"
contains backend/src/pipeline/system/probe.py "rotation"
file backend/tests/test_limits.py
```
