---
name: ui-design
description: Estándar visual de enhancr — tema grafito, un solo acento, cifras en mono, superficies con escalón de tono, radios y alturas por token, bandas de una línea, foco interior, piezas del rediseño (tarjeta de paso, chip de cambio, píldora de estado, Meter, comparar) y pantallas de docs/DESIGN.md. Usar al crear, cambiar o revisar cualquier cosa visible, un componente, un token, un tema, una pantalla o una interacción.
---

# UI design

enhancr es una herramienta de escritorio que se usa horas seguidas: un **marco** grafito quieto,
el vídeo en un escenario negro, el trabajo en **superficies** que suben un escalón de tono cada
una, estados en gris, un solo acento azul y cifras en mono.

Qué pantallas hay y cómo se comportan: [`docs/DESIGN.md`](../../docs/DESIGN.md) (fuente: los
boards *Main*, *Cola*, *PrimerUso* y *Sistema* del artifact de diseño). Cómo se escribe el archivo
del componente: `react-components`. Aquí: cómo se ve, cómo se arma y cómo se usa.

## Pasos

1. **Ubicar la pantalla** en `docs/DESIGN.md` → *Pantallas*: zona (titlebar, escenario, tira de
   la cola, inspector, cola a pantalla completa, primer uso) y qué dato muestra. Cada dato vive en
   un solo sitio: si ya se ve en otra zona, no se repite.
2. **Armar con primitivas de `@enhancr/ui`** ([components.md](references/components.md) →
   *Piezas*). Falta una → se añade al paquete, con su `data-part` y sus tokens.
3. **Cada valor sale de un token** ([tokens.md](references/tokens.md)): color semántico, altura,
   radio, texto. Cero hex, cero `[…]`, cero `style`. `pnpm design` lo vigila.
4. **Revisar con la app abierta** (`pnpm dev`) contra el board: en oscuro y en claro, y en
   compacta si la pieza cambia de alto. Cada casilla de *Antes de cerrar* marcada.

## Principios

1. **Escalón de tono, nunca dos capas del mismo color.** Marco → panel → tarjeta → control suben
   un paso de la rampa grafito; la hairline separa solo regiones del mismo tono.
2. **El vídeo gana; el cromo cede.** Escenario `#000` solo con vídeo; títulos y cifras del trabajo
   en `primary`, el resto en `secondary`, `muted` o `faint`.
3. **Estados en gris.** Puntero (`surface-hover`), pulsado (`surface-active`) y elegido
   (`surface-selected` / `hairline-selected`) son pasos neutros.
4. **Un solo acento.** Azul en: botón primario (uno por vista), interruptor encendido, trabajo en
   curso (`Meter` y `StatusPill` `running`) y foco. Verde, ámbar y rojo dicen el estado de un
   resultado, siempre con palabra al lado.
5. **Cifras en mono.** Todo readout (fps, tiempo, ETA, %, fotogramas, tamaño, timecode, `480p →
   960p`) va en `font-mono tabular-nums`, formateado con `Intl` en el idioma activo.
6. **Lenguaje llano, lo técnico plegado.** Cada paso se nombra por lo que le pasa al vídeo; códec,
   calidad y bloques viven bajo *Avanzado* o *Formato y códec ›*.
7. **El teclado es el camino.** Todo se opera sin ratón; el foco se ve y vive dentro de la caja.
8. **Superficies sólidas.** Sin vidrio, desenfoque, gradientes ni sombra en lo que no flota.

## Decisiones rápidas

| Pregunta                   | Respuesta                                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ¿Dónde va un contenido?    | En su zona de `docs/DESIGN.md`, sobre su superficie. Nunca tarjeta dentro de tarjeta.                               |
| ¿Qué separa dos zonas?     | Escalón de tono; `border-hairline` solo entre regiones del mismo tono o como divisor.                              |
| ¿Radio?                    | `rounded-xs` chip, tecla, miniatura · `rounded-sm` control · `rounded-btn` botón grande, segmentado · `rounded-md` tarjeta · `rounded-lg` diálogo · `rounded-xl` zona de soltar · `rounded-full` píldora, punto, interruptor |
| ¿Altura?                   | `h-control` 32 · `h-control-sm` 28 · `h-control-lg` 36 · titlebar 44 · tira de cola 48 · cabecera de panel 52      |
| ¿Texto?                    | Inter Variable. 13 cuerpo · 12 ayuda y datos · 11 etiquetas, píldoras, chips · 14 títulos de panel · 16 títulos de vista · 22 diálogo y vacío · 28 cifra del trabajo |
| ¿Una cifra?                | `font-mono tabular-nums`; velocidad con 1 decimal, cadencia hasta 3, tamaño con la coma del idioma.               |
| ¿Estado de un trabajo?     | `StatusPill` (palabra + color) en tarjeta y detalle; `Meter` del mismo tono; `StatusDot` donde no cabe palabra.    |
| ¿Qué cambia un paso?       | `Chip` `figure` con el antes y el después (`480p → 960p`); `word` para lo que no es cifra.                         |
| ¿Sombra?                   | Solo lo que flota: `shadow-float` (menú, lista, popover), `shadow-modal` (diálogo).                              |
| ¿Confirmar?                | Solo lo irreversible, en diálogo de alerta sin icono. Lo reversible se hace directo.                             |
| ¿Avisar de un error?       | Texto del namespace `errors` por su código, en el sitio del trabajo; el detalle crudo en `title`.                 |

## Referencias

Cargar la del área que se toca; cada una es completa en lo suyo.

| Archivo                                     | Cubre                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| [visual.md](references/visual.md)           | rampa grafito, superficies, acento, contraste, bordes, sombras, radios, tipografía |
| [layout.md](references/layout.md)           | marco de enhancr, bandas, inspector con *Salida* fija, cola, densidad, encoger     |
| [components.md](references/components.md)   | capas, piezas del rediseño, variantes, estados, foco, marcado, teclado             |
| [interaction.md](references/interaction.md) | superposiciones, vista previa y comparar, cola, avisos, errores, formatos          |
| [tokens.md](references/tokens.md)           | nombres reales de tokens y utilidades, escalas, densidad, temas                    |

## Señales de pantalla mal hecha

- Dos capas contiguas con el mismo fondo; tarjeta dentro de tarjeta.
- Acento en una selección, una fila elegida, un icono decorativo o un segundo botón primario.
- Una cifra en Inter o sin `tabular-nums`; `23.976` con punto en español; `18,348 fps`.
- Un dato repetido en dos zonas (la misma ETA en la tira y en el inspector).
- *Salida* o el botón principal que se van con el scroll del inspector.
- Foco con `outline` exterior o borde que cambia de grosor.
- Cromo que envuelve a dos líneas: titlebar, cabeceras, tira de la cola, botones, píldoras.
- Hex, valor arbitrario `[…]` o `style` en un componente.
- Animación de más de 200 ms o en una acción que se repite cien veces al día.

## Antes de cerrar

- [ ] La pantalla cuadra con su board y con `docs/DESIGN.md`; si cambió la conducta, el doc
      también.
- [ ] Cada valor sale de un token; `pnpm design` en verde.
- [ ] Acento solo en primario, encendido, en curso y foco; estados en gris.
- [ ] Toda cifra en mono, tabular y formateada con el idioma.
- [ ] Bandas de una línea con altura por token; texto largo recortado con `…`.
- [ ] Revisado en oscuro y claro (y alto contraste si toca color); compacta si toca alturas.
- [ ] Todo operable con teclado; foco dentro de la caja; el foco vuelve al cerrar una capa.
