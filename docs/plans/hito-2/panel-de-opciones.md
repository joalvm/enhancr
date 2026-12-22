# Panel de opciones

## Problema y alcance

La columna derecha es un inspector para un solo vídeo: ocho mejoras de IA en lista
(`features/workspace/inspector/options/OptionRow.tsx:20-30`), de 380 a 420 px
(`packages/ui/src/styles/scales.css:42-43`). No cambia con lo elegido ni tiene dónde poner encaje,
giro, velocidad o color. Su campo de número no lleva unidad, coma del idioma ni arrastre
(`packages/ui/src/components/field/NumberInput.tsx:42-70`), y el deslizador es lineal y rellena
desde la izquierda (`packages/ui/src/components/field/Slider.tsx:17-28`).

Al terminar, las opciones viven solo a la derecha, en pestañas según lo elegido. Nacen *Video ›
Básico*, *Proyecto*, el cambio sobre varios elementos y copiar opciones; cada plan posterior suma su
pestaña sin tocar el armazón. Fuera: Mezcla, Recorte, Fondo y Máscara (`capas.md`), los rombos
(`fotogramas-clave.md`) y las demás pestañas. Hasta `procesado-visible.md` las mejoras no tienen
controles; `steps` sigue en el documento. El panel no importa `features/project/`: lee y escribe por
la interfaz de `shell/` que el plan 4 da al visor y a la línea de tiempo.

## Librerías antes que código

No entra ninguna. Registro leído el 22 de diciembre de 2026. El separador decimal sale de `Intl`;
las partes usan `SegmentedControl` y los interruptores, `ToggleRow`: ya existen.

| Pieza | Candidata | Por qué no |
| ----- | --------- | ---------- |
| Pestañas | `@radix-ui/react-tabs` 1.2.6, MIT, 2026-12-22 | Ocho paquetes por un `role="tablist"` con flechas; `packages/ui` ya mueve el foco en sus listas |
| Cifra | `react-aria-components` 1.23.0, Apache-2.0, 2026-12-02 | Aplica al salir del campo, no mientras se escribe, y trae otro sistema de foco |
| Color del fondo | `react-colorful` 5.9.0, MIT, 2026-12-02 | `input type="color"` abre el selector de Chromium, con cuentagotas |

## Fases

### [ ] Fase 1: una fila se escribe, se arrastra y se restablece

**Objetivo.** Las piezas que usarán todas las pestañas existen, probadas, en `packages/ui`.

**Cambios.** En `packages/ui/src/`, lo segundo y siguientes en `components/field/`:
- `lib/scale.ts` (nuevo, puro). `Scale = { min, max, step, unit?, curve?, origin?, snaps? }`. Un
  valor se asienta en `clamp(round(n/step)·step, min, max)`. Con `curve: 'log'` el recorrido es
  `log2(v/min)/log2(max/min)`: 100 % cae en medio de 10–1000 %. Pega en `snaps` a menos de 0,0135
  del recorrido, unos 2 px.
- `Slider.tsx` recibe una `Scale`. Rellena desde `origin` (0 en −100–100). Una flecha suma un `step`
  del valor, no del recorrido; con Mayús, diez. `aria-valuetext` dice valor y unidad.
- `NumberField.tsx` (nuevo): texto con `role="spinbutton"`, 66 × 28 px y la unidad aparte. Enseña el
  valor con el separador del idioma y los decimales de `step`, y enseñarlo no lo reescribe: 123,456
  con paso 1 se ve «123». Lee `1,5`, `1.5`, `−12` y `170 %`; no lee `1e3`, `--` ni vacío. Cada
  número dentro de los límites se aplica al escribirlo; lo demás no cambia nada. Al salir o con
  Intro, uno fuera de límites queda en el más cercano, y lo que no es número vuelve al último
  aplicado. Esc repone el que había al entrar. ↑ y ↓ suman un `step`; arrastrar en horizontal, tras
  3 px, suma uno cada 2 px; con Mayús, diez. Esc o perder el puntero deshace el arrastre. Ninguna
  tecla escrita llega a los atajos del editor.
- `ValueRow.tsx` (nuevo): nombre de 94 px, deslizador (132 px con el panel a 360 y 100 a 328), cifra
  y un hueco de 20 px para el rombo, que se reserva siempre y llega por `children`.
- `OptionGroup.tsx` (nuevo) y sus partes en archivos hermanos: `OptionGroupHead` (casilla si se
  puede apagar, nombre, plegar), `OptionGroupHint` (la frase, o por qué no se puede usar) y
  `OptionGroupReset` (↺, que el dueño monta solo si algo cambió). Marcar despliega; pulsar el nombre
  pliega sin apagar, y plegado enseña su resumen: «60 %». La insignia IA es un `Chip`.
- Un gesto, un paso de historial: `onChange(valor, fin)`, y el historial junta los cambios del mismo
  control hasta `fin`. El puntero lo cierra al soltar, aunque se quede quieto; el teclado, al salir
  del campo o a los 800 ms sin otro cambio.

**No hacer.** Marcado por props, más de cinco props por pieza ni una segunda pieza de número.

**Cierre.** `pnpm exec vitest run packages/ui/tests/field packages/ui/tests/lib/scale.test.ts`. Con
tope 1000, `1500` deja 1000; con mínimo 10, `5` deja 10. Coma y punto en los dos idiomas, pegar un
número con espacios y unidad, arrastrar 200 px y Esc, diez flechas en el deslizador logarítmico.

```check
file packages/ui/src/components/field/NumberField.tsx
tested packages/ui/src/components/field/NumberField.tsx
tested packages/ui/src/components/field/ValueRow.tsx
tested packages/ui/src/components/field/OptionGroup.tsx
file packages/ui/tests/lib/scale.test.ts
```

### [ ] Fase 2: el panel sigue a lo elegido y recuerda la pestaña

**Objetivo.** Elegir un clip cambia el panel; sin nada elegido se ve *Proyecto*, que ya funciona.

**Cambios.** En `apps/desktop/src/renderer/features/panel/` (nueva):
- `lib/panel-map.ts`, solo datos: para `clip`, `video`, `image`, `text`, `sound`, `transition` y
  `project`, sus pestañas en orden y las partes de cada una. *Imagen › Básico* es la parte de *Video
  › Básico*. Un clip cuyo medio es una imagen abre *Imagen*, sin Audio, Velocidad ni IA.
- `PartBody.tsx`: tabla tipada de parte a componente, como hoy `OptionRow`. Un plan suma su pestaña
  con una línea en el mapa, otra en la tabla y su carpeta; si falta una, no compila. Lo que viva en
  otra función llega por `shell/`, nunca por un import.
- `OptionsPanel.tsx`: pestañas (44 px), selector de partes si hay dos o más, zona que se desplaza y
  pie fijo. Cada parte pinta su zona y su pie. Una sola pestaña se ve como título.
- `PanelTabs.tsx`: flechas, Inicio y Fin. A 328 px caben *Video, Audio, Velocidad, Animación,
  Ajustar, IA*: 255 px de texto a 13 px y 8 px entre nombres; *IA* se pulsa en 24 px. Si la letra
  del sistema es mayor, la fila se desplaza y deja a la vista la activa.
- `panel-store.ts`: última pestaña por tipo de elemento, última parte por pestaña y grupos plegados,
  solo en la sesión. Si la recordada no existe para lo elegido, abre la primera sin olvidarla.
- `HeadElsewhere.tsx`: en Video, Imagen, Texto y Ajustar, con el cabezal fuera de `[inicio, fin)`,
  «El cabezal está en otra parte · Ir ahí» lleva al inicio. No sale al reproducir.
- `project/ProjectPart.tsx`: tres filas sueltas, sin tarjetas ni título de grupo, con las acciones
  de `medios-y-lienzo.md`. Formato es una lista desplegable (16:9 Panorámico, 4:3 Clásico, 21:9
  Cine, 1:1 Cuadrado, 9:16 Vertical, 4:5 Retrato, 3:4 Foto vertical), la misma del botón junto al
  reproductor: opciones y acción llegan a los dos por `shell/`. Fondo elige entre Negro, Color y
  Difuso; Color pone el último usado, `#FFFFFF` la primera vez. Márgenes de seguridad es un
  interruptor.
- `scales.css` suma `--panel-width`; los `--inspector-*` siguen mientras los use la cola vieja
  (`exportar-y-proyectos.md`). `app/` monta el panel. Textos en `editor.json`, en los dos idiomas.

**No hacer.** Pestañas vacías ni «próximamente». Cambiar de pestaña al mover el cabezal.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/OptionsPanel.test.tsx`. En
`pnpm dev`, a 1040 × 640 y 1440 × 900, en los dos idiomas y densidades: elegir, soltar, cambiar el
formato en el panel y junto al reproductor (los dos enseñan el mismo) y volver a la misma pestaña.
Sumar las seis al mapa, sin confirmarlo, y ver que caben.

```check
file apps/desktop/src/renderer/features/panel/OptionsPanel.tsx
tested apps/desktop/src/renderer/features/panel/OptionsPanel.tsx
tested apps/desktop/src/renderer/features/panel/lib/panel-map.ts
tested apps/desktop/src/renderer/features/panel/project/ProjectPart.tsx
contains packages/ui/src/styles/scales.css "clamp(328px, 25vw, 360px)"
```

### [ ] Fase 3: colocar el clip con cifras o con el puntero

**Objetivo.** El panel y el arrastre en el visor cambian los mismos valores con la misma acción.

**Cambios.** `features/panel/video/BasicPart.tsx` (grupo Transformación) y su aritmética pura en
`features/panel/video/lib/placement.ts`. Con `A × B` el tamaño pintado que da `placementOf` y
`W × H` el lienzo, la caja que rodea al clip girado mide `w = (A·|cos θ| + B·|sen θ|)/W` y
`h = (A·|sen θ| + B·|cos θ|)/H`.

| Control | Qué escribe |
| ------- | ----------- |
| Encaje Ajustar o Rellenar | `fit`, con `zoom` 1, `x` 0 e `y` 0. Se marca solo si `x`, `y` están a menos de 0,001 y `zoom` a menos de 0,005 de ahí |
| Escala 10–1000 %, `log`, pega en 100 | `zoom = cifra/100`, sobre el encaje elegido |
| Posición X, Y en %, una décima | `x`, `y` = `cifra/100`. Sin deslizador |
| Girar −180–180°, una décima, pega en −90, 0 y 90 | `rotation`; −180 se guarda como 180. Al cruzar 45 o 135 el encaje cambia de lado: `zoom` se multiplica por el encaje viejo entre el nuevo y el tamaño no salta |
| Alinear | `x = lado·(1 − w)/2` o `y = lado·(1 − h)/2`, con `lado` −1, 0 o 1 |
| Girar 90 grados | `rotation + 90`, menos 360 si pasa de 180. `zoom` no cambia: la imagen girada sigue entera, o sigue llenando |
| Reflejar a lo ancho, a lo alto | niega `flipX`, `flipY` |

Posición admite ±5000 %: a 1000 %, un 16:9 que llena 9:16 mide 31,6 anchos y alinear su borde pide
1530 %. ↺ repone los siete campos y aparece si alguno difiere del valor por defecto.

**No hacer.** Tocar lo que pasa al cambiar de formato: es de `reframed` (plan 17). Guardar píxeles.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-dom/renderer/BasicPart.test.tsx`. Un 16:9
que llena 9:16, a la izquierda: `x` 1,080; a 150 %, 1,870. Un 4:5 ajustado en 16:9, a la izquierda:
`x` −0,275. Girar 90 cuatro veces vuelve al inicio. Un 16:9 en 16:9 que pasa de 44 a 46° mide lo
mismo, con `zoom` 1,778. En `pnpm dev`, arrastrar en el visor mueve las cifras en el mismo
fotograma, y el arrastre se deshace con un Ctrl Z.

```check
file apps/desktop/src/renderer/features/panel/video/BasicPart.tsx
tested apps/desktop/src/renderer/features/panel/video/BasicPart.tsx
tested apps/desktop/src/renderer/features/panel/video/lib/placement.ts
```

### [ ] Fase 4: varios elementos a la vez

**Objetivo.** Un cambio con varios elegidos los toca a todos en un solo paso de historial.

**Cambios.**
- La selección es una lista; si el plan 4 guarda uno solo, crece aquí. En la línea de tiempo, Ctrl
  clic suma o quita, Mayús clic elige el tramo y Ctrl A, todo. El panel dice «3 elegidos».
- Pestañas: las que comparten todos. Un clip y una música, Audio y Velocidad; un clip y un texto,
  Animación. Sin ninguna: «Elige elementos del mismo tipo para cambiarlos a la vez».
- `features/panel/lib/shared-value.ts` (nuevo, puro): el valor común, con tolerancia `1e-6`, o
  `MIXED`. Una cifra con valores distintos enseña «—» y su deslizador se pone en el del último
  elegido, sin relleno. Un selector no marca nada. Una casilla queda a medias
  (`aria-checked="mixed"`) y pulsarla enciende todas.
- Escribir, arrastrar o usar flechas pone el mismo valor en todos, contando desde el del último
  elegido. Alinear, Girar 90 grados y Reflejar parten del tamaño y el giro de cada uno.

**No hacer.** Sumar diferencias relativas: el valor escrito es el que queda.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/shared-value.test.ts`.
Escalas 100, 100 y 170: «—»; escribir 120 las iguala y un Ctrl Z devuelve las tres. En `pnpm dev`,
con 300 clips elegidos, arrastrar Escala escribe un estado por fotograma pintado, no uno por clip.

```check
tested apps/desktop/src/renderer/features/panel/lib/shared-value.ts
matches apps/desktop/src/renderer/features/panel /MIXED/
contains packages/i18n/src/lang/es/editor.json "Elige elementos del mismo tipo"
```

### [ ] Fase 5: copiar opciones y aplicarlas a todo

**Objetivo.** Las opciones de un elemento pasan a otros sin moverlos ni cambiar cuánto duran.

**Cambios.**
- `features/project/lib/option-copy.ts` (nuevo, puro). Una tabla tipada dice de cada campo del
  contrato si se copia: uno nuevo sin declarar no compila. Van la apariencia, el sonido y `steps`.
  No van `id`, `mediaId`, `at`, `start`, `length`, `speed`, `reversed`, `held`, `disabled`,
  `transition`, `follows` ni el texto escrito.
- `pasteOptions(project, ids, options)` escribe en cada destino los campos que tiene, dentro de sus
  límites: Escala 1000 % llega a una imagen como Tamaño 200 %. `steps` solo pasa entre elementos con
  vídeo. `applyToAll(project, id, campos)` hace lo mismo con todos los del mismo tipo.
- Ctrl Mayús C copia del último elegido y Ctrl Mayús V pega en los elegidos; con el foco en un campo
  no actúan. La app no tiene menú que use esas teclas (`apps/desktop/src/main/index.ts:47`). Lo
  copiado vive en memoria y se olvida al cerrar el proyecto.
- `features/panel/ApplyToAll.tsx`: botón «Aplicar a todo» para el pie. Recibe los campos de su
  pestaña; lo cablean Ajustar, IA y Animación, cada una en su plan. Al terminar anuncia cuántos
  cambió.

**No hacer.** Usar el portapapeles del sistema ni pegar entre proyectos.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/option-copy.test.ts`. Pegar
en tres clips no cambia `start`, `length`, `at` ni `speed` de ninguno. Clip a imagen, texto a clip,
sobre sí mismo y con nada copiado. Un Ctrl Z deshace «Aplicar a todo» entero.

```check
file apps/desktop/src/renderer/features/project/lib/option-copy.ts
tested apps/desktop/src/renderer/features/project/lib/option-copy.ts
tested apps/desktop/src/renderer/features/panel/ApplyToAll.tsx
```

### [ ] Fase 6: fuera el inspector viejo

**Objetivo.** Queda un solo sitio para las opciones.

**Cambios.**
- Sale `features/workspace/inspector/` con sus trece pruebas de `unit-dom` y, si sigue viva, su
  columna (`features/workspace/Workspace.tsx:51-56`). Se queda `features/workspace/lib/` con sus
  pruebas: `procesado-visible.md` la necesita.
- Sale `NumberInput`. Su otro uso, los flujos en paralelo de Ajustes
  (`features/settings/SettingsDialog.tsx:44-51`), pasa a `NumberField` con los mismos límites.
- `workspace.json` pierde las claves sin uso; `docs/DESIGN.md`, el inspector de *La pantalla de
  hoy*; `skills/ui-design/references/components.md` cambia la pieza vieja por las nuevas. En
  `opciones-individuales.md` se corrigen las líneas `check` 134 a 137 y 188, que nombran archivos
  que ya no están.

**No hacer.** Tocar la cola vieja ni borrar `steps` de ningún documento.

**Cierre.** `pnpm unused`, `pnpm depcruise`, `pnpm plans` y `pnpm test:ts`. En `pnpm dev`, abrir un
proyecto con mejoras guardadas, cerrarlo y ver que su `project.json` las conserva.

```check
no-file apps/desktop/src/renderer/features/workspace/inspector
no-file packages/ui/src/components/field/NumberInput.tsx
absent apps/desktop/src/renderer/features/settings/SettingsDialog.tsx "NumberInput"
no-match apps/desktop/tests/unit-dom /workspace.inspector/
absent docs/plans/hito-2/opciones-individuales.md "inspector/options/OptionRow.tsx"
```
