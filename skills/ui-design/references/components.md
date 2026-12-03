# Components

Capas, variantes, estados, foco, marcado, roles, teclado y tablas. Cómo se escribe el archivo
vive en `react-components`.

## Capas

| Capa      | Es                                                 | Sabe de dominio | Ejemplos                                    |
| --------- | -------------------------------------------------- | --------------- | ------------------------------------------- |
| Primitiva | control o forma tematizado, con teclado y ARIA     | no              | `Button`, `Select`, `Switch`, `Dialog`      |
| Cromo     | marco de ventana y navegación global               | no              | `TitleBar`, `WindowControls`                |
| Compuesto | primitivas montadas para una tarea                 | sí              | paso de cadena, fila de cola, visor         |
| Pantalla  | compuestos ensamblados en la vista                 | sí              | `Workspace`, `SettingsDialog`               |

- Una capa importa solo de las superiores en la tabla. Una primitiva nunca conoce un dominio.
- Extraer en el segundo uso real.
- **Composición en árbol**: contenedor + partes hijas; ninguna prop aparte de `children` recibe
  JSX, componentes ni render props.
- Ningún control nativo de formulario (`<button>`, `<input>`, `<select>`, `<textarea>`) fuera
  de las primitivas UI.

## Variantes

Ejes pocos y ortogonales (gestionados con `cva` cuando hay varios ejes, o `Record<Variant, string>`
si hay uno solo):

| Eje     | Valores                                                      |
| ------- | ------------------------------------------------------------ |
| Énfasis | sólido (primaria), relleno (secundaria), fantasma (resto)    |
| Tamaño  | 2–3 escalones de la escalera de alturas                      |
| Tono    | neutro, acento; peligro solo en acción destructiva confirmada|

- Una sola acción sólida primaria por vista, en el acento.
- Ajustes: etiqueta y ayuda a la izquierda, control a la derecha; activar/desactivar usa
  interruptor (`Switch`), nunca casilla suelta.

## Estados

Todo control interactivo distingue todos sus estados en oscuro, claro y alto contraste:

- `reposo`, `hover` (velo neutro), `pulsado` / `abierto` (velo más fuerte), `foco visible`
  (anillo interior de 1 px en color de foco, 2 px en alto contraste), `seleccionado` (tono
  neutro opaco), `encendido` (acento), `deshabilitado` (texto apagado ≥ 3:1, explica motivo),
  `cargando` (mantiene etiqueta) y `error` (color semántico de error, texto o icono).
- Precedencia: deshabilitado > cargando > pulsado > foco > hover > reposo.

## Foco

- **El foco vive dentro de la caja.** Solo con `:focus-visible`: anillo interior de 1 px
  (`box-shadow: inset 0 0 0 var(--focus-ring-width) var(--focus-ring)`) o recoloreo del borde
  existente. Nunca `outline` exterior ni cambio de grosor de borde que mueva el layout.
- Definido una vez en la hoja base del tema; los componentes no inventan focos distintos.
- Contraste mínimo 3:1 contra su superficie (4.5:1 en alto contraste).

## Marcado

- Cero `div` sin atributos ni cajas que solo envuelven para empujar con margen.
- **Máximo tres niveles de caja** dentro de un componente; el cuarto pide extraer componente.
- Cada raíz lleva `data-part="kebab-case"` nombrando el rol real (nunca `wrapper` ni
  `container`). Prohibido `data-testid`.
- Landmarks (`header`, `main`, `aside`, `footer`) una sola vez en el cromo. `section` solo con
  encabezado visible enlazado por `aria-labelledby`.
- Prohibido `<div onClick>` o `<span onClick>`: todo elemento clickable es un control con
  teclado.

## Roles y teclado

Un rol ARIA es una promesa de teclado: se implementa completo o no se escribe.

- `listbox`/`option`: `aria-selected`, flechas, Inicio/Fin, Enter, Escape.
- `menu`/`menuitem`: flechas, Escape devuelve foco al disparador.
- `switch`: `role="switch"` + `aria-checked`, Space/Enter.
- `dialog`: foco atrapado, Escape cierra y devuelve el foco, nombre por título.
- `status`/`log`: anuncia sin robar foco.
- Todo nombre accesible sale de los mensajes traducidos (nunca strings literales).
- Prohibido `title` nativo cuando existe tooltip o descripción accesible propia.
