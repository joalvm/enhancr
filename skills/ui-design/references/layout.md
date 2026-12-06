# Layout

Marco de enhancr, bandas, inspector, cola, densidad, ritmo, encoger y desplazar. Qué muestra cada
zona: `docs/DESIGN.md` → *Pantallas*.

## Marco

```
┌ titlebar 44 ─ marca · vídeo y cifras · píldora de la cola · GPU · Modelos · Ajustes ─┐
├──────────────── escenario (flex-1) ──────────────┬── inspector 380–420 ─────────────┤
│ barra: Original · Comparar · Resultado · zoom · P │ cabecera: Mejoras · N pasos · ▾   │
│ imagen sobre #000                                 │ Entrada                           │
│ transporte con el tramo previsualizado            │ tarjetas de paso (scroll)         │
│ tira de la cola 48                                │ Salida + botones (fijo al pie)    │
└───────────────────────────────────────────────────┴───────────────────────────────────┘
```

- **Sin barra lateral ni barra de estado.** Cada dato vive en un solo sitio.
- **El escenario cede alto antes que nada**: la imagen encoge; titlebar, barras, transporte y
  tira de la cola no.
- El inspector va a la derecha, sobre `surface` con `hairline-l`: `basis-inspector grow shrink
  max-w-inspector-max` (380–420; el detalle de la cola usa la misma caja). Su cuerpo desplaza la cadena; **cabecera arriba y *Salida* con sus botones
  abajo nunca se van con el scroll**.
- **La cola abierta ocupa el cuerpo entero** (escenario e inspector se ocultan): cabecera con
  resumen y acciones, lista de tarjetas a la izquierda, detalle del trabajo a la derecha.
- **Primer uso**: sin vídeo, el escenario es una zona de soltar (`rounded-xl`, borde discontinuo
  hairline) con *Elegir video*, `Kbd` del atajo y tres pasos numerados; el inspector ya ofrece
  los preajustes.

## Bandas

Una **banda** es una fila de controles: titlebar, barra del escenario, transporte, tira de la
cola, cabecera del inspector, cabecera de la cola, pie de diálogo.

| Declara             | Con                                                                 |
| ------------------- | ------------------------------------------------------------------- |
| Altura              | `h-titlebar`, `h-toolbar`, `h-transport`, `h-queuebar`, `h-panelhead`, `h-viewhead` |
| Alineación vertical | `items-center`                                                      |
| Relleno lateral     | escala de espaciado (`px-3`, `px-4`), igual en toda la banda        |

- Todos los controles de una banda comparten altura (`h-control-sm` en barras, `h-control` en
  cabeceras).
- **Una línea siempre.** Título y contador llevan `shrink-0 whitespace-nowrap`; lo que sobra se
  recorta con `truncate`, nunca envuelve.

## Tarjetas

- Una tarjeta (`rounded-md bg-surface-raised`) se apoya sobre un panel `surface`, nunca sobre otra
  tarjeta. Lo que va dentro se separa con hueco o `border-hairline`, no con otro fondo de tarjeta.
- Tarjeta de paso: fila de cabecera (asa, `IconTile`, nombre y debajo el resumen con la `Chip` de
  cambio al final, `Switch`) que es un `CardButton` `plain` y despliega debajo su editor. La ficha
  nunca va junto al nombre: con la barra del inspector, un nombre largo se recortaba.
- Tarjeta de trabajo en la cola: `Thumbnail`, nombre, receta, `StatusPill` y `Meter` `bar`.
- Preajuste: `CardButton` `tile` con `IconTile`, nombre y frase.

## Densidad

`data-density="comfortable" | "compact"` en `<html>`; la compacta reescribe solo `scales.css`:

| Token                | Cómoda | Compacta |
| -------------------- | ------ | -------- |
| `control-height`     | 32     | 28       |
| `control-height-sm`  | 28     | 24       |
| `control-height-lg`  | 36     | 32       |
| `titlebar-height`    | 44     | 36       |
| `toolbar-height`     | 44     | 36       |
| `transport-height`   | 52     | 44       |
| `queuebar-height`    | 48     | 40       |
| `panelhead-height`   | 52     | 44       |
| `viewhead-height`    | 56     | 44       |
| `inspector-width`    | 380    | 348      |
| `inspector-max`      | 420    | 380      |

- Ningún componente lee la densidad ni ramifica por ella en TypeScript.
- Objetivo de puntero mínimo 24 × 24; ≥ 4 px entre botones de icono vecinos.

## Ritmo

- El hueco lo pone el padre con `gap-*` de la escala de 4 px (2, 4, 6, 8, 12, 16, 24, 32). Los
  hijos no llevan margen salvo `margin: auto` en un eje.
- Maquetación intrínseca: flex y grid con `minmax(0, 1fr)`. Sin `@media` dentro de un panel ni
  medición en JS para elegir estilos; un valor de runtime llega por `data-*`.
- Lados lógicos (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`) donde hay soporte RTL.

## Encoger y desplazar

- Toda caja flex o grid con texto truncable o scroll lleva `min-w-0` / `min-h-0`; lo de tamaño
  fijo, `shrink-0`. Un `flex-wrap` en el cuerpo principal es un error: tira el inspector abajo.
- Un solo contenedor de scroll por eje; el scroll vive en el cuerpo, nunca en cabecera ni pie.
- Lo que flota va a la top layer (`popover`): ningún `overflow: hidden` lo recorta.
