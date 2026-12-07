# Hito: editor

El rumbo nuevo de enhancr, decidido el 2026-12-06: un editor de vídeo básico con IA, gratuito y
local, sin cuentas ni telemetría, con el nivel de las funciones premium de CapCut. Primer alcance:
la pantalla estándar de editor, una línea de tiempo con zoom hasta el fotograma, cambiar la relación
de aspecto y reencuadrar, las mejoras de IA como opciones individuales, y el procesado automático
que se ve antes de exportar. Todos los planes parten de `main`, con el hito `rediseno` ya cerrado.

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
| 1     | [cimientos-del-editor.md](cimientos-del-editor.md)                   | Contrato del proyecto, proyectos en disco, material procesado por segmentos, composición y corte del audio, planificador de la GPU, exportar desde main; sin tocar la interfaz            | —                                                  | pendiente |
| 2     | [opciones-individuales.md](opciones-individuales.md)                 | Ocho clases de paso en el contrato y en el backend; lista de ocho opciones con casilla y chevron; fuera `restore`; opción bloqueada con su motivo                                           | —                                                  | pendiente |
| 3     | [pantalla-del-editor.md](pantalla-del-editor.md)                     | Medios, escenario e inspector; línea de tiempo con zoom al fotograma; cabezal y reproducción; cortes con deshacer; exportar; lienzo y encuadre; diseño al día                             | 1 y 2                                              | pendiente |
| 4     | [procesado-visible.md](procesado-visible.md)                         | El proyecto pide su procesado; lo hecho se ve en el escenario; estados en la línea de tiempo y en la opción; al cerrar se suelta lo que no se usa; fuera la vista previa por tramo          | 3                                                  | pendiente |
| 5     | [exportar-y-proyectos.md](exportar-y-proyectos.md)                   | Pantalla de Proyectos; diálogo de exportar con cancelar, confirmación y «Al terminar»; fuera la cola entera, de la pantalla, el contrato, main, el backend y los papeles                     | 4                                                  | pendiente |
| 6     | [validacion-y-medidas.md](validacion-y-medidas.md)                   | Un segmento es el mismo vídeo; tiempos y disco; reproducción; límites con su motivo                                                                                                         | del 1 al 5                                        | pendiente |
| 7     | [ajustes-y-modelos.md](ajustes-y-modelos.md)                         | Un control para el tema, cada dato en un sitio, Ajustes en cuatro grupos, Modelos explica y muestra la preparación, la opción avisa si su modelo se preparará la primera vez                 | 2 (los paneles) y 5 (el diálogo de exportar)       | pendiente |
| 8     | [accesibilidad.md](accesibilidad.md)                                 | Contraste medido de las piezas nuevas, un anuncio por cosa que termina o falla, atajos a la vista                                                                                           | 3, 4 y 7 (el grupo General)                        | pendiente |
| 9     | [preajustes-propios.md](preajustes-propios.md)                       | Guardar la cadena como preajuste, elegirlo, renombrarlo y borrarlo                                                                                                                          | 2 y 3                                              | pendiente |
| 10    | [escritorio-nativo.md](escritorio-nativo.md)                         | Avance en la barra de tareas, aviso del sistema al terminar o fallar, abrir con enhancr, la ventana recuerda su sitio                                                                       | 5 y 8 (los anuncios)                               | pendiente |
| 11    | [instalador.md](instalador.md)                                       | Decisión medida del runtime, `pnpm dist`, pantalla que guía sin runtime, asociaciones y actualizaciones                                                                                     | 10, fase 3 (para su fase 4)                        | pendiente |

El 1 y el 2 no se pisan y pueden ir en paralelo, cada uno en su rama. Del 3 al 6 van en orden:
cada uno monta sobre el anterior. Del 7 al 9 son pulido del editor y pueden ir en cualquier orden
entre sí, respetando sus prerrequisitos.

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
