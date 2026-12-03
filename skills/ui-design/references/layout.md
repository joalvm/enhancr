# Layout

Marco, paneles, bandas, densidad, ritmo, encoger y desplazar.

## Marco y superficies

- **El marco sostiene la ventana.** Barra de título y huecos estructurales viven en el marco.
- **Cada zona de trabajo vive en su superficie** con elevación clara y sin anidar tarjeta
  dentro de tarjeta.
- **Un foco visual por vista**: el medio en el escenario y la cadena de trabajo en el
  inspector; el resto baja un escalón.
- **Regiones fijas respetadas**: acciones principales y salida (`Result`) nunca se pierden por
  scroll del contenido intermedio.

## Bandas

Una **banda** es una fila que sostiene controles (barra de título, cabecera, barra de cola,
pie de diálogo). Declara tres cosas explícitas:

| Declara             | Con                                     | Si falta                                 |
| ------------------- | --------------------------------------- | ---------------------------------------- |
| Altura              | token de la escala de alturas           | mide lo que midan sus hijos y baila      |
| Alineación vertical | centrado en vertical (`items-center`)   | los controles se desalinean              |
| Relleno lateral     | token de relleno                        | el contenido toca el borde               |

- Todos los controles de una banda comparten altura.
- **Una línea siempre.** Ninguna banda envuelve a dos líneas: el texto se recorta con `…`.

## Densidad

Dos densidades, una sola decisión global mediante `data-density="comfortable" | "compact"` en
`<html>`:

- **Cómoda (`comfortable`)**: valores estándar de espaciado, alturas y radios.
- **Compacta (`compact`)**: reduce huecos, alturas de fila/control y radios de panel
  sobreescribiendo **solo tokens de escala** en CSS.
- Ningún componente lee la densidad ni ramifica por ella en TypeScript.
- Objetivo de puntero mínimo 24 × 24; ≥ 4 px entre botones de icono vecinos.

## Ritmo

El hueco lo pone el padre con `gap` y un **token con significado**, nunca un número suelto.
Los hijos no llevan márgenes arbitrarios (`margin: auto` en un eje es la excepción).

- Escala base de 4 px: 2, 4, 6, 8, 12, 16, 24, 32.
- Maquetación intrínseca: flex, grid con `minmax(0, 1fr)`, sin `@media` dentro de un panel ni
  medición en JavaScript para elegir estilos. Si CSS necesita un valor del runtime, llega por
  atributo `data-*` (nunca `style` en línea).
- Usar lados lógicos (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`, `text-start`, `border-s`)
  en lugar de lados físicos (`left`/`right`) donde aplica soporte RTL.

## Encoger y desplazar

- Cada caja flex o grid que contiene texto truncable o scroll lleva `min-w-0` (horizontal) y
  `min-h-0` (vertical).
- Elementos de tamaño fijo llevan `shrink-0`.
- Un solo contenedor de scroll por eje en cada anidación; el scroll vive en el cuerpo, no en
  la cabecera ni en el pie.
- Capas flotantes en la top layer (`popover` / portal): ningún ancestro con `overflow: hidden`
  las recorta.
