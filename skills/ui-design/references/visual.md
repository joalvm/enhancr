# Visual

Rampa grafito, superficies, acento, contraste, bordes, sombras, radios, tipografía, iconos y
movimiento. Los valores viven en `packages/ui/src/styles/`; aquí, qué significa cada uno.

## Rampa grafito

El oscuro es un gris neutro sin tinte (`primitives.css`, `--primitive-neutral-dark-1…14`), de
`#0A0B0D` a `#63676F`, con el texto principal en `#EDEEF0`. Cada paso tiene un uso escrito en su
comentario y la capa semántica lo nombra:

| Paso | Valor     | Semántico          | Es                                   |
| ---- | --------- | ------------------ | ------------------------------------ |
| 1    | `#0A0B0D` | `canvas`           | marco: fondo de la ventana y huecos  |
| 3    | `#101114` | `toolbar`          | barras del escenario                 |
| 4    | `#131417` | `surface`          | panel: inspector, tira, cola         |
| 5    | `#17191C` | `modal`            | diálogo                              |
| 6    | `#1A1C20` | `surface-raised`   | tarjeta: paso, trabajo, preajuste    |
| 8    | `#22252A` | `field`            | campo editable                       |
| 9    | `#24272C` | `surface-hover`    | puntero; fondo de chip y de tecla    |
| 11   | `#2B2E34` | `surface-active`   | pulsado; pista del `Meter`           |
| 12   | `#33373E` | `surface-selected` | elegido                              |

- El escenario (`stage`) es `#000` y solo existe con vídeo encima.
- Claro y alto contraste se derivan aparte (`semantic.css`, `semantic-contrast.css`), nunca
  invirtiendo el oscuro. En claro el marco es gris suave y los paneles casi blancos.
- Dos capas que se tocan nunca comparten paso.

## Acento y estados

- **Acento azul** (`accent-solid`, `accent-strong`, `accent-soft`): botón primario, interruptor
  encendido, trabajo en curso (`Meter` y `StatusPill` `running`, píldora de la titlebar) y foco.
  Menos del 5 % de los píxeles.
- **Estado**: `success` terminado, `warning` preparando o aviso, `danger` fallido. Cada uno con su
  `-soft` para el fondo de la píldora. Nunca solo color: va con palabra o icono.
- **Selección y puntero en gris**: `surface-hover`, `surface-active`, `surface-selected`,
  `hairline-selected`. Una tarjeta elegida sube de fondo y de borde, no se pinta de azul.

## Contraste

| Qué                                     | Estándar | Alto contraste |
| --------------------------------------- | -------- | -------------- |
| Texto normal                            | 4.5:1    | 7:1            |
| Texto ≥ 18 px o ≥ 14 px seminegrita     | 3:1      | 4.5:1          |
| Foco, icono con sentido, borde de control | 3:1    | 4.5:1          |

- Hover, elegido y foco llevan **más** contraste que el reposo.
- `packages/ui/tests/styles/contrast-themes.test.ts` mide los pares de los cuatro temas: un token
  nuevo de texto o borde entra en ese test.

## Bordes y sombras

- 1 px siempre (`--hairline`): `border-hairline` divisor, `border-hairline-strong` borde de
  control secundario, `border-hairline-selected` tarjeta elegida. Nunca 2 px ni cambio de grosor
  al enfocar.
- Sombra solo en lo que flota: `shadow-float` (menú, lista, popover), `shadow-modal` (diálogo),
  `shadow-thumb` (asa del corte de *Comparar* y del deslizador). Paneles y tarjetas, sin sombra.

## Radios

| Token         | Cómoda | Compacta | Para                                         |
| ------------- | ------ | -------- | -------------------------------------------- |
| `rounded-xs`  | 4      | 3        | chip, tecla, miniatura                       |
| `rounded-sm`  | 6      | 4        | control, botón `sm`/`md`, fila               |
| `rounded-btn` | 8      | 5        | botón `lg`, grupo segmentado                 |
| `rounded-md`  | 10     | 6        | tarjeta: paso, trabajo, preajuste, entrada   |
| `rounded-lg`  | 14     | 10       | diálogo                                      |
| `rounded-xl`  | 16     | 12       | zona de soltar del primer uso                |
| `rounded-full`| —      | —        | píldora de estado, píldora de la titlebar, punto, interruptor, contador |

- **Concéntrico**: el hijo pegado al borde de su padre lleva el radio de un escalón menos.
- Píldora (`rounded-full`) solo en estado y en lo diminuto; nunca en un botón de acción ni en
  una tarjeta.

## Tipografía

- **Inter Variable** en toda la interfaz (`font-sans`); pesos 400 cuerpo, 500 énfasis, 600
  títulos (`font-body`, `font-emphasis`, `font-heading`).
- **Mono** (`font-mono`, JetBrains Mono con Cascadia Mono de respaldo) en toda cifra, siempre con
  `tabular-nums`: fps, tiempos, ETA, %, fotogramas, tamaños, timecode, resoluciones, chips de
  cambio.
- Escala (`scales.css`): 10 tecla · 11 etiquetas, píldoras, chips · 12 ayuda, datos, líneas
  secundarias · 13 cuerpo, nombres de paso · 14 títulos de panel · 16 títulos de vista · 22
  títulos de diálogo y de vacío · 28 cifra del trabajo elegido.
- Una línea por control y por banda: recorte con `…`. Espacio indivisible entre número y unidad.

## Iconos

- lucide, monocromo, trazo 1.5, 11–16 px. En un `IconTile` cuando distingue clases de cosa (pasos,
  preajustes).
- Color por token: `secondary` en reposo, `primary` al apuntar; color de estado solo cuando el
  icono **es** el estado. Decorativo → `aria-hidden="true"`.

## Movimiento

- Color y fondo: 100–150 ms, lineal. Superposiciones: opacidad y escala desde 0.96, 150–200 ms.
- Acciones por teclado o repetidas: sin animación. Nunca `transition: all`, nunca > 300 ms.
- `prefers-reduced-motion: reduce` quita escala y desplazamiento; el progreso sigue moviéndose.
