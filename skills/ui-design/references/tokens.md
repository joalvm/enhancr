# Tokens

Capas, nombres, escalas, densidad y temas.

## Capas

| Capa       | Contiene                                  | Ejemplo                                           | La usa                 |
| ---------- | ----------------------------------------- | ------------------------------------------------- | ---------------------- |
| Primitiva  | valores crudos: rampas 12 pasos, escalas  | `--primitive-neutral-dark-2`, `--primitive-blue-9`| solo la capa semántica |
| Semántica  | propósito visual                          | `--surface-panel`, `--text-secondary`, `--border-subtle` | los componentes |
| Escala     | alturas, espacios, radios, sombras, tiempo| `--height-control`, `--radius-panel`, `--gap-controls`   | `@theme inline` y CSS |

- Los componentes consumen **solo utilidades semánticas** (`bg-surface-panel`, `text-secondary`,
  `border-subtle`). Prohibido hex, `rgb()`, `oklch()` o `var(--primitive-*)` en un componente.
- El tema cambia únicamente en la capa semántica (`semantic.css`, `semantic-dark.css`,
  `semantic-contrast.css`).
- La densidad cambia únicamente en la capa de escalas (`scales.css` bajo
  `[data-density="compact"]`).
- Las primitivas no conocen temas ni densidad.
- Nombres por propósito, **nunca** con el nombre del proyecto como prefijo.

## Nombres semánticos

`propiedad-rol-variante-estado`:

| Familia    | Roles                                                                        |
| ---------- | ---------------------------------------------------------------------------- |
| superficie | `stage`, `frame`, `panel`, `raised`, `well`, `overlay`, `dialog`, `control`, `control-hover`, `control-active`, `selected`, `veil-hover`, `veil-active` |
| texto      | `primary`, `secondary`, `tertiary`, `disabled`, `on-accent`, `accent`        |
| borde      | `subtle`, `default`, `strong`, `focus`                                       |
| acento     | `solid`, `solid-hover`, `soft`, `text`                                       |
| estado     | `success`, `warning`, `danger`, `info` (cada uno con texto, fondo suave y borde) |
| otros      | `scrim`, `shadow-float`, `shadow-modal`, `focus-ring`, `focus-ring-width`    |

## Puente Tailwind v4 (`@theme inline`)

- Resetear escalas por defecto (`--color-*: initial;`) cuando se exponen colores semánticos
  para impedir que aparezcan colores arbitrarios (`bg-zinc-900`, `text-blue-400`) en JSX.
- Mapear cada token semántico y de escala a su clase de utilidad (`--color-surface-panel`,
  `--spacing-control`, `--radius-panel`, `--height-control`).

## Temas y anti-FOUC

- Cuatro temas: `dark`, `light`, `dark-contrast`, `light-contrast`, más modo `system` con
  selección de tema de día y de noche.
- Fallback previo a la hidratación con `@media (prefers-color-scheme: light)` / `dark` sobre
  `:root:not([data-theme])`, más `data-theme` aplicado en `useLayoutEffect` antes del primer
  pintado.
- Sincronizar el proceso nativo de escritorio (`nativeTheme.themeSource` y color de fondo de la
  ventana al crearla) con la preferencia guardada para eliminar pantallazos al arrancar.
- Respetar `prefers-reduced-motion` y `prefers-contrast`.
- Todo par texto/superficie y borde/superficie se comprueba en tests automáticos de contraste
  para los cuatro temas.
