# Ajustes por secciones, con los modelos dentro

## Problema y alcance

En Ajustes el idioma pesa lo mismo que la ruta de Python: es una sola columna
(`features/settings/SettingsDialog.tsx:27-79`). Modelos es otro modal y ocupa la barra de título con
la tarjeta gráfica (`chrome/titlebar/ToolbarActions.tsx:12-23`,
`chrome/titlebar/BackendStatus.tsx:14-60`). Además:

- Con tema «Sistema», cambiar Windows con la app abierta no se nota: main fija la polaridad que el
  renderer lee (`window/appearance.ts:22-25`).
- Un valor inválido devuelve **todo** `settings.json` a los de fábrica
  (`services/settings.ts:37-45`), también la carpeta de proyectos, que no se cambia en ningún sitio.
- «Optimizar» no dice cuánto falta, no se detiene (`engines/service.py:35`) ni reserva la tarjeta
  (`app.py:146-150`): puede chocar con una mejora en marcha.
- Sin NVIDIA el backend inventa una tarjeta (`system/info.py:64-70`), exige TensorRT si el
  constructor está en el disco (`render/plan_inputs.py:84-88`) y la mejora falla.

Quedan siete secciones, cada dato en una sola: **General** (idioma), **Apariencia** (tema, alto
contraste, densidad), **Modelos de IA**, **Rendimiento**, **Almacenamiento**, **Atajos** y **Acerca
de**. «Atajos» llega con `accesibilidad.md` y la tabla que usan las teclas; hasta entonces no se ve.

Fuera: «Avisar al terminar» (`escritorio-nativo.md`), licencias de terceros y descarga del motor
(`instalador.md`), borrar la receta que un clip deja de usar (`procesado-visible.md`).

## Librerías antes que código

No entra ninguna. zod, que ya está, traduce los ajustes viejos; las secciones son un `tablist` de 30
líneas sobre `Dialog` de `@enhancr/ui`; espacio libre y papelera, `fs.promises.statfs` y
`shell.trashItem`.

## Fases

### [ ] Fase 1: un tema, un contraste y Windows en caliente

**Objetivo.** «Tema» (Sistema, Oscuro, Claro) y «Alto contraste» son dos controles. Con «Sistema»,
pasar Windows a claro cambia la app en menos de 1 s. Un ajuste inválido no arrastra a los demás.

**Cambios.**
- `packages/contracts/src/settings.ts`: `theme: 'system' | 'dark' | 'light'` (`dark` de fábrica) y
  `highContrast` sustituyen a `themeMode`, `dayTheme` y `nightTheme`. De lo viejo, `system` toma el
  contraste de `nightTheme` y `manual` conserva el suyo. `numStreams` pasa a 1–4, 2 de fábrica; con
  el formato viejo, `min(valor, 2)`: dos rinden como cuatro. Cambian con él `resolve-theme.ts`,
  `AppearanceSection.tsx` y `settings.json` en/es.
- `services/settings.ts`: si no valida, quita la ruta de cada error y vuelve a leer. Un archivo que
  no es JSON se aparta como `settings.bad.json` antes de escribir encima.
- `main/window/appearance.ts`: `nativeTheme.themeSource = theme` al arrancar y en cada
  `settings:set`; en `updated` pinta el fondo de la ventana con `--canvas`, `#0a0b0d` o `#e9ebee`,
  que hoy no coincide. Sale el comando `app:setAppearance`.

**No hacer.** No tocar los cuatro temas de CSS ni `ThemeId`.

**Cierre.** `pnpm exec vitest run settings.test resolve-theme`: cada combinación vieja, `numStreams`
16 con carpeta de proyectos propia (se conserva) y archivo vacío. Con `pnpm dev`: «Sistema», cambiar
Windows con la app abierta y reiniciar.

```check
contains packages/contracts/src/settings.ts "highContrast"
file packages/contracts/tests/settings.test.ts
absent packages/contracts/src/ipc.ts "app:setAppearance"
```

### [ ] Fase 2: secciones a la izquierda y un solo botón en la barra

**Objetivo.** El engranaje abre un modal de 800 × 560 px con las secciones en 200 px a la izquierda.

**Cambios.**
- `shell/overlay-store.ts`: un solo modal; abre la sección pedida o la última de la sesión.
- `features/settings/SettingsNav.tsx` (nuevo): `tablist` vertical con un solo tabulador; ↑ y ↓ dan
  la vuelta. `Dialog` gana el ancho `wide`: 800 px, nunca más que la ventana menos 64.
- `features/models/` se muda a `features/settings/models/`. `chrome/titlebar/SettingsButton.tsx`
  (nuevo) sustituye a `ToolbarActions.tsx` y `BackendStatus.tsx`: que el motor no responda lo dicen
  Rendimiento y la pestaña IA.
- Sale la carpeta de salida, que se elige al exportar; `paths.outputDir` se queda.
- `features/settings/AboutSection.tsx` (nuevo) sustituye a `RuntimeFacts.tsx`: versión, GPL-3.0,
  Python, VSPipe y ffmpeg. «Copiar» lleva versiones, Windows, tarjeta, controlador y Rendimiento,
  sin rutas ni nombres de archivo, proyecto o usuario.

**No hacer.** No enseñar una sección vacía ni estrenar ajustes aquí.

**Cierre.** `pnpm exec vitest run SettingsNav`. Con `pnpm dev`, a 1040 × 640 y en compacta: recorrer
las secciones con teclado, cerrar y ver el foco en el engranaje. Cada ajuste de antes sigue ahí.

```check
no-file apps/desktop/src/renderer/chrome/titlebar/ToolbarActions.tsx
no-file apps/desktop/src/renderer/chrome/titlebar/BackendStatus.tsx
tested apps/desktop/src/renderer/features/settings/SettingsNav.tsx
contains packages/i18n/src/lang/es/settings.json "Acerca de"
```

### [ ] Fase 3: preparar un modelo se ve, se detiene y se borra

**Objetivo.** Cada fila dice para qué sirve el modelo, cómo está, cuánto ocupa y qué se puede hacer.

**Cambios.**
- `engines/service.py`: preparar toma `GpuClaim` (`jobs/service.py:41-64`); con la tarjeta ocupada,
  la fila dice «Espera a que termine la mejora». El constructor corre en un `ProcessTree`
  (`processes/tree.py:75-79`): al detener o cerrar la app, en 2 s no queda proceso ni motor a
  medias. Hoy solo se mira la parada al llegar una línea (`engines/builder.py:172-177`).
- `backend-protocol.ts` e `ipc.ts`: `engine.cancel` y `engine.remove`; `modelInfo` gana `engineMb`
  (hoy de 2,7 a 125) y `prepareSeconds`: la mediana de 3 preparaciones en la RTX 3060 Ti y, tras la
  primera propia, la duración guardada junto al motor.
- `features/settings/models/preparation.ts` (nuevo): avance `min(0,95; transcurrido / previsto)`,
  que no baja aunque el constructor repita fases. Pasado lo previsto: «Tarda más de lo previsto».
- `ModelRow.tsx` y `models.json` en/es: «Listo», o «Preparar» con «Una sola vez, ≈ 3 min»; en
  marcha, avance, fase («Leyendo el modelo», «Preparando», «Ajustando») y «Detener»; al fallar, el
  motivo por su código y «Reintentar». Cada fila dice su licencia.
- Borrar uno del catálogo quita lo preparado; uno añadido por la persona va a la papelera. En uso,
  bloqueado con motivo. Lo de otra versión de TensorRT (`engines/builder.py:70-73`) es la fila
  «Preparaciones antiguas». Con menos de 1 GB libre no empieza y dice cuánto falta.
- LiveAction y AnimeSharp, los únicos de «Aumentar resolución», son CC BY-NC-SA
  (`models/catalog.py:67`, `models/catalog.py:79`). Si `docs/decisions/pruebas-previas.md` los deja
  fuera, salen cuando entre su relevo repartible, medido con el mismo clip. Candidatos:
  `realesr-general-x4v3` y `realesr-animevideov3`, BSD-3-Clause, abril de 2022. Quien ya tenga el
  archivo lo conserva como modelo añadido.

**No hacer.** No preparar nada sin que la persona lo pida.

**Cierre.** `.venv/Scripts/python.exe -m pytest -q tests/engines` y
`pnpm exec vitest run preparation`. Con `pnpm dev`: detener a los 5 s, preparar otra vez, cerrar la
app a mitad y reabrir: «Sin preparar».

```check
contains packages/contracts/src/backend-protocol.ts "engine.cancel"
contains packages/contracts/src/backend-protocol.ts "engine.remove"
file backend/tests/engines/test_engine_service.py
tested apps/desktop/src/renderer/features/settings/models/preparation.ts
```

### [ ] Fase 4: Rendimiento, con tarjeta NVIDIA y sin ella

**Objetivo.** La sección dice qué tarjeta hay, para qué se usa y qué cambia si no hay ninguna.

**Cambios.**
- `system/info.py`: sin NVIDIA, `gpus: []`. Si `nvidia-smi` agota sus 5 s se repite una vez.
  `ENHANCR_GPU=none`, solo para probar, la esconde.
- `render/plan_inputs.py` y `jobs/prepare.py:57-74`: TensorRT se elige por la tarjeta, no por que
  exista el constructor. Sin NVIDIA el modelo corre en el procesador con OpenVINO (`vsov.dll`). La
  fila dice «Sin tarjeta NVIDIA. Se edita y se exporta igual; las mejoras usan el procesador y
  tardan mucho más». La pestaña IA no promete tiempo hasta medir un bloque.
- «Flujos en paralelo», 1 a 4: `services/processing-material.ts:30-42` lo pone en cada pedido, vale
  desde el siguiente bloque y no cambia la receta. `engines/fit.py:42-49` calcula siempre con 4:
  cambiarlos no obliga a preparar otra vez.
- «Exportar con la tarjeta gráfica» (`hardware.encoder`, sí de fábrica) vale si
  `output.hardwareEncoder` lo permite y codifica un cuadro de prueba; si no, software, sin
  preguntar.
- «Detectar cortes de escena» y «Procesar la imagen en partes» (hoy «Procesar por bloques») valen
  para las mejoras que se enciendan después.

**No hacer.** No añadir selector de tarjeta: con dos NVIDIA se usa la primera y se dice cuál es.

**Cierre.** `.venv/Scripts/python.exe -m pytest -q tests/system tests/render`: sin tarjeta y con el
constructor en el disco, el plan pide `vsov.dll`. Con `pnpm dev` y `ENHANCR_GPU=none`: se importa,
corta y exporta, y una mejora corre en el procesador o dice qué le falta.

```check
absent backend/src/pipeline/system/info.py "_fallback_gpu"
matches packages/contracts/src/settings.ts /encoder:/
matches backend/tests/render /ENHANCR_GPU/
```

### [ ] Fase 5: Almacenamiento dice qué ocupa y libera sin perder trabajo

**Objetivo.** Se ve cuánto ocupa cada cosa, se libera lo que nadie usa y se cambia la carpeta.

**Cambios.**
- `services/material-usage.ts` (nuevo): al abrir la sección suma, con 8 lecturas a la vez y sin
  seguir enlaces, una fila por clase: mejoras (`processed/`), sonido y ondas (`audio/`), copias para
  el visor (`retimed/`) y tira. «Material mejorado»: «12,4 GB en 8 proyectos. Se puede volver a
  crear.» Sin datos no hay fila.
- «Liberar lo que no se usa» dice cuántos GB antes de confirmar y borra lo que ningún clip usa ni
  deshacer puede devolver. Solo toca esas carpetas, dentro de `<proyectos>/<id>/`. Bloqueado durante
  una mejora o una exportación.
- Tope de 10, 25, 50 (de fábrica) o 100 GB, o «Sin tope». Al pasarlo libera solo: primero recetas
  sin clip; luego sonido, copias y tira de proyectos cerrados, que se rehacen en segundos, desde el
  que lleva más sin abrirse. Nunca una mejora en uso: si no basta, «Mejorar» lo dice y deja seguir o
  abrir Almacenamiento.
- `services/projects-move.ts` (nuevo): «Cambiar» la carpeta mueve proyecto a proyecto: `rename` en
  el mismo disco; en otro, copia a `<id>.moving`, compara número y bytes, renombra y borra el
  origen. Lo que `project.json` nombra dentro de su propia carpeta, como la voz grabada, cambia de
  ruta en el mismo paso. Exige libre el total más 1 GB. Rechaza una carpeta sin escritura o dentro
  de un proyecto y no pisa un id que ya exista. Con un proyecto abierto: «Cierra el proyecto para
  cambiarla».

**No hacer.** No borrar `project.json`, sus copias, la voz grabada (`voice/`), los filtros propios
(`luts/`), originales, archivos exportados ni lo que no se reconozca.

**Cierre.** `pnpm exec vitest run material-usage projects-move`: enlace que sale de la carpeta,
disco lleno a mitad, corte entre dos proyectos (cada uno entero en un solo sitio), proyecto con voz
grabada y archivo ajeno. Con `pnpm dev`: el total coincide con el Explorador en ±1 %.

```check
file apps/desktop/src/main/services/material-usage.ts
tested apps/desktop/src/main/services/material-usage.ts
tested apps/desktop/src/main/services/projects-move.ts
```

### [ ] Fase 6: la pestaña IA avisa la primera vez

**Objetivo.** Antes de pulsar «Mejorar» se sabe si hay que preparar un modelo, cuánto tarda y ocupa.

**Cambios.** Necesita `procesado-visible.md` integrado, que crea la pestaña.
- `features/panel/ai/lib/first-run.ts` (nuevo): de las mejoras encendidas y el catálogo da segundos
  y MB por preparar. Un modelo compartido por dos mejoras cuenta una vez.
- Bajo la mejora: «La primera vez prepara su modelo: ≈ 3 min y 125 MB», con enlace a Modelos de IA.
  El tiempo de «Mejorar» lo incluye. No bloquea, salvo que falte el archivo del modelo.
- `services/processing.ts` pide `engine.build` antes del primer bloque; hoy se compila dentro del
  bloque sin decirlo (`jobs/prepare.py:24-39`). `processing:state` gana `preparing`: la pestaña dice
  «Preparando el modelo» con su avance, y detener la mejora lo detiene.

**No hacer.** No abrir un modal ni preparar al encender la casilla.

**Cierre.** `pnpm exec vitest run first-run`: listo, sin preparar, compartido y sin NVIDIA. Con
`pnpm dev`: borrar lo preparado de DRUNet, encender «Quitar ruido», mejorar, detener a mitad y
repetir.

```check
tested apps/desktop/src/renderer/features/panel/ai/lib/first-run.ts
matches packages/contracts/src/processing.ts /preparing:/
```
