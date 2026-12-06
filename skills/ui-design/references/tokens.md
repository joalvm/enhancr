# Tokens

Capas, nombres reales, escalas, densidad y temas. Archivos en `packages/ui/src/styles/`.

## Capas

| Capa      | Archivo                                                   | Contiene                                   | La usa                 |
| --------- | --------------------------------------------------------- | ------------------------------------------ | ---------------------- |
| Primitiva | `primitives.css`                                          | rampas (`--primitive-neutral-dark-1…14`, `--primitive-blue-dark-*`) | solo la capa semántica |
| Semántica | `semantic.css`, `semantic-dark.css`, `semantic-contrast.css` | propósito: `--canvas`, `--surface`, `--text-primary`… | `@theme inline`  |
| Escala    | `scales.css`                                              | texto, pesos, radios, alturas, anchos      | `@theme inline`        |
| Utilidad  | `index.css` (`@theme inline`)                             | `bg-surface`, `text-secondary`, `h-control`… | los componentes      |

- Los componentes usan **solo utilidades**. Hex, `rgb()`, `oklch()`, `var(--primitive-*)`,
  valores arbitrarios `[…]` y `style` quedan fuera; `pnpm design` lo comprueba.
- `@theme inline` resetea las escalas de Tailwind (`--color-*: initial`): `bg-zinc-900` no existe.
- El tema cambia solo la capa semántica; la densidad, solo `scales.css`.
- Un estilo que una utilidad no alcanza (pista del `Meter`, asa de `Compare`) va en `index.css`
  bajo `[data-part="…"]` y con tokens.

## Nombres

| Familia     | Utilidades                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------- |
| Superficie  | `bg-stage`, `bg-canvas`, `bg-backdrop`, `bg-toolbar`, `bg-surface`, `bg-modal`, `bg-surface-raised`, `bg-field`, `bg-well`, `bg-overlay`, `bg-surface-hover`, `bg-surface-active`, `bg-surface-selected`, `bg-scrim` |
| Texto       | `text-primary`, `text-secondary`, `text-muted`, `text-faint`, `text-disabled`                      |
| Borde       | `border-hairline`, `border-divider`, `border-hairline-strong`, `border-hairline-selected`, `border-control`; `hairline-l` y compañía para un solo lado |
| Acento      | `accent`, `accent-hover`, `accent-strong`, `accent-solid`, `accent-solid-hover`, `accent-foreground`, `accent-subtle`, `accent-soft` |
| Estado      | `success`, `success-soft`, `warning`, `warning-soft`, `danger`, `danger-solid`, `danger-soft` |
| Progreso    | `track`, `track-strong`                                                                     |
| Asa         | `handle`, `handle-foreground`                                                               |
| Etiqueta    | `label` (fondo de la píldora sobre la imagen), `label-foreground`, `label-muted`               |
| Sombra      | `shadow-float`, `shadow-modal`, `shadow-thumb`                                              |
| Radio       | `rounded-xs`, `rounded-sm`, `rounded-btn`, `rounded-md`, `rounded-lg`, `rounded-xl`         |
| Texto       | `text-3xs` 10 · `text-2xs` 11 · `text-xs` 12 · `text-sm` 13 · `text-md` 14 · `text-lg` 16 · `text-xl` 22 · `text-2xl` 28 |
| Familia     | `font-sans`, `font-mono`; pesos `font-body` 400, `font-emphasis` 500, `font-heading` 600    |
| Alto, ancho | `h-control`, `h-control-sm`, `h-control-lg`, `h-titlebar`, `h-toolbar`, `h-viewhead`, `h-panelhead`, `h-transport`, `h-queuebar`, `basis-inspector`, `max-w-inspector-max` |

Un token nuevo: nombre por propósito (nunca con `enhancr` delante), valor en los cuatro temas o en
las dos densidades, mapeo en `@theme inline` y, si es texto o borde, su par en el test de
contraste. Lo que se escribe sobre un fondo que no cambia con el tema —la píldora de la etiqueta
sobre la imagen— lleva su propio texto: el del tema no se puede leer encima en claro.

## Temas y densidad

- Temas `dark` (grafito, por defecto), `light`, `dark-contrast`, `light-contrast`, más `system`
  con tema de día y de noche. `data-theme` y `data-density` en `<html>`.
- Sin parpadeo al arrancar: `packages/prefs` fija los atributos antes del primer pintado y
  `apps/desktop/src/main/window/appearance.ts` sincroniza `nativeTheme` y el color de fondo de la
  ventana.
- Se respetan `prefers-reduced-motion` y `prefers-contrast`.
