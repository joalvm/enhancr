# Instalador para Windows y actualizaciones

## Dolor de hoy

enhancr solo corre desde el repositorio con `pnpm dev`. No hay empaquetado: ni `electron-builder`
ni `electron-forge` en ningún `package.json`, ni script `dist`. `services/runtime-paths.ts` ya
prevé la app empaquetada (`roots.resources`: busca `runtime/` y `backend/.venv/Scripts/python.exe`
junto a los recursos), pero nada los pone ahí. El runtime local pesa 8,4 GB:

| Carpeta              | Tamaño | Qué es                                                     |
| -------------------- | ------ | ---------------------------------------------------------- |
| `runtime/plugins`    | 7,4 GB | vs-mlrt con TensorRT y CUDA, LSMASHSource…                 |
| `runtime/models`     | 427 MB | modelos `.onnx`                                            |
| `runtime/bin`        | 332 MB | ffmpeg, ffprobe, compilador de motores                     |
| `runtime/engines`    | 156 MB | motores TensorRT de **esta** GPU: nunca viajan             |
| `runtime/vs-portable`| 132 MB | VapourSynth portable con su Python y `VSPipe.exe`          |

Sin runtime, Ajustes › Detalles técnicos marca las rutas como «No encontrado» y el primer segmento
falla con `unavailable`; nada guía a la persona.

## Ganancia

`pnpm dist` produce un instalador de Windows; la app instalada encuentra o consigue su runtime con
una pantalla que guía; los vídeos se abren con enhancr desde el Explorador; las versiones nuevas
llegan solas sin cortar una exportación.

## Fuera

- Firma de código (certificado de pago): la primera instalación mostrará el aviso de SmartScreen;
  se anota en la decisión de la fase 1.
- macOS y Linux: el runtime (TensorRT, VSPipe portable) es solo Windows hoy.

## Librerías antes que código

| Pieza          | Candidata          | Versión | Licencia | Publicada  | Decisión                                                                      |
| -------------- | ------------------ | ------- | -------- | ---------- | ----------------------------------------------------------------------------- |
| Empaquetar     | `electron-builder` | 26.18.0 | MIT      | 2026-12-03 | **entra**: NSIS, `extraResources`, `fileAssociations` y publicación en uno.   |
| Empaquetar     | `@electron-forge/*`| —       | MIT      | —          | no entra: varios paquetes y makers para lo mismo; NSIS por plugin aparte.     |
| Actualizar     | `electron-updater` | 6.8.11  | MIT      | 2026-12-03 | **entra en la fase 5** si la fase 1 elige GitHub Releases; si no, no entra.   |

Versiones exactas, sin `^`, leídas con `npm view` el 2026-12-06; se vuelven a leer al instalar.

## Dónde vive cada pieza

- La configuración del empaquetado es de la app: `apps/desktop/electron-builder.yml`.
- `dist` en la raíz llama al de la app, como `dev` y `build`.
- Qué falta del runtime ya lo sabe `systemInfoSchema` (`packages/contracts/src/engine.ts`); la
  pantalla que guía es del renderer.

## Fases

### [ ] Fase 1: decidir cómo viaja el runtime, con medidas

**Objetivo.** Un documento de decisión dice cómo llega el runtime a una máquina nueva, con los
tamaños medidos de cada opción y el motivo.

**Cambios.**

- `docs/decisions/runtime-distribucion.md` (nuevo). Mide qué parte de `runtime/plugins` usa de
  verdad el pipeline (las DLL que carga vs-mlrt con TensorRT frente a lo que sobra). Compara tres
  opciones:
  - (a) todo dentro del instalador (límite práctico de NSIS de 2 GB por archivo);
  - (b) instalador de la app y runtime descargado en el primer arranque, por partes, desde los
    adjuntos de una versión;
  - (c) instalador de la app y runtime en una carpeta que la persona elige.

  Decide también qué Python ejecuta el backend: el de `vs-portable` sirve, porque el paquete
  `pipeline` es stdlib salvo lo que corre VSPipe; probarlo. Y dónde se aloja (GitHub Releases u
  otro).

**No hacer.** No escribir configuración de empaquetado todavía.

**Cierre.** El documento tiene tabla de tamaños medidos, decisión y motivo; `pnpm verify` en verde.

```check
file docs/decisions/runtime-distribucion.md
```

### [ ] Fase 2: `pnpm dist` produce el instalador de la app

**Objetivo.** `pnpm dist` deja en `apps/desktop/dist/` un instalador NSIS que instala enhancr por
usuario, con el backend (`backend/src/pipeline`) en `resources/backend` y el intérprete que decidió
la fase 1. La app instalada arranca y conecta con el backend si el runtime está donde la fase 1
dice.

**Cambios.**

- `apps/desktop/package.json`: `electron-builder` 26.18.0 exacta en `devDependencies`; script
  `dist` (`electron-vite build && electron-builder`).
- `apps/desktop/electron-builder.yml` (nuevo): `appId`, `productName`, NSIS por usuario con
  carpeta elegible, `extraResources` del backend, icono.
- `package.json` (raíz): `dist`.
- `services/runtime-paths.ts`: el intérprete empaquetado según la fase 1; su test con
  `roots.resources`.

**No hacer.** No incluir `runtime/engines` nunca. No firmar.

**Cierre.** `pnpm verify` y `pnpm dist`. Instalar en una cuenta limpia de Windows y abrir: la
titlebar muestra el backend conectado (con el runtime puesto a mano donde diga la fase 1).

```check
file apps/desktop/electron-builder.yml
contains apps/desktop/package.json "electron-builder"
matches package.json /"dist":/
```

### [ ] Fase 3: sin runtime, la app guía

**Objetivo.** Si faltan VSPipe, ffmpeg o el intérprete, Proyectos deja paso a «Falta el motor de
proceso». Explica qué falta y ofrece lo que decidió la fase 1 («Descargar» con progreso, o
«Elegir carpeta», que guarda `paths.home`). Al completarse, el backend se reinicia y aparecen
Proyectos.

**Cambios.**

- `apps/desktop/src/renderer/features/setup/` (nuevo): la pantalla y su selector sobre
  `system-store` (qué falta), con la regla de vacío del diseño (icono en marco, título, frase, una
  acción primaria); `app/App.tsx` la muestra antes que Proyectos.
- Main: si la fase 1 elige descarga, un servicio que baja y verifica (`sha256`) las partes a
  `userData/runtime` y emite progreso por un evento del contrato; si elige carpeta, solo el
  diálogo y el guardado.
- Namespace `setup` en/es, registrado en `resources.ts`: `runtimeMissing` y sus textos.

**No hacer.** No bloquear Ajustes ni Modelos: siguen abriéndose.

**Cierre.** `pnpm verify`. Con la app instalada y sin runtime: la pantalla aparece y, al completar,
aparecen Proyectos.

```check
matches apps/desktop/src/renderer/features/setup /runtimeMissing/
matches packages/i18n/src/lang/es /runtimeMissing/
```

### [ ] Fase 4: abrir con enhancr desde el Explorador

**Objetivo.** El instalador registra enhancr para `.mp4`, `.mkv`, `.mov`, `.avi`, `.webm` y `.m4v`
(sin quitar la app predeterminada); cada vídeo abierto entra en la lista de recientes de la barra
de tareas. Requiere la fase 3 de `escritorio-nativo` (leer `argv`).

**Cambios.**

- `apps/desktop/electron-builder.yml`: `fileAssociations` con esas extensiones.
- Main: `app.addRecentDocument(ruta)` al abrir un vídeo (por diálogo, soltar o `argv`).

**No hacer.** No tomar la asociación predeterminada.

**Cierre.** `pnpm dist`, instalar, clic derecho en un `.mkv` › Abrir con › enhancr: el vídeo entra
en un proyecto; la lista de recientes lo muestra.

```check
contains apps/desktop/electron-builder.yml "fileAssociations"
matches apps/desktop/src/main /addRecentDocument/
```

### [ ] Fase 5: actualizaciones sin cortar una exportación

**Objetivo.** La app instalada busca versión nueva al arrancar y cada 6 h, la descarga en segundo
plano y ofrece «Reiniciar para actualizar» en la titlebar. Con una exportación o un procesado en
marcha, espera a que terminen. Solo si la fase 1 eligió GitHub Releases (u otro proveedor que
`electron-updater` admita).

**Cambios.**

- `apps/desktop/package.json`: `electron-updater` 6.8.11 exacta.
- `apps/desktop/src/main/services/app-updates.ts` (nuevo): envuelve `autoUpdater`; decide cuándo
  ofrecer el reinicio según el procesado y la exportación (función pura, probada).
- Contrato: evento `update:ready` y comando `update:install`; un `PillButton` en la titlebar.
- `electron-builder.yml`: `publish` con el proveedor elegido.

**No hacer.** No instalar nunca a mitad de una exportación ni sin que la persona lo pida.

**Cierre.** `pnpm verify`. Publicar una versión de prueba por encima de la instalada: aparece
«Reiniciar para actualizar» y, al pulsarlo, la app vuelve con la versión nueva.

```check
contains apps/desktop/package.json "electron-updater"
file apps/desktop/src/main/services/app-updates.ts
tested apps/desktop/src/main/services/app-updates.ts
file apps/desktop/tests/unit-node/services/app-updates.test.ts
```
