# Hito: editor

El rumbo nuevo de enhancr, decidido el 2026-12-06: un editor de vídeo básico con IA, gratuito y
local, sin cuentas ni telemetría, con el nivel de las funciones premium de CapCut. Primer alcance:
la pantalla estándar de editor, una línea de tiempo con zoom hasta el fotograma, cambiar la relación
de aspecto y reencuadrar, las mejoras de IA como opciones individuales, y el procesado automático
que se ve antes de exportar. Cada plan del hito sale de `main` con el anterior ya fusionado, y
vuelve a `main` con su propio PR, en squash. El hito `rediseno` ya está cerrado.

## Lo que manda en todo el hito

- Un proyecto abierto a la vez. La cola no existe: se exporta el proyecto y, mientras dura, el
  editor está bloqueado.
- El procesado es automático y por segmentos; su material se conserva hasta que se borra el
  proyecto.
- Deshacer y rehacer son de la sesión.
- El encuadre va después de la IA: moverlo no reprocesa.
- Las medidas van al final.

| Orden | Plan                                                                 | Entrega                                                                                                                                                                                      | Prerrequisitos                                     | Estado    |
| ----- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------- |
| 3     | [pantalla-del-editor.md](pantalla-del-editor.md)                     | Medios, escenario e inspector; línea de tiempo con zoom al fotograma; cabezal y reproducción; cortes con deshacer; exportar; lienzo y encuadre; diseño al día                             | 2                                                  | pendiente |
| 4     | [procesado-visible.md](procesado-visible.md)                         | El proyecto pide su procesado; lo hecho se ve en el escenario; estados en la línea de tiempo y en la opción; al cerrar se suelta lo que no se usa; fuera la vista previa por tramo          | 3                                                  | pendiente |
| 5     | [exportar-y-proyectos.md](exportar-y-proyectos.md)                   | Pantalla de Proyectos; diálogo de exportar con cancelar, confirmación y «Al terminar»; fuera la cola entera, de la pantalla, el contrato, main, el backend y los papeles                     | 4                                                  | pendiente |
| 6     | [validacion-y-medidas.md](validacion-y-medidas.md)                   | Un segmento es el mismo vídeo; tiempos y disco; reproducción; límites con su motivo                                                                                                         | del 2 al 5                                        | pendiente |
| 7     | [ajustes-y-modelos.md](ajustes-y-modelos.md)                         | Un control para el tema, cada dato en un sitio, Ajustes en cuatro grupos, Modelos explica y muestra la preparación, la opción avisa si su modelo se preparará la primera vez                 | 2 (los paneles) y 5 (el diálogo de exportar)       | pendiente |
| 8     | [accesibilidad.md](accesibilidad.md)                                 | Contraste medido de las piezas nuevas, un anuncio por cosa que termina o falla, atajos a la vista                                                                                           | 3, 4 y 7 (el grupo General)                        | pendiente |
| 9     | [preajustes-propios.md](preajustes-propios.md)                       | Guardar la cadena como preajuste, elegirlo, renombrarlo y borrarlo                                                                                                                          | 2 y 3                                              | pendiente |
| 10    | [escritorio-nativo.md](escritorio-nativo.md)                         | Avance en la barra de tareas, aviso del sistema al terminar o fallar, abrir con enhancr, la ventana recuerda su sitio                                                                       | 5 y 8 (los anuncios)                               | pendiente |
| 11    | [instalador.md](instalador.md)                                       | Decisión medida del runtime, `pnpm dist`, pantalla que guía sin runtime, asociaciones y actualizaciones                                                                                     | 10, fase 3 (para su fase 4)                        | pendiente |

Del 3 al 6 van en orden: cada uno monta sobre el anterior. Del 7 al 9 son pulido del editor y
pueden ir en cualquier orden entre sí, respetando sus prerrequisitos.

## De dónde viene

Los planes del hito `mejoras` se revisaron con este rumbo:

- `editor-de-cortes.md` lo absorbe `pantalla-del-editor`: la línea de tiempo con zoom hasta el
  fotograma, dividir, recortar, reordenar y deshacer, los atajos y la tabla de librerías. Sus fases
  de cortar dentro de un trabajo y enviarlo a la cola ya no sirven.
- `recetas-y-lotes.md` se queda en `preajustes-propios`, con lo de guardar, elegir, renombrar y
  borrar preajustes. Los lotes salen: quien quiere la misma cadena en otro vídeo abre otro
  proyecto y elige el preajuste.
- `ajustes-y-modelos.md`, `accesibilidad.md`, `escritorio-nativo.md` e `instalador.md` se
  conservan, reescritos donde hablaban de la cola.

## Deudas

- Mientras la cola vieja siga viva, ella y el planificador piden la misma GPU: el backend responde
  `busy` y el planificador reintenta. Lo cierra `exportar-y-proyectos`.
- `packages/contracts/src/job.ts` cambia de nombre cuando los planes que lo citan ya no existan:
  los pasos pasan a `step.ts` y la salida a `output.ts`.
- Lo que digan las medidas de `validacion-y-medidas`: `BLOCK_SECONDS`, `HANDLE_FRAMES`, la copia
  H.264 de cada segmento y el motor del reproductor.

Abiertas por el plan de los cimientos, ya hecho:

- `codec_family` (`jobs/encoder_select.py`) nombra `libx264` y `libx265` como `vp9`: busca
  `h264` en `libx264`. Con codificador de software, el mux no aplica las reglas de HEVC.
- El máster de un bloque no se vigila contra quedarse sin disco como las pasadas guardadas: solo el
  fallo propio de ffmpeg lo detiene.
- Un bloque en marcha no se puede cancelar desde la app: no hay `blocks.cancel`; solo lo detiene el
  cierre del backend.
- `pnpm check` pasa pyright estricto a los tests que toca y casi ninguno lo pasa (70 errores en 12
  archivos, la mayoría anteriores al plan de los cimientos): `pnpm verify` solo revisa `src`, así
  que el lazo rápido da rojo sin que el cierre lo vea. Pendiente una decisión de herramienta: tests
  bajo pyright `standard` en la configuración, o anotarlos.
- El audio de cada clip se corta con `atrim` sobre el medio leído desde su principio, sin saltar: en
  un medio largo con muchos clips es trabajo repetido. Medir antes de cambiarlo.
- `export.stage` reutiliza las etapas de un trabajo de la cola (`engine | render | mux`), aunque una
  exportación solo tiene `render`.
- Una exportación no comprueba que los bloques del disco sean de la receta vigente: el pedido no la
  lleva. Lo garantiza el planificador, que es quien nombra la receta al pedir cada bloque.
- El backend no valida que un clip acabe después de empezar (`sourceEnd > sourceStart`): lo impide
  el contrato en main; si llegara, VSPipe lo dice con un error poco claro.
- El lienzo de un proyecto tiene que ser del tamaño y la cadencia de sus medios: el backend rechaza
  el resto. No hay bandas negras entre medios distintos, solo por un `zoom` menor que 1.
- El planificador no impide la suspensión mientras hace bloques, ni mientras el backend compone una
  exportación: `powerSaveBlocker` solo escucha a la cola. Lo enchufa `procesado-visible`, que es
  quien le da llamador.
- `processing:state` no distingue el bloque que está en la tarjeta del que espera a que se libere:
  con la cola vieja viva puede esperar mucho. Si la píldora tiene que decirlo, el estado gana un
  campo.
- `processing:inventory` dice si cada bloque está hecho y nada más: el escenario necesita además el
  archivo de la copia para reproducirlo. La respuesta crece en `procesado-visible`.
- El despachante de `ipc.ts` (`run`) no tiene prueba porque importa `electron`: un prefijo mal
  escrito cae en «Unhandled command» y solo se ve a mano. Es igual para `jobs:`, `project:`,
  `queue:` y `export:`.
- El estado del procesado se emite uno por cada evento de progreso, como hace la cola con sus
  trabajos. La foto pesa poco; si el timeline lo nota, el muestreo se hace en main.
- Para `procesado-visible`: el renderer no calcula receta ni carpeta. Nombra cada bloque por su
  medio y entrega la cadena; main resuelve la huella y la carpeta.
- Mientras hay una exportación en marcha la fila es suya: `processing:setTarget` se rechaza y
  `processing:stop` no cambia nada. Al terminar, la fila queda vacía: el renderer vuelve a pedir
  su objetivo cuando oye que la exportación terminó. Lo maneja `exportar-y-proyectos`.
- Con la cola vieja viva hay dos «Al terminar»: el de una exportación solo se aplica si la cola no
  tiene un trabajo en la tarjeta cuando acaba, y la cola conserva el suyo. Una previsualización en
  curso no cuenta: su servicio no dice si trabaja.
- Las líneas de registro de una exportación (`export.log`) no llegan al renderer: el estado no
  lleva registro. Llega con el diálogo de exportar.
- Un archivo a medias queda en el disco si se cierra la app mientras componía una exportación hacia
  una carpeta que el proyecto nombre: al arrancar solo se barre la carpeta de salida de la app.

Abiertas por el plan de las opciones individuales, ya hecho:

- La categoría de modelo `restore` (`modelCategorySchema`, el catálogo del backend y la pantalla de
  modelos) nombra a la familia de denoisers. Renombrarla es un cambio de contrato y de catálogo que
  ningún plan pide.
- `shell/job-summary.ts` importa el barrel de `features/workspace` y reexporta `modelFor` a la cola
  vieja: transitorio hasta que la cola salga con `exportar-y-proyectos`.
- `packages/contracts/src/saved-chain.ts` solo existe para leer los proyectos que una versión
  anterior guardó con el paso agrupado: cada arreglo encendido vuelve como paso propio. Sale cuando
  ya no quede ninguno en disco. La cola vieja, en cambio, se descarta al leerse.
- Una opción encendida que dejó de servir al vídeo —se cargó otro, o su tamaño se pasó del tope— no
  se marca en su fila: solo lo dice el pie al mandar.
- A 1360×860 caben la tarjeta del vídeo y las ocho filas del inspector; en el tamaño mínimo de
  ventana (1024×640) el inspector se desplaza para enseñarlas todas.
- El import-linter solo vigila `plan.py` y `plan_inputs.py` frente a VapourSynth: `enhance.py`,
  `legs.py` y `sizing.py` pueden importarlo sin que ningún gate lo vea.
- El fixture `fake_runtime` vive dos veces (`test_plan.py` y `test_plan_classes.py`): un `conftest`
  lo tendría una vez.
