# Diseño

Sistema visual inspirado en herramientas de escritorio de precisión: superficies planas separadas
por hairlines, tipografía clara, un solo acento y alta densidad legible. Sin gradientes
decorativos, glassmorphism, emojis ni adornos de landing.

Es una app de escritorio, no un dashboard web: una ventana, un lugar de trabajo donde el usuario
maneja todo y el resto acompaña sin estorbar.

## Tokens — tres capas (`packages/ui/src/styles/`)

```
Primitive (primitives.css: escalas neutrales, acento, estados, tipografía)
   ↓ mapeo por propósito
Semantic (semantic.css, semantic-dark.css, semantic-contrast.css: --canvas, --surface, --text-primary…)
   ↓ utilidades Tailwind (@theme inline en packages/ui/src/styles/index.css)
Utility (bg-canvas, bg-surface, bg-surface-raised, text-secondary, border-hairline…)
```

- Los componentes **solo** consumen capa semántica; prohibido usar hex o tokens primitivos en un
  componente (verificado por `pnpm design`).
- Soporta 4 temas (`dark`, `light`, `dark-contrast`, `light-contrast`) + modo automático (sistema)
  y 2 densidades (`comfortable`, `compact`), aplicados sin parpadeo inicial (anti-FOUC desde
  `packages/prefs` y `apps/desktop/src/main/window/appearance.ts`).
- Los temas contrastados cumplen contraste AAA en texto y AA en controles (verificado por test en
  `packages/ui/tests/styles/contrast-themes.test.ts`).

## Sistema visual

| Decisión   | Valor                                                                               |
| ---------- | ----------------------------------------------------------------------------------- |
| Superficie | escenario `#000` (solo con vídeo), lienzo, panel, diálogo — escalón visible en todos los temas; oscuro en grafito neutro (`#0A0B0D` → `#EDEEF0`) |
| Acento     | azul único reservado para acciones primarias y estado activo                        |
| Estado     | verde (éxito), ámbar (aviso), rojo (error) — solo en contexto                       |
| Tipografía | Inter Variable; pesos 400 cuerpo, 500 énfasis, 600 títulos; mono (Cascadia) para cifras |
| Escala     | 11 / 12 / 13 / 14 / 16 / 22 px — densidad de herramienta; 22 solo para títulos de estado vacío |
| Números    | `font-mono` + `tabular-nums` en todo readout (fps, ETA, %, fotogramas, timecode)     |
| Radios     | 6 px controles, 10 px tarjetas y listas, 14 px diálogos                             |
| Espaciado  | grid de 4 px; altura de controles gobernada por variables de densidad (`scales.css`)|
| Iconos     | lucide 11–16 px, trazo 1.5, monocromos                                              |
| Movimiento | transiciones rápidas y lineales en color; sin bounce ni zoom                        |

## Listas flotantes (`Select`, `Menu`)

- `<div popover="manual">` en la top layer, anclado al disparador con CSS (`anchor-name` /
  `position-anchor`): acompaña al scroll, se voltea cerca del borde y ningún contenedor lo recorta.
- Cada opción muestra título y frase breve de ayuda; la activa lleva marca de verificación.
- Teclado completo: flechas, Inicio/Fin, Escape (cierra y devuelve foco), Tab y salto al escribir.
  Las listas que cuelgan de *Resultado* abren hacia arriba para no tapar el botón principal.

## Lenguaje e idiomas (`packages/i18n`)

La app está pensada para personas que nunca han restaurado un vídeo:

- Todos los textos viven en `packages/i18n/src/lang/{en,es}/*.json` (7 namespaces tipados en
  compilación con `i18next` + `react-i18next`), con paridad exacta entre inglés y español probada
  en tests.
- Cada paso se nombra por lo que le pasa al vídeo (*Limpiar imagen*, *Aumentar resolución*,
  *Suavizar movimiento*, *Resultado*), nunca por su nombre técnico interno.
- Cada ajuste tiene debajo una frase corta explicando qué hace. Los detalles técnicos (códec,
  calidad, tamaño de bloque, sensibilidad) se pliegan bajo **Avanzado**.
- Números, tasas de fotogramas, tamaños y horas se formatean con `Intl` usando el idioma activo.

## Reglas duras

1. Un solo acento. Cualquier otro color indica estado, no decoración.
2. Foco siempre visible (`--focus-ring`), operable por teclado.
3. Progreso mediante `Meter`: fino (2 px) en tablas, barra (4 px, redondeada) en la tira de cola y
   la barra de título; color de su estado.
4. Estado vacío: icono en marco hairline + título + una frase. Sin ilustraciones.
5. Layout: barra de título custom (44 px) con el nombre del vídeo y el progreso global, escenario a
   la izquierda (visor + cajón/tira de cola de 48 px) e inspector a la derecha (380 px). Sin barra
   lateral ni barra de estado. Cada dato vive en un solo sitio.
6. **Resultado siempre abajo.** El inspector mantiene la cadena con scroll arriba y *Resultado* +
   *Procesar* fijos al pie.
7. Agnóstica al vídeo: cualquier formato, resolución, orientación o fps.
