# Fotogramas clave

## Problema y alcance

Un clip guarda una sola posición y un solo zoom (`packages/contracts/src/project.ts:34-55`). Para
seguir una cara al pasar de horizontal a vertical, o para que un logotipo entre girando, hace falta
fijar valores en dos momentos y ver lo que pasa entre ellos.

Se gana movimiento por propiedad: escala, posición, giro, opacidad y volumen llevan cada uno sus
claves, pegadas a la imagen. Dividir, recortar, acelerar o invertir no las despega. El compositor
las evalúa igual para el visor y para el archivo: ya no hay parte en Python.

Fuera: curvas de aceleración, seguimiento automático, animaciones de entrada y salida
(`transiciones-y-animaciones.md`) y claves en recorte, máscara o color. Opacidad y volumen tienen su
control en `capas.md` y `audio.md`: el último de los dos planes en integrarse pone el rombo en esa
fila.

## Librerías antes que código

No entra ninguna: entre dos claves hay una recta. Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Suavizado | `bezier-easing` 3.2.0, MIT, 2026-10-07 | Solo sirve con curvas, y el panel no tiene dónde elegirlas; dos claves intermedias dan lo mismo |
| Movimiento | Animación de interfaz | Sigue el reloj de la pantalla, no el fotograma: el archivo saldría distinto |
| Archivo | `zoompan` del ffmpeg incluido | Solo serviría al archivo; el visor tendría que imitarlo |

## Fases

### [ ] Fase 1: una función dice el valor de cada fotograma

**Objetivo.** Dos claves dan siempre el mismo valor intermedio, en el visor y en el archivo.

**Cambios.**
- `packages/contracts/src/project.ts`: `keys: { zoom, position, rotation, opacity, volume }`, cinco
  listas vacías por defecto. Una clave es `{ at, value }`; en posición, `{ at, x, y }`. Los límites
  son los del valor fijo, y `rotation` admite también −180. Cada lista va en orden, con más de
  `1e-6` entre claves y 500 como mucho. `MIGRATIONS` suma la versión siguiente, con las listas
  vacías.
- En clips, vídeos y sonidos, `at` es la posición de la fuente sin redondear, de 0 al largo del
  medio. En imagen, texto y lo quieto (`held`), fotogramas del montaje desde su inicio: puede ser
  negativo o pasar del final.
- `packages/contracts/src/keyframes.ts` (nuevo, puro), con `s` de `stepOf`:
  - `momentOf(d)`: `start + d·s`; en marcha atrás, `start + (length − 1 − d)·s`; en imagen, texto y
    lo quieto, `d`. `d` admite decimales: un archivo a 60 fps de un montaje a 30 pregunta por el
    10,5.
  - `keyFrameOf(at)`: la inversa, al fotograma más cercano. Una clave está a la vista si da
    `[0, length)`.
  - `valueAt(property, d)`: sin claves, el valor fijo. Antes de la primera, el de la primera;
    después de la última, el de la última; entre dos, una recta. El giro sigue la cifra: de −180 a
    180 da una vuelta entera. El volumen va en dB.
- `packages/compositor/src/scene.ts` pide a `valueAt` el zoom, la posición y el giro. El encaje
  sigue saliendo del `rotation` fijo (`placementOf`): el tamaño no salta a mitad del movimiento.

**No hacer.** Guardar píxeles, segundos ni un valor por fotograma. Animar `fit` o los reflejos.

**Cierre.** `pnpm exec vitest run packages/contracts/tests/keyframes.test.ts`. Con claves en 20 y 44
y zoom 1 y 2, el 32 da 1,5 y el 32,5, `1 + 12,5/24`. A 2×, el fotograma 16 da 1,5; en marcha atrás,
con 60 fotogramas, el 27. Una clave sola, dos en el mismo `at` (se rechaza), 501 (se rechaza),
23,976 en 30 fps, documento anterior y visor de otro tamaño.

```check
file packages/contracts/src/keyframes.ts
file packages/contracts/tests/keyframes.test.ts
matches packages/contracts/src/project.ts /keys:/
matches packages/compositor/src /valueAt/
```

### [ ] Fase 2: editar y cortar sin cambiar el movimiento

**Objetivo.** Cada valor sigue sobre la imagen que ya lo tenía, pase lo que pase con el clip.

**Cambios.** `features/project/lib/key-edits.ts` (nuevo, puro) pone, quita y mueve claves;
`edits.ts` y `option-copy.ts` siguen esta tabla:

| Edición | Qué pasa con las claves |
| ------- | ----------------------- |
| Cambiar un valor sin claves | Cambia el valor fijo |
| Cambiar un valor con claves | Quita las que caigan en el fotograma del cabezal y pone una en su `momentOf`: lo escrito es lo que se ve |
| Quitar la última | Queda fijo el valor que se veía en el cabezal |
| Dividir en `k` | Cada mitad se queda con una copia de todas; en imagen, texto y lo quieto, la derecha resta `k` |
| Recortar o extender | Las que quedan fuera se conservan y siguen contando; por la izquierda, imagen, texto y lo quieto restan lo recortado |
| Mover, acelerar, invertir | No cambian. Si acelerar junta dos en un fotograma, se conservan y al frenar se separan |
| Pegar opciones | Sustituyen a las del destino, a la misma distancia de su inicio en fotogramas del montaje. La que caiga fuera del medio se cambia por una en el borde con el valor que tenía ahí |
| Cambiar de formato | `reframed` a cada clave de posición, con el zoom y el giro de ese momento |
| Cambiar Encaje | El `zoom` de las demás claves se multiplica por el encaje viejo entre el nuevo, 0,316 al pasar un 16:9 en 9:16 de Ajustar a Rellenar, y no se mueven |
| ↺ del grupo | Quita sus claves y repone los valores por defecto |

Un gesto, un paso de historial. Editar una mitad no altera la otra.

**No hacer.** Borrar al recortar las claves de fuera ni crear dos de una propiedad en un fotograma.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/clip-keyframes.test.ts`.
Comparar todos los fotogramas antes y después de dividir entre dos claves, recortar, restaurar,
mover, ir de 1× a 4× y volver, invertir dos veces y deshacer: diferencia máxima `1e-9`. Clip de un
fotograma, pegar en un medio más corto y 10 000 ediciones al azar con semilla fija.

```check
file apps/desktop/src/renderer/features/project/lib/key-edits.ts
tested apps/desktop/src/renderer/features/project/lib/key-edits.ts
file apps/desktop/tests/unit-node/renderer/clip-keyframes.test.ts
```

### [ ] Fase 3: el rombo en cada fila

**Objetivo.** Se fija un valor, se mueve el cabezal, se cambia el valor y el clip va de uno a otro.

**Cambios.**
- `features/panel/KeyButton.tsx`: ◇ en el hueco de `ValueRow` de Escala o Tamaño, Posición y Girar.
  Relleno si hay clave en el fotograma del cabezal, con borde de acento si la propiedad tiene otras,
  atenuado si no tiene. Pulsar pone o quita. Se llama «Poner clave de Escala» o «Quitar clave de
  Escala». Su menú, con clic derecho o la tecla Menú, tiene «Quitar todas las claves», que deja fijo
  el valor del cabezal.
- `features/panel/GroupKeys.tsx`: `‹ ◇ ›` en la cabecera de Transformación. Las flechas saltan a la
  clave a la vista anterior o siguiente de cualquiera de sus propiedades; ◇ pone las que falten de
  las tres o, si están todas, las quita. K hace lo mismo desde el editor; en un sonido, con el
  volumen.
- Cambiar un valor con claves durante la reproducción la pausa primero: nada escribe mientras corre.
  Con el cabezal fuera, las filas con claves se apagan y queda el aviso «Ir ahí».
- Con varios elegidos no hay rombo, y una propiedad con claves en alguno se apaga: «Tiene fotogramas
  clave».
- Si solo quedan claves fuera de la vista, el grupo dice «Movimiento heredado». `editor.json` y
  `docs/DESIGN.md` al día.

**No hacer.** Pedir IA ni invalidarla por mover: el encuadre se aplica después.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/KeyButton.test.tsx`. En
`pnpm dev`, en 9:16, seguir a una persona entre dos puntos solo con el panel, saltar con `‹ ›`,
pulsar K tres veces, deshacer, cerrar y reabrir. Las solicitudes de IA no crecen.

```check
file apps/desktop/src/renderer/features/panel/KeyButton.tsx
tested apps/desktop/src/renderer/features/panel/KeyButton.tsx
tested apps/desktop/src/renderer/features/panel/GroupKeys.tsx
contains packages/i18n/src/lang/es/editor.json "Movimiento heredado"
```

### [ ] Fase 4: las claves en la línea de tiempo

**Objetivo.** Se ve dónde están las claves del elemento elegido y se mueven o borran ahí mismo.

**Cambios.**
- `features/timeline/lib/key-marks.ts` (nuevo, puro): una marca por fotograma con claves a la vista,
  de cualquier propiedad. Dos a menos de 8 px se pintan como una y no se arrastran: hay que acercar.
- `features/timeline/KeyMarks.tsx` (nuevo): rombos en el elemento elegido, con nombre accesible:
  «Clave de Escala y Posición en 0:03:12». Un clic lleva el cabezal ahí. Arrastrar mueve todas las
  de ese fotograma, y se detiene a uno de la vecina de cada propiedad y en los bordes del elemento.
  ← y → mueven uno; con Mayús, diez. Supr borra la marca, no el clip. Esc cancela.

**No hacer.** Marcas en lo que no está elegido ni una pista aparte por propiedad.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/KeyMarks.test.tsx`. Mover
contra la vecina, en marcha atrás (hacia la derecha sigue siendo más tarde), borrar la última y
cancelar a mitad. En `pnpm dev`, 200 claves en un clip de 10 s: arrastrar una no baja de 55 fps.

```check
file apps/desktop/src/renderer/features/timeline/KeyMarks.tsx
tested apps/desktop/src/renderer/features/timeline/KeyMarks.tsx
tested apps/desktop/src/renderer/features/timeline/lib/key-marks.ts
```

### [ ] Fase 5: la trayectoria en el visor y el mismo movimiento en el archivo

**Objetivo.** Se coloca el sujeto arrastrando sobre la imagen, y el archivo sale como se vio.

**Cambios.**
- `features/viewer/MotionPath.tsx` (nuevo): en pausa, con el elemento elegido y dos o más claves de
  posición a la vista, una recta entre cada dos y ◆ en cada una. Un clic en ◆ lleva el cabezal ahí.
  No sale al reproducir ni en el archivo. Arrastrar, escalar o girar en el visor escribe claves
  igual que el panel.
- `packages/compositor/tests/keys-motion.test.ts` (nuevo), con la prueba de píxeles del plan 18: una
  marca de 8 × 8 px y su centro medido en el archivo, a ±1 px de `valueAt`. Extremos, mitad, a los
  dos lados de un corte y del límite de un bloque de IA, giro, 2×, marcha atrás, IA apagada y con
  ×2, y un archivo a 60 fps desde 30.

**No hacer.** Animar el material que la IA guarda en disco ni leer dos veces un fotograma por
moverlo.

**Cierre.** `pnpm exec vitest run packages/compositor/tests/keys-motion.test.ts`: misma duración y
mismo sonido que sin claves. Un minuto de panorámica a 1080p30 tarda en pintarse un 5 % más, como
mucho, que el mismo clip quieto. En `pnpm dev`, seguir un sujeto solo con el ratón y exportar.

```check
file apps/desktop/src/renderer/features/viewer/MotionPath.tsx
tested apps/desktop/src/renderer/features/viewer/MotionPath.tsx
file packages/compositor/tests/keys-motion.test.ts
```
