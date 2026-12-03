# Visual

Color, contraste, superficies, bordes, sombras, radio, tipografía, iconos y movimiento.

## Color

- **Rampas de 12 pasos por tono**, definidas de antemano; nunca aclarar u oscurecer al vuelo.
  Uso de cada paso:

    | Paso | Uso                               | Paso | Uso                       |
    | ---- | --------------------------------- | ---- | ------------------------- |
    | 1    | superficie alta claro / fondo hondo oscuro | 7 | borde interactivo      |
    | 2    | marco en claro / panel en oscuro  | 8    | borde fuerte, foco        |
    | 3    | relleno de control en reposo      | 9    | relleno sólido del acento |
    | 4    | control al apuntar                | 10   | hover del sólido          |
    | 5    | control pulsado o abierto         | 11   | texto secundario          |
    | 6    | borde no interactivo (hairline)   | 12   | texto principal           |

- **Neutros limpios.** Un gris consistente para todas las superficies; cambia solo la
  luminosidad. Hover y activo usan velos neutros semitransparentes (`--surface-veil-hover`,
  `--surface-veil-active`) derivados para cada tema (oscuros en claro, claros en oscuro).
- **Acento escaso**: acción primaria, estado encendido (casilla, interruptor), marca y foco.
  Menos del 5 % de los píxeles. Nunca en selección de fila ni decorativo.
- **Semánticos** (peligro, aviso, éxito, info) significan estado de un resultado y nada más.
  Nunca solo color: icono o texto acompañan.
- **Claro y oscuro se derivan aparte, nunca se invierten.** En oscuro el escenario y el marco
  son lo más hondo y cada capa sube en luminosidad; en claro el marco es gris suave, los
  paneles son blancos o casi blancos y las superficies hundidas (`well`) bajan un paso. Dos
  capas contiguas nunca comparten valor.

## Contraste

| Qué                                       | Estándar | Alto contraste |
| ----------------------------------------- | -------- | -------------- |
| Texto normal y marcador de posición       | 4.5:1    | 7:1            |
| Texto ≥ 18 px o ≥ 14 px seminegrita       | 3:1      | 4.5:1          |
| Línea de foco, icono con sentido          | 3:1      | 4.5:1          |
| Borde que identifica un control           | 3:1      | 4.5:1          |
| Panel sobre marco / grupo sobre panel     | visible  | visible + borde|

- Hover, seleccionado, activo y foco llevan **más** contraste que el reposo, nunca menos.
- Todos los temas se miden automáticamente en tests unitarios de contraste.

## Superficies

| Capa      | Es                                           | Separa por             |
| --------- | -------------------------------------------- | ---------------------- |
| Escenario | lienzo del medio (vídeo): negro puro `#000`  | siempre neutro oscuro  |
| Marco     | fondo de la ventana y huecos                 | tono más hondo         |
| Panel     | inspector, barra de título, cajón de cola    | salto de tono / hairline|
| Grupo     | bloque de ajustes o tarjeta dentro de panel  | escalón de tono sólido |
| Control   | campo, desplegable, botón secundario         | relleno de control     |
| Pozo      | campo editable o pista hundida (`well`)      | paso más hondo         |
| Flotante  | menú, desplegable, popover, diálogo, aviso   | tono + borde + sombra  |

- **Sólidas.** Ninguna superficie estructural usa desenfoque ni vidrio.

## Bordes

- Bordes de 1 px (`hairline`). Nunca 2 px ni cambio de grosor al enfocar.
- En alto contraste los bordes suben de intensidad para alcanzar 4.5:1 y el anillo de foco
  pasa a 2 px interiores.

## Sombras

- **Solo lo que flota**: `--shadow-float` (desplegables, menús, popovers) y `--shadow-modal`
  (diálogos). Anillo fino + capas suaves con un solo foco de luz. Paneles y tarjetas nunca
  llevan sombra. Las sombras no se animan.

## Radio

Escalera corta, por tamaño de superficie:

| Superficie                                    | Radio   |
| --------------------------------------------- | ------- |
| Barras pegadas al borde; paneles en compacta  | 0       |
| Elementos pequeños: insignia, chip, casilla   | 2–4     |
| Controles, botones, campos, filas             | 6       |
| Grupos, tarjetas, desplegables, menús         | 8–10    |
| Diálogo, aviso flotante                       | 12      |
| Punto de estado, interruptor, contador        | redondo |

- **Concéntrico**: radio interior = radio exterior − (relleno + borde), nunca negativo.
- Píldora solo en lo diminuto (interruptor, punto, contador). Nunca en botones ni tarjetas.

## Tipografía

- **Una familia** (`Inter Variable`) para toda la interfaz. Monoespaciada solo para código o
  rutas técnicas cuando aporta lectura.
- Escala compacta de herramienta: 11 / 12 / 13 / 14 / 15 / 16 px.
- Cifras tabulares (`tabular-nums`) en todo readout que cambia: fps, ETA, porcentajes, frames,
  tamaños, tiempos.
- Una línea por control: truncado con `…` (un carácter, no tres puntos). Espacio indivisible
  entre número y unidad.

## Iconos

- Un solo juego monocromo con trazo uniforme (`1.5`), tamaños 12 / 14 / 16 px.
- Color desde tokens: secundario en reposo, principal al apuntar. Color de estado solo cuando
  el icono **es** el estado.
- Icono decorativo dentro de un control siempre `aria-hidden="true"`.

## Movimiento

- Acciones de alta frecuencia o por teclado: sin animación.
- Hover y cambios de color: 100–150 ms.
- Superposiciones (menú, popover, diálogo): opacidad y escala sutil desde 0.96 (150–200 ms al
  entrar, más rápido al salir). Nunca `transition: all`, nunca > 300 ms.
- Con `prefers-reduced-motion: reduce` se eliminan escala y desplazamiento; indicadores de
  progreso siguen activos porque informan estado.
