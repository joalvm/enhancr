# Instalador para Windows y preparación del motor

## Problema y alcance

- enhancr solo corre desde el repositorio. Ningún `package.json` empaqueta, y
  `services/runtime-paths.ts:23-38` busca `runtime/` y el Python del backend junto a la app
  instalada, donde nadie los pone.
- Sin Python no se puede ni abrir un vídeo: main le pregunta por cada archivo
  (`apps/desktop/src/main/ipc.ts:135-136`) y por el equipo (`apps/desktop/src/main/ipc.ts:107-108`).
- Sin motor, la primera mejora falla con `unavailable` y nada dice cómo seguir.

Se gana un instalador que abre, edita y exporta en un Windows limpio y sin red; el motor de IA se
prepara después, desde la app. Qué piezas se incluyen, se bajan, se piden a la persona o se quitan
ya lo decide `docs/decisions/pruebas-previas.md`, sección 3 (`pruebas-previas.md`): aquí se aplica.

Fuera: actualización automática, firma, publicar y macOS o Linux. Sin firma, Windows avisa al abrir
el instalador; el README lo cuenta.

## Librerías antes que código

Registro leído el 22 de diciembre de 2026.

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Empaquetar | `electron-builder` 26.18.0, MIT, 2026-10-20 | **Entra**, exacta y en `devDependencies`: NSIS, recursos aparte y desinstalador |
| Empaquetar | `@electron-forge/*` | No entra: varios paquetes para lo mismo, y NSIS por un complemento de terceros |
| Actualizar | `electron-updater` 6.8.11, MIT | No entra: se actualiza a mano, instalando encima |
| Bajar, comprobar y abrir | — | `net.fetch` con `Range`, `node:crypto` y el `tar.exe` de Windows ya están |
| Licencias de npm | — | pnpm ya da la lista en JSON |

## Fases

### [ ] Fase 1: el editor entero sin el motor

**Objetivo.** Con solo ffmpeg y ffprobe se crea, corta, escribe y exporta. Solo la pestaña IA pide
el motor.

**Cambios.**
- `services/runtime-paths.ts` separa dos cosas: herramientas, en `resources/tools`, y motor, en
  `%LOCALAPPDATA%\enhancr\engine\<versión>`, salvo lo que viaje con la app. `paths.home` y
  `paths.pythonEnv` siguen mandando, para desarrollar.
- Lo que aún pregunte a Python sin ser IA pasa a main: `media:probe` con ffprobe y los datos del
  equipo.
- Sin motor no se lanza Python ni se reintenta. `app:getState` dice `ready`, `missing` o `broken`, y
  qué pieza falta.
- Pestaña IA: «Las mejoras usan el motor de IA. Se prepara una vez: 1,6 GB y ≈ 5 min» y «Preparar».
  Si solo falta un modelo, solo se bloquea su mejora. Un proyecto con mejoras hechas se ve y se
  exporta con ellas; las que falten por hacer lo dicen antes de exportar.
- `apps/desktop/tests/e2e/no-engine.test.ts` (nuevo), con el arnés de `validacion-y-medidas.md`:
  carpeta del motor vacía y ningún Python en `PATH`.

**No hacer.** Una pantalla que tape Inicio porque falta el motor.

**Cierre.** `pnpm exec vitest run runtime-paths`, `pnpm build` y
`pnpm exec vitest run --config vitest.e2e.config.ts no-engine`.

```check
file apps/desktop/tests/e2e/no-engine.test.ts
contains apps/desktop/src/main/services/runtime-paths.ts "LOCALAPPDATA"
absent apps/desktop/src/main/ipc.ts "'media.probe'"
```

### [ ] Fase 2: un instalador que sale igual dos veces

**Objetivo.** `pnpm --filter @enhancr/desktop dist` deja en `apps/desktop/dist/` un instalador que
funciona en un Windows limpio.

**Cambios.**
- `tools/package/components.json` (nuevo), copiado de la decisión: de cada pieza, nombre, versión,
  origen, bytes, SHA-256, licencia y `delivery` (`bundled`, `download`, `vendor` o `manual`). Lo
  leen el empaquetado, la preparación y las licencias.
- `apps/desktop/electron-builder.yml` (nuevo): `appId` `app.enhancr.desktop`, NSIS por usuario, sin
  pedir administrador, carpeta a elegir y recursos aparte para las herramientas, el código del
  backend y lo `bundled`.
- El desinstalador de `electron-builder` borra la carpeta de instalación entera, y el instalador
  admite cualquiera que contenga «enhancr»: también `Documentos\enhancr`, donde viven los proyectos.
  Por eso solo se acepta una vacía o una instalación anterior, y Ajustes no deja poner los proyectos
  dentro de ella.
- `tools/package/check-package.mjs` (nuevo) abre lo empaquetado y falla si hay un archivo que ni el
  manifiesto ni la compilación explican, una pieza sin licencia, algo de `runtime/engines`, un
  `.env`, una ruta de este equipo o un instalador de más de 400 MB sin IA, o de 1 GB con ella.
- Dos empaquetados del mismo commit dan la misma lista de archivos con los mismos SHA-256.
- Electron tiene que estar entre las tres versiones mayores con soporte. La 34.5.8 instalada salió
  el 4 de junio de 2025 y ya no lo está; la estable de hoy es la 45.8.2. Si nadie la subió antes, se
  sube aquí y se repiten las pruebas de `validacion-y-medidas.md`.

**No hacer.** Firmar, publicar ni meter motores ya preparados: son de esta tarjeta.

**Cierre.** El comando de arriba y `node tools/package/check-package.mjs`. En Windows Sandbox sin
red: instalar, importar, cortar y exportar. Elegir una carpeta con archivos no deja seguir.

```check
file apps/desktop/electron-builder.yml
contains apps/desktop/package.json "electron-builder"
file tools/package/components.json
file tools/package/check-package.mjs
```

### [ ] Fase 3: preparar el motor desde la app

**Objetivo.** «Preparar» trae y comprueba lo que falta, se detiene y sigue donde iba, y después no
hace falta conexión.

**Cambios.** `apps/desktop/src/main/services/engine-install.ts` (nuevo), por cada pieza que no viaja
con la app:

| Momento | Regla |
| ------- | ----- |
| Antes | Dice lo que se baja y lo que ocupará. Pide libre la suma de los dos más 1 GB; si no cabe, cuánto falta |
| Bajar | Cada pieza a `<nombre>.part`, con `Range`. Si falla, reintenta a los 2, 8 y 30 s |
| Detener, cerrar la app o perder la red | El `.part` se queda y «Seguir» continúa en su byte. Si el servidor cambió el archivo, esa pieza empieza de cero |
| Comprobar | SHA-256 de cada pieza. Si no coincide, se borra y se baja una vez más; a la segunda para y la nombra |
| Activar | Se abre en `<versión>.tmp`, procesa un cuadro de prueba y solo entonces toma su nombre. Hasta ahí manda el motor anterior |
| Pieza del dueño (`vendor`) | Enseña su licencia y baja de su sitio al aceptarla |
| Pieza `manual` | Dice qué bajar, de dónde y en qué carpeta dejarla, y la comprueba igual |
| Equipo sin conexión | «Usar una carpeta» lee las mismas piezas de un disco, con las mismas comprobaciones |

- Avance por bytes: «Bajando 640 MB de 1,6 GB · ≈ 4 min», «Comprobando», «Instalando». Mientras, se
  sigue editando.
- `features/engine/EngineSetup.tsx` (nuevo) lo enseñan la pestaña IA y Ajustes › Modelos de IA,
  montado desde `app/`.
- Solo `https` y solo las direcciones del manifiesto, que viaja con la app. Al abrir un paquete,
  ninguna ruta sale de su carpeta.
- Una versión nueva de la app baja solo las piezas cuyo SHA-256 cambió. Las `bundled` no se bajan:
  si lo son todas, el motor nace preparado.

**No hacer.** Bajar nada sin que la persona lo pida. Consultar la red al arrancar.

**Cierre.** `pnpm exec vitest run engine-install EngineSetup` contra un servidor local: corte a
mitad, byte cambiado, servidor sin `Range`, disco lleno y cierre de la app. Con la red cortada
después de preparar, una mejora termina.

```check
file apps/desktop/src/main/services/engine-install.ts
tested apps/desktop/src/main/services/engine-install.ts
file apps/desktop/src/renderer/features/engine/EngineSetup.tsx
tested apps/desktop/src/renderer/features/engine/EngineSetup.tsx
```

### [ ] Fase 4: licencias a la vista

**Objetivo.** Todo lo que viaja o se baja dice de quién es y con qué licencia.

**Cambios.**
- `tools/package/build-notices.mjs` (nuevo) junta npm, Python, tipografías, `components.json` y los
  modelos en un archivo con el texto entero de cada licencia. Falla si falta uno o si no se puede
  repartir con GPL-3.0. Corre dentro del empaquetado.
- FFmpeg lleva GPLv3: versión exacta, opciones con que se compiló y el código fuente de esa misma
  compilación, guardado junto al instalador. VapourSynth, sus complementos y NVIDIA, con sus
  condiciones.
- Ajustes › Acerca de abre «Licencias» (`features/settings/LicensesView.tsx`, nuevo): nombre,
  versión, licencia y texto. Un modelo que añadió la persona dice «Licencia sin comprobar».

**No hacer.** Escribir la lista a mano. Dar por buena una licencia que no se leyó.

**Cierre.** `node tools/package/build-notices.mjs` y `pnpm exec vitest run LicensesView`. Quitar la
licencia de una pieza rompe el empaquetado.

```check
file tools/package/build-notices.mjs
file apps/desktop/src/renderer/features/settings/LicensesView.tsx
tested apps/desktop/src/renderer/features/settings/LicensesView.tsx
```

### [ ] Fase 5: abrir con, actualizar y quitar

**Objetivo.** enhancr aparece en «Abrir con», se actualiza instalando encima y se quita sin llevarse
trabajo.

**Cambios.**
- `apps/desktop/installer/setup.nsh` (nuevo) registra `.mp4`, `.mkv`, `.mov`, `.avi`, `.webm` y
  `.m4v` solo en `OpenWithProgids`. No vale `fileAssociations` de `electron-builder`: escribe
  también el programa predeterminado de la extensión. Lo abierto llega por `escritorio-nativo.md` y
  pasa por `app.addRecentDocument`.
- **Instalar encima** conserva ajustes, proyectos, motor y modelos preparados. Acerca de dice la
  versión y enlaza a las descargas; la app no la busca sola.
- **Quitar** no toca proyectos, material, exportaciones ni originales, y dice dónde quedan. Pregunta
  aparte por el motor y los modelos, con sus GB; los ajustes se quedan.
- `tools/package/clean-windows.mjs` (nuevo) abre Windows Sandbox sin red, con el instalador en solo
  lectura.

Se prueba en cuatro sitios: ahí, sin tarjeta; en una cuenta nueva de Windows con espacio y tilde en
el nombre, preparando el motor; encima de la versión anterior, con un proyecto a medias; y con el
motor pero sin modelos.

**No hacer.** Cambiar el programa predeterminado. Borrar una carpeta por su nombre sin mirar qué
contiene.

**Cierre.** En los cuatro sitios: clic derecho en un `.mkv`, «Abrir con», enhancr, cortar, exportar
y quitar. Los proyectos y los originales tienen los mismos SHA-256 que antes de quitarla.

```check
file apps/desktop/installer/setup.nsh
file tools/package/clean-windows.mjs
matches apps/desktop/src/main /addRecentDocument/
```
