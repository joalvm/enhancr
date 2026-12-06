# Components

Capas, piezas del rediseño, variantes, estados, foco, marcado, roles y teclado. Cómo se escribe
el archivo vive en `react-components`.

## Capas

| Capa      | Es                                             | Sabe de dominio | Dónde                                         |
| --------- | ---------------------------------------------- | --------------- | --------------------------------------------- |
| Primitiva | control o forma tematizado, con teclado y ARIA | no              | `packages/ui/src/components/<grupo>/`         |
| Compuesto | primitivas montadas para una tarea             | sí              | `apps/desktop/src/renderer/features/<zona>/`  |
| Pantalla  | compuestos ensamblados en la vista             | sí              | `Workspace`, `QueueView`, `SettingsDialog`    |

- Una primitiva nunca conoce un dominio ni lee un store: todo entra por props.
- Controles nativos (`button`, `input`, `select`, `textarea`) solo dentro de `@enhancr/ui`.
- Extraer a primitiva en el segundo uso real.

## Piezas

Antes de dibujar algo, buscarlo aquí. Grupos de `packages/ui/src/components/`:

| Grupo      | Pieza              | Para                                                                                   |
| ---------- | ------------------ | -------------------------------------------------------------------------------------- |
| `button`   | `Button`           | `primary` (una por vista, acento) · `secondary` (relleno + borde) · `ghost`; `sm`/`md`/`lg`; `fill` |
|            | `IconButton`       | botón de solo glifo, con nombre accesible obligatorio                                  |
|            | `CardButton`       | `tile`: tarjeta que se pulsa entera (preajuste) · `plain`: la parte pulsable de una tarjeta con más controles (cabecera de paso) |
|            | `PillButton`       | estado redondo que abre lo que informa: la píldora de progreso de la cola en la titlebar |
|            | `DisclosureButton` | abre o cierra lo de debajo, con chevron que dice hacia dónde                           |
|            | `LinkButton`       | acción quieta con `›`: *Formato y códec ›*                                              |
|            | `CaptionButton`    | botones de ventana de la titlebar                                                      |
| `feedback` | `Chip`             | dato corto: `figure` en mono para el cambio (`480p → 960p`), `word` para lo que no es cifra |
|            | `StatusPill`       | dónde está un trabajo, en una palabra y un color: `running`, `preparing`, `waiting`, `done`, `error` |
|            | `Meter`            | progreso del color de su estado; peso `bar` (tira, tarjeta, píldora), `thick` (detalle del trabajo), `hairline` (por defecto) |
|            | `StatusDot`        | estado donde no cabe palabra                                                           |
|            | `CountBadge`, `Kbd`| contador redondo; tecla o atajo como se imprime                                        |
| `field`    | `Field`, `FieldGroup`, `SwitchField`, `ToggleRow` | un ajuste: nombre y ayuda a la izquierda, control a la derecha; encender/apagar es `Switch` |
|            | `SegmentedControl` | de dos a cuatro opciones a la vista (*Original · Comparar · Resultado*)                |
|            | `Slider`, `NumberInput`, `Seek`, `PathField` | rango, número, tramo de la línea de tiempo, carpeta resuelta       |
| `layout`   | `Advanced`         | lo técnico plegado bajo una palabra; sigue abierto mientras su paso esté en pantalla   |
|            | `IconTile`         | cuadro del glifo que distingue clases de cosa (pasos, preajustes, vacío)               |
| `media`    | `Video`, `Picture`, `PictureLabel` | la imagen sin controles propios, su zoom (`fit`, `1`, `2`) y la etiqueta de cada lado |
|            | `Compare`, `CompareOriginal` | dos imágenes cortadas por un asa arrastrable                                   |
|            | `Thumbnail`        | un fotograma pequeño (`media://…#t=`) para distinguir vídeos                           |
| `overlay`  | `Select`, `Menu`, `Dialog` | lista para elegir valor, lista de acciones, diálogo modal                        |

Reglas de las piezas del rediseño:

- **Píldora de la cola en la titlebar** (`PillButton`): `Meter` dentro; con `aria-pressed` la pista
  baja un escalón (`--track: var(--surface-raised)`) para seguir viéndose.
- **Chip de cambio**: solo en la cabecera de un paso encendido; dice entrada → salida del paso. Va
  al final de la línea del resumen, dentro del `CardButton`, nunca junto al nombre.
- **`StatusPill` + `Meter`** del mismo tono en cada tarjeta de trabajo; `waiting` es gris.
- **Una tarjeta elegida** sube a `surface-selected` y `border-hairline-selected`, nunca azul.

## Variantes

- Pocos ejes ortogonales: `cva` con dos o más, un mapa tipado con uno.
- Énfasis: `primary` / `secondary` / `ghost`. Tamaño: `sm` / `md` / `lg`. Tono de estado: los cinco
  de `StatusPill`.
- Un solo `primary` por vista: *Procesar ahora* en el inspector, *Elegir video* en el primer uso.

## Estados

Todo control distingue, en oscuro, claro y alto contraste: reposo, `hover` (`surface-hover`),
pulsado o abierto (`surface-active`), foco visible, elegido (`surface-selected`), encendido
(acento), deshabilitado (`text-disabled`, con el motivo en ayuda o `title`), cargando (mantiene la
etiqueta) y error (`danger`, con texto).

Precedencia: deshabilitado > cargando > pulsado > foco > hover > reposo.

## Foco

- Solo con `:focus-visible`, **dentro de la caja**: anillo interior de `--focus-ring-width` (2 px)
  en `--focus-ring`, definido una vez en la hoja base. Nunca `outline` exterior ni borde que
  cambie de grosor.
- Contraste 3:1 contra su superficie (4.5:1 en alto contraste).

## Marcado

- `data-part="kebab-case"` en cada raíz, con el rol real; los estilos del paquete agarran por él
  (`[data-part="pill-button"]`). Sin `data-testid`.
- Máximo tres niveles de caja dentro de un componente; el cuarto pide extraer.
- Landmarks una sola vez en el cromo; `section` solo con encabezado enlazado por
  `aria-labelledby`.
- Nada clicable que no sea un control con teclado: sin `<div onClick>`.

## Roles y teclado

Un rol ARIA es una promesa de teclado: completo o no se escribe.

- `listbox`/`option`: `aria-selected`, flechas, Inicio/Fin, Enter, Escape, salto al escribir.
- `menu`/`menuitem`: flechas, Escape devuelve el foco al disparador.
- `switch`: `role="switch"` + `aria-checked`, Espacio/Enter.
- `dialog`: foco atrapado, Escape cierra y devuelve el foco, nombre por título.
- Lo que se arrastra (tarjetas de la cola, pasos de la cadena) también se mueve desde su menú
  (*Subir*, *Mover al final*), operable con teclado.
- `status`/`log`: anuncia sin robar foco.
- Todo nombre accesible sale de `@i18n`, nunca de un literal.
