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
| Tipografía | Inter Variable; pesos 400 cuerpo, 500 énfasis, 600 títulos; mono (JetBrains Mono empaquetada; Cascadia de respaldo) para cifras |
| Escala     | 11 / 12 / 13 / 14 / 16 / 22 px — densidad de herramienta; 22 solo para títulos de estado vacío |
| Números    | `font-mono` + `tabular-nums` en todo readout (fps, ETA, %, fotogramas, timecode)     |
| Radios     | 6 px controles, 10 px tarjetas y listas, 14 px diálogos; píldoras de estado redondas |
| Espaciado  | grid de 4 px; altura de controles gobernada por variables de densidad (`scales.css`)|
| Iconos     | lucide 11–16 px, trazo 1.5, monocromos                                              |
| Movimiento | transiciones rápidas y lineales en color; sin bounce ni zoom                        |

## Listas flotantes (`Select`, `Menu`)

- `<div popover="manual">` en la top layer, anclado al disparador con CSS (`anchor-name` /
  `position-anchor`): acompaña al scroll, se voltea cerca del borde, nunca sale de la ventana y
  ningún contenedor lo recorta.
- El disparador nunca es más ancho que su sitio: lo que no cabe se corta dentro, con `…`.
- Cada opción muestra título y frase breve de ayuda; la activa lleva marca de verificación.
- Una opción que no sirve se ve igual, en gris, con su motivo debajo: no se pulsa, y el foco y las
  flechas la saltan.
- Teclado completo: flechas, Inicio/Fin, Escape (cierra y devuelve foco), Tab y salto al escribir.
  Las listas que cuelgan de *Resultado* abren hacia arriba para no tapar el botón principal.

## Lenguaje e idiomas (`packages/i18n`)

La app está pensada para personas que nunca han restaurado un vídeo:

- Todos los textos viven en `packages/i18n/src/lang/{en,es}/*.json` (7 namespaces tipados en
  compilación con `i18next` + `react-i18next`), con paridad exacta entre inglés y español probada
  en tests.
- Cada opción se nombra por lo que le hace al vídeo (*Quitar ruido*, *Aumentar resolución*,
  *Suavizar movimiento*), nunca por su nombre técnico interno, y lleva debajo una frase corta que
  dice para qué sirve.
- Cada ajuste tiene debajo una frase corta explicando qué hace. Los detalles técnicos (códec,
  calidad, tamaño de bloque, sensibilidad) se pliegan bajo **Avanzado**.
- Números, tasas de fotogramas, tamaños y horas se formatean con `Intl` usando el idioma activo:
  la cadencia de un vídeo con hasta 3 decimales (`23,976`), la velocidad de proceso con 1
  (`18,4 fps`) y los tamaños con la coma o el punto del idioma (`10,3 MB`).

## Pantallas

Fuente: el artifact de diseño (boards *Main*, *Cola*, *PrimerUso*, *Sistema*).

- **Primer uso** — sin vídeo, el escenario es una zona de soltar con «Elegir video» (Ctrl O) y
  tres pasos numerados; el inspector ya ofrece el selector de preajustes, que se activa al abrir un
  vídeo.
- **Editor** — barra de título (marca, vídeo y cifras en mono, píldora de progreso de la cola,
  GPU, Modelos, Ajustes); a la izquierda el escenario: barra con *Original · Comparar ·
  Resultado*, zoom y *Previsualizar (P)*; imagen sobre `#000`; transporte con el tramo
  previsualizado marcado en la línea de tiempo; tira de la cola de 48 px con el trabajo en curso y
  *Pausar cola*. A la derecha el inspector: cabecera *Mejoras · N pasos* con el selector de
  preajustes, tarjeta de *Entrada*, las ocho opciones siempre a la vista y en orden fijo —una fila
  cada una: interruptor, nombre con la frase de para qué sirve y un chevron al extremo derecho que
  despliega sus ajustes; apagada, la fila enseña deshabilitados los valores con los que arranca;
  la que no sirve para este vídeo se ve en gris y dice por qué— y
  al pie *Salida*.
- **Cola** — la cola abierta ocupa el cuerpo entero: cabecera con resumen, *Pausar cola*,
  *Quitar terminados* y *Al terminar*; tarjetas arrastrables con miniatura, receta, píldora de
  estado y barra; a la derecha el detalle del trabajo elegido —o del último que corrió— con cifra
  grande, estadísticas, receta, salida, registro y dos acciones.

## Comportamiento

- **Preajustes** — un selector en la cabecera del inspector, nada más: son la manera rápida de
  configurar la cola de mejoras. *Restaurar video antiguo*, *Ampliar a 4K*, *Movimiento más
  fluido* y *Anime y dibujo* cargan su cadena al elegirlos; tocar una opción lo vuelve
  *Personalizado*. Cada parte cae sola cuando el vídeo no la necesita (un 4K no se amplía, un vídeo
  a 60 fps no se suaviza), y un preajuste que no tiene nada que hacer en este vídeo se ve bloqueado
  con su motivo.
- **Tamaños y cadencias** — la ampliación se elige por tamaño de salida (720p, 1080p, 2K, 4K, por el
  lado corto) y la interpolación por los fotogramas por segundo que deja. Solo se ofrecen los que el
  vídeo admite — al menos un quinto más grandes —; los demás se ven bloqueados con su motivo, y
  ningún resultado pasa de 4K ni de 60 fps. Un modelo que no alcanza el tamaño en una pasada pasa dos
  veces, con el ajuste al tamaño exacto al final; *Avanzado* dice cuántas pasadas necesita cada
  modelo.
- **Vista previa** — procesa unos segundos desde la posición (P), ocupa la GPU antes que la cola y
  abre *Comparar* con el corte arrastrable.
- **Cola** — *Añadir a la cola* no arranca nada; *Procesar ahora* (Ctrl ↵) la pone en marcha.
  Pausar retiene el trabajo en curso donde está; *Al terminar* puede cerrar la app, suspender o
  apagar el equipo.
- **Estimaciones** — tiempo por la media de fotogramas por segundo de trabajos anteriores en esta
  GPU (no aparece sin historial) y tamaño por bits por píxel del códec y la calidad.

## Reglas duras

1. Un solo acento. Cualquier otro color indica estado, no decoración.
2. Foco siempre visible (`--focus-ring`), operable por teclado.
3. Progreso mediante `Meter` (4 px, redondeado) del color de su estado. Sobre una píldora
   pulsada la pista baja un escalón para seguir viéndose.
4. Estado vacío (escenario, cola): icono en marco hairline + título + una frase. Sin
   ilustraciones. Dentro de un panel, una sola frase.
5. Layout: barra de título custom (44 px), escenario a la izquierda que cede altura antes que
   nada, inspector a la derecha (380–420 px). Sin barra lateral ni barra de estado. Cada dato vive
   en un solo sitio.
6. **Salida siempre abajo.** El inspector desplaza las opciones y mantiene *Salida* y los botones
   fijos al pie.
7. Agnóstica al vídeo: cualquier formato, resolución, orientación o fps.
