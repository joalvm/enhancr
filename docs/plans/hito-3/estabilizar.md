# Estabilizar

## Problema y alcance

Un vídeo grabado a mano tiembla, y el editor no tiene cómo quitarlo.

Se gana una casilla en Vídeo › Básico que lo quita al pintar. La toma se analiza una vez; mover la
intensidad se ve al instante y el vídeo no se vuelve a codificar. Fuera: corregir la deformación de los
sensores de móvil, seguir un objeto y dejar la cámara del todo quieta.

Medido el 22 de diciembre de 2026 con una imagen fija movida por un temblor conocido de 10 px a 1080p:
quedan 2,35 px con la intensidad al mínimo, 0,90 a la mitad y 0,87 al máximo, sin bordes vacíos y con un
zoom que no pasa de 1,046. Es una prueba sintética: la fase 4 lo mira con tomas de verdad.

## Librerías antes que código

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Medir el movimiento | `vidstabdetect`, en el ffmpeg incluido (vid.stab 1.1.2, GPL-2.0 o posterior, 2026-07-29) | **Entra** |
| Quitarlo | `vidstabtransform`, en el mismo sitio | Solo para leer el movimiento global de cada fotograma. Aplicarlo ahí obligaría a codificar otra vez y a hacerlo de nuevo por cada intensidad |
| Un modelo de IA | Ninguno | No hace falta. La fila no lleva la marca «IA» |

El suavizado es una media con pesos sobre una lista de números: va escrito aquí, con sus pruebas.

## Fases

### [ ] Fase 1: medir cuánto se movió la cámara

**Objetivo.** Cada fotograma tiene su desplazamiento, su giro y su escala respecto al anterior.

**Cambios.** `apps/desktop/src/main/services/camera-motion.ts` (nuevo).

- Analiza a 720 de lado corto con `vidstabdetect`. Con `debug=1`, `vidstabtransform` escribe
  `global_motions.trf`: una línea por fotograma con `dx`, `dy`, giro en radianes y escala. Se guardan
  así, en fracciones del ancho, en `motion/` del proyecto.
- Un cambio de imagen corta la cuenta: lo que hay antes no empuja a lo de después. Usa
  `image-changes.ts`.
- Dice qué confianza tiene: sin puntos que seguir (cielo, pared, oscuridad) el fotograma cuenta como
  quieto.
- Es del medio entero, una vez. Con avance y «Detener».

**No hacer.** Medir con el vídeo mejorado: el movimiento es el mismo.

**Cierre.** `pnpm exec vitest run camera-motion`, con una imagen fija movida por ffmpeg con un temblor
conocido: error de menos de 0,5 px y 0,05° a 1080p. Pared lisa, un fotograma, tres tomas seguidas, y un
minuto en menos de 30 s.

```check
file apps/desktop/src/main/services/camera-motion.ts
tested apps/desktop/src/main/services/camera-motion.ts
```

### [ ] Fase 2: el camino suave

**Objetivo.** De lo medido sale la corrección de cada fotograma, sin bordes vacíos.

**Cambios.** `packages/contracts/src/steady.ts` (nuevo, puro), y `steady` en el aspecto del clip: `null` o
una intensidad de 1 a 100. Sube `schemaVersion`.

- Camino suave: media gaussiana del camino medido, con σ de `0,1·20^((v − 1)/99)` s: 0,44 a 50 %. La
  corrección es la diferencia. En los extremos de una toma, el camino se prolonga reflejado respecto
  a su último punto: así una panorámica pareja no se corrige ni un píxel.
- Zoom: el mínimo, igual para todo el clip, que tapa los bordes en todos sus fotogramas. Tope de 1,25: si
  no alcanza, se frena la corrección de los que se salen, no el zoom.
- Se cuenta solo el tramo del clip. Partirlo no cambia lo que ya se veía: cada mitad guarda de qué tramo
  sale su zoom hasta que se cambie la intensidad.

**No hacer.** Un zoom que cambia con el tiempo: marea.

**Cierre.** `pnpm exec vitest run steady`: temblor de 10 px que a 50 % baja a 1 o menos, panorámica, clip de
un fotograma, marcha atrás, 0,5×, y ni un píxel vacío en 1000 caminos al azar.

```check
file packages/contracts/src/steady.ts
file packages/contracts/tests/steady.test.ts
matches packages/contracts/src/project.ts /steady:/
```

### [ ] Fase 3: aplicarlo al pintar

**Objetivo.** El visor y el archivo se ven igual de quietos.

**Cambios.** `packages/compositor/src/scene.ts` suma la corrección del fotograma de fuente a la imagen,
antes del recorte y del encuadre: el clip sigue donde se puso.

- Con la imagen mejorada vale lo mismo, porque se guarda en fracciones. Entre dos fotogramas de fuente se
  interpola.
- El borde que asoma por redondeo repite el último píxel.
- Quien anima la posición con fotogramas clave ve sumarse las dos cosas.

**No hacer.** Un paso nuevo en el pintor: es la misma transformación.

**Cierre.** La prueba de píxeles suma `steady.json`. Con un vídeo de temblor conocido, el punto marcado se
mueve menos de 1 px entre fotogramas, en el visor y en el archivo.

```check
file packages/compositor/tests/fixtures/steady.json
matches packages/compositor/src/scene.ts /steady/
```

### [ ] Fase 4: la casilla

**Objetivo.** «Quita el temblor de la mano» con una casilla y un número.

**Cambios.** `features/panel/video/Steady.tsx` (nuevo), en Básico: «Estabilizar», Intensidad de 1 a 100 %,
en 50 al marcarla.

- Empieza sola: un minuto tarda segundos. La fila dice cuánto falta, con «Detener», y mientras tanto se
  ve el original.
- «Acerca la imagen un 8 %» dice cuánto se pierde de los bordes.
- Si no hay nada que corregir: «Esta toma ya está quieta». Si se midió mal en más de la mitad: «No se
  pudo seguir la imagen», y queda como estaba.
- «Comparar» del visor también vale aquí.

**No hacer.** Tipos de estabilización ni ajustes avanzados.

**Cierre.** `pnpm exec vitest run Steady`. Con `pnpm dev`: una toma caminando, una panorámica y un trípode,
a 1, 50 y 100 %; exportar la primera y compararla con el visor.

```check
file apps/desktop/src/renderer/features/panel/video/Steady.tsx
tested apps/desktop/src/renderer/features/panel/video/Steady.tsx
contains packages/i18n/src/lang/es/editor.json "Esta toma ya está quieta"
```
