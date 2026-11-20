# Diseño

Referencias: la escuela "Linear" (dark-first, tipografía precisa, una sola acentuación,
superficies planas separadas por hairlines) y densidad de herramientas pro (Topaz,
DaVinci). Anti-slop explícito: nada de gradientes decorativos, glassmorphism, emojis,
purple-gradient ni esquinas gigantes.

## Tokens — tres capas (`styles/tokens.css`)

```
Primitive (--neutral-950…, --accent-500…, --font-sans…)
   ↓ purpose mapping
Semantic (--bg, --surface, --border, --text-primary, --accent…)
   ↓ Tailwind mapping (@theme inline en app.css)
Utility (bg-surface, text-secondary, border-hairline…)
```

- Los componentes **solo** consumen capa semántica; prohibido hex o `var(--neutral-*)`
  en un componente.
- Dark es el default. Un tema light es un re-mapeo de la capa semántica, nunca de la
  primitiva.

## Sistema visual

| Decisión      | Valor                                                     |
| ------------- | --------------------------------------------------------- |
| Fondo         | `#0e0f12` canvas, `#15171b` superficie, hairlines 6-11%   |
| Acento        | azul `#4e8fff` — uno solo, reserva para acciones e estado activo |
| Estado        | success verde, warning ámbar, danger rojo — solo en contexto |
| Tipografía    | Inter Variable; 450 cuerpo, 510 énfasis, 590 títulos       |
| Escala        | 11/12/13/14/18px — densidad de herramienta, no de landing  |
| Números       | `tabular-nums` en todo readout (fps, ETA, %, frames)       |
| Radios        | 6px controles, 8px tarjetas, 10px superficie grande        |
| Elevación     | cero sombras — separación por hairline de 1px              |
| Espaciado     | grid 4px; controles de 30px de alto                         |
| Iconos        | lucide 14-16px, stroke 1.5, siempre monocromo               |
| Movimiento    | transiciones 100ms lineales en color; sin bounce ni zoom    |

## Reglas duras

1. Un acento. Si algo más pide color, es estado (verde/ámbar/rojo), no acento.
2. El foco es visible siempre (`--focus-ring`), teclado primero.
3. El progreso usa la barra hairline (1px) del Status/JobCard, nunca barras gordas.
4. Estado vacío = icono en caja hairline + título + una frase. Sin ilustraciones.
5. Layout: sidebar 208px + main flexible + status bar 28px + titlebar 36px (custom,
   frameless). El cromo es del shell; las vistas no dibujan chrome.

## Accesibilidad

- `aria-label` en todo control sin texto visible.
- `role="switch"` con `aria-checked` en los toggles.
- Contraste: `--text-secondary` sobre `--surface` cumple AA a 13px.
