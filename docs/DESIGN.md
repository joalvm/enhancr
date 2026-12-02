# Diseño

Referencias: la escuela "Linear" (dark-first, tipografía precisa, una sola acentuación,
superficies planas separadas por hairlines) y densidad de herramientas pro (Topaz,
DaVinci). Anti-slop explícito: nada de gradientes decorativos, glassmorphism, emojis,
purple-gradient ni esquinas gigantes.

Es una app, no una web ni un dashboard: una ventana, un lugar de trabajo donde el
usuario maneja todo, y lo demás al servicio de ese lugar.

## Tokens — tres capas (`styles/tokens.css`)

```
Primitive (--neutral-950…, --accent-500…, --font-sans…)
   ↓ purpose mapping
Semantic (--canvas, --surface, --surface-raised, --border, --text-primary, --accent…)
   ↓ Tailwind mapping (@theme inline en app.css)
Utility (bg-surface, bg-surface-raised, text-secondary, border-hairline…)
```

- Los componentes **solo** consumen capa semántica; prohibido hex o `var(--neutral-*)`
  en un componente.
- Dark es el default. Un tema light es un re-mapeo de la capa semántica, nunca de la
  primitiva.
- Geometría que depende del entorno se resuelve en CSS, nunca con `style` en línea.

## Sistema visual

| Decisión      | Valor                                                     |
| ------------- | --------------------------------------------------------- |
| Fondo         | escenario `#000`, canvas `#0d0e11`, panel `#15171b`, diálogo `#1b1e23` |
| Acento        | azul `#4e8fff` — uno solo, reserva para acciones y estado activo; el botón primario usa `#2f6fed` para que su texto blanco cumpla AA |
| Estado        | success verde, warning ámbar, danger rojo — solo en contexto |
| Tipografía    | Inter Variable; 450 cuerpo, 510 énfasis, 590 títulos       |
| Escala        | 11/12/13/14/15px — densidad de herramienta, no de landing  |
| Números       | `tabular-nums` en todo readout (fps, ETA, %, frames)       |
| Radios        | 6px controles, 8px tarjetas y listas, 12px superficie grande |
| Espaciado     | grid 4px; controles de 32px de alto (28px los pequeños)    |
| Iconos        | lucide 11-16px, stroke 1.5, siempre monocromo              |
| Movimiento    | transiciones 100ms lineales en color; sin bounce ni zoom    |

## Capas y elevación

Cada paso alejado del suelo de la ventana es visiblemente más claro. Nada se apoya
sobre su mismo color.

1. **Escenario** `#000` — el vídeo. Bajo todo.
2. **Lienzo** `#0d0e11` — el vacío alrededor del visor.
3. **Panel** `#15171b` — inspector, barra de título, cola. Color fijo.
4. **Diálogo** `#1b1e23` — sobre un scrim negro al 60 %, con `--shadow-modal`.

Dentro de un panel lo que sube es luz relativa (blanco encima de lo que haya debajo),
así un paso arriba significa lo mismo en cualquier nivel:

| Relativo                    | Uso                                                     |
| --------------------------- | ------------------------------------------------------- |
| `--surface-raised` (7 %)    | grupo de ajustes de un paso, botón normal               |
| `--surface-hover` (9 %)     | el puntero encima                                       |
| `--surface-active` (13 %)   | opción con foco dentro de una lista                     |
| `--overlay` (13 %)          | lista flotante (Select, Menu)                           |
| `--well` (negro 30 %)       | campo donde se escribe o se elige: baja, como un pozo    |

- Sombras solo para lo que flota: `--shadow-float` (listas) y `--shadow-modal`
  (diálogos). Nada más lleva sombra.
- Hairlines: 7 % entre regiones del mismo nivel, 12 % en listas y diálogos, 14 % en
  el borde de un control.

## Listas flotantes (Select, Menu)

- Un `<div popover="manual">` en la top layer, anclado por CSS al botón que lo abre
  (`anchor-name` / `position-anchor`): sigue al botón al hacer scroll, se voltea cerca
  del borde de la ventana y ningún contenedor lo recorta.
- Tan ancha como su botón (mínimo 200px). Cada opción lleva su nombre y debajo una
  frase que dice qué hace; la elegida lleva un check.
- Teclado: flechas, Inicio y Fin, Escape (cierra y devuelve el foco al botón), Tab
  (cierra), escribir para saltar a una opción. Un clic fuera o perder el foco de la
  ventana la cierra. Solo una abierta a la vez.
- Las que cuelgan del Result abren hacia arriba: hacia abajo taparían el botón
  principal.

## Lenguaje

La app la usa gente que no restauró un vídeo en su vida.

- Todo texto vive en `app/messages.ts`; un componente no lleva palabras propias.
- Cada cosa se nombra por lo que le pasa al vídeo: *Clean up picture*,
  *Increase resolution*, *Smooth motion*, *Remove noise*, *Result* — nunca por su
  nombre interno.
- Cada opción dice debajo para qué sirve, en una frase corta. Lo que no se puede
  explicar no se enseña.
- Lo técnico (códec, calidad, umbrales, semilla) se pliega bajo **Advanced**. Lo
  básico está siempre a la vista.

## Reglas duras

1. Un acento. Si algo más pide color, es estado (verde/ámbar/rojo), no acento.
2. El foco es visible siempre (`--focus-ring`), teclado primero.
3. El progreso es la barra fina `Meter` (2px) con el color de su estado, nunca barras
   gordas.
4. Estado vacío = icono en caja hairline + título + una frase. Sin ilustraciones.
5. Layout: barra de título 36px (frameless, custom) y debajo la zona de trabajo — la
   columna del escenario (visor + cola: cajón desplegable y barra de 34px) y el
   inspector de 372px a la derecha. Sin sidebar, sin barra de estado.
6. **El Result se queda abajo siempre.** El inspector es, de arriba a abajo: cabecera,
   cadena con scroll (vídeo → pasos → *Add enhancement*), Result fijo y línea de
   envío. El Result nunca pasa del 62 % del panel.
7. La app es agnóstica al vídeo: cualquier formato, tamaño, orientación o fps. Nada
   presupone 16:9 ni una resolución.

## Accesibilidad

- `aria-label` en todo control sin texto visible.
- `role="switch"` con `aria-checked` en los toggles; `role="option"` y `menuitem` con
  `aria-selected` en las listas; `aria-expanded` en el botón que abre algo.
- Contraste: texto secundario y de ayuda a 4.5:1 o más, sobre el panel y sobre un
  grupo elevado, a 12-13px.
