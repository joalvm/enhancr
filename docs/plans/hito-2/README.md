# Hito 2. Editor de vídeo local

Un editor para cualquier tipo de vídeo, gratuito, sin cuenta y sin subir archivos, con mejoras de
IA que corren en el equipo. Dos pantallas: **Inicio**, con los proyectos, y **Editor**. Todo lo
demás se abre como modal sobre el editor. Cómo se ve y se comporta: [`docs/DESIGN.md`](../../DESIGN.md).

**Primera prueba de producto, al terminar el plan 21.** Abre dos vídeos de distinta cadencia, corta
al fotograma, cambia el formato, ajusta el encuadre, cierra a la fuerza, recupera y exporta un MP4.
El primer y el último fotograma de cada corte son los que enseñaba el visor. Todo con la IA apagada
y sin conexión. Si falla, se resuelve antes de seguir.

**Editor completo, al terminar el plan 10.** El mismo montaje con fotogramas clave, una imagen
encima, un título, música, un tramo a otra velocidad, color, una transición y una mejora de IA en un
solo clip. Se deshace un corte, se cierra, se reabre y se exporta lo que se vio.

## Planes, en orden de construcción

El número identifica, no ordena: ordena la tabla. «Requiere» decide cuándo arrancar y todo lo que
nombra debe estar integrado en `main`.

| Id | Plan | Entrega comprobable | Requiere | Estado |
| -- | ---- | ------------------- | -------- | ------ |
| 1 | [Cimientos](cimientos-del-editor.md) | Proyecto, bloques, planificador y composición | — | hecho |
| 2 | [Opciones individuales](opciones-individuales.md) | Ocho mejoras con límites y motivos | — | hecho |
| 16 | [Pruebas previas](pruebas-previas.md) | Cuatro mediciones con umbral: sonido en los cortes, compositor, motor y tira | 1, 2 | pendiente |
| 17 | [Contrato del proyecto](contrato-del-proyecto.md) | Tiempo exacto, encuadre sin tope, IA por clip, salida aparte y migración | 16 | pendiente |
| 3 | [Medios y lienzo](medios-y-lienzo.md) | Vídeo, imagen y audio de cualquier origen; formato, fondo y márgenes | 17 | pendiente |
| 18 | [Compositor](compositor.md) | Un solo pintor para el visor y el archivo | 17 | pendiente |
| 4 | [Pantalla del editor](pantalla-del-editor.md) | Inicio, medios, línea de tiempo, reproducir, encuadrar y guardar | 3, 18 | pendiente |
| 19 | [Panel de opciones](panel-de-opciones.md) | Todas las opciones a la derecha, en pestañas según lo elegido | 4 | pendiente |
| 20 | [Corte al fotograma](corte-al-fotograma.md) | Zoom a un fotograma, tira real, cambios de imagen y aviso de restos | 4 | pendiente |
| 6 | [Exportar y proyectos](exportar-y-proyectos.md) | Modal de exportar, Inicio completo y fuera la cola | 4 | pendiente |
| 21 | [Proyecto a salvo](proyecto-a-salvo.md) | Guardado solo, respaldo, recuperación y archivos perdidos | 6 | pendiente |
| 5 | [Procesado visible](procesado-visible.md) | IA por clip con tiempo estimado, detener y comparar | 6, 19 | pendiente |
| 7 | [Fotogramas clave](fotogramas-clave.md) | Movimiento por propiedad | 19 | pendiente |
| 8 | [Audio](audio.md) | Volumen, música, voz, onda y mezcla | 19 | pendiente |
| 22 | [Capas](capas.md) | Imágenes y vídeos encima, mezcla, recorte y máscara | 19 | pendiente |
| 24 | [Color](color.md) | Filtros, LUT, color, luz y curvas | 19 | pendiente |
| 23 | [Velocidad](velocidad.md) | De 0,1 a 10×, marcha atrás, congelar y cámara lenta fluida | 19, 5 | pendiente |
| 9 | [Texto](texto.md) | Títulos con estilo, iguales en el visor y en el archivo | 22 | pendiente |
| 25 | [Transiciones y animaciones](transiciones-y-animaciones.md) | Entre clips, y al entrar y salir | 9 | pendiente |
| 11 | [Ajustes y modelos](ajustes-y-modelos.md) | Ajustes por secciones, con los modelos dentro | 6 | pendiente |
| 13 | [Preajustes propios](preajustes-propios.md) | Guardar y reutilizar combinaciones de mejoras | 5, 11 | pendiente |
| 10 | [Validación y medidas](validacion-y-medidas.md) | Montaje completo, límites y rendimiento | 5, 7, 8, 21, 23, 24, 25 | pendiente |
| 12 | [Accesibilidad](accesibilidad.md) | Todo con teclado, foco, contraste y anuncios | 10, 11, 13 | pendiente |
| 14 | [Escritorio nativo](escritorio-nativo.md) | Barra de tareas, avisos, apertura y ventana | 12 | pendiente |
| 15 | [Instalador](instalador.md) | Paquete para Windows y preparación del motor | 14 | pendiente |

La IA nueva (subtítulos, sonido limpio, quitar el fondo y estabilizar) es el
[hito 3](../hito-3/README.md).

## Decisiones compartidas

- **Lo que se ve es lo que sale.** `@enhancr/compositor` pinta el visor y el archivo con el mismo
  código. Medido el 22 de diciembre de 2026 con tres capas, giro, opacidad y color en una RTX 3060 Ti:
  74,7 fps a 1080p y 27,9 a 4K, contra 41,7 y 14,5 con filtros de ffmpeg. Es una pasada con vídeo
  sintético: el plan 16 la repite con material real. Python se queda con el motor de IA.
- **Corte exacto.** Un clip guarda el inicio en la fuente sin redondear, su largo en fotogramas del
  montaje y su velocidad. Una sola función decide qué fotograma se ve, y la usan la tira, el visor y
  el archivo. Dividir, recortar o acelerar no cambia ningún fotograma que ya se veía.
- **Las opciones viven solo en el panel derecho**, en pestañas según lo elegido. La lista completa de
  controles y rangos está en `docs/DESIGN.md`. Cada plan suma su pestaña cuando la entrega: nunca hay
  una vacía ni un «próximamente».
- **Pantalla limpia.** Cada cosa a la vista se justifica. Lo demás se agrupa en menús, pestañas o
  modales, sin quitar funciones.
- **Formato aparte de tamaño.** El editor decide la forma del lienzo, su fondo y el encuadre. El
  tamaño y los fotogramas por segundo del archivo se eligen al exportar.
- **Exportar bloquea el editor** y no deja lista, cola ni historial. Congela la versión visible.
- **La IA se pide.** Vive en cada clip, dice cuánto tarda, empieza al pulsar, se detiene de verdad y
  procesa solo lo que el clip usa. Encuadre, color, texto y mezcla se aplican después y nunca obligan
  a reprocesar. Un límite de IA no impide editar ni exportar.
- **Lo de encima sigue al clip** sobre el que empieza; la música importada se queda donde está.
- **Un gesto, un paso de historial.** Deshacer y rehacer duran la sesión.
- **Versiones.** Cada plan que añade datos persistentes sube `schemaVersion` una vez, con migración
  desde cualquier documento anterior, copia previa recuperable y escritura atómica. Una versión
  antigua de la app rechaza un documento nuevo sin escribirlo.
- UI en español e inglés. Importaciones entre funciones del editor mediante la composición en
  `app/`, interfaces públicas y estado de `shell/` según `docs/ARCHITECTURE.md`. Cada cambio visible
  incluye teclado, foco, error, vacío, temas y densidades. El plan 12 verifica el conjunto.

Fuera a propósito: curvas de velocidad, ruedas de color, efectos, stickers, plantillas, avatares,
retoque de rostro, voces generadas, multicámara, nube y cuentas.

## Construcción con agentes

Reglas específicas de este hito. Sustituyen aquí la espera por número y la verificación completa
por fase de `git-workflow` y `plan-execution`. Evitan repetir compilaciones y pruebas del repo
por cada tarea. Se conserva la verificación completa de cada PR. Una fase es una tarea.

1. **Orquestador.** Si usas `ORQUESTA`, aplica `orchestrate` para dirigir y `plan-builder`
   para construir. Todos activan `caveman`. Solo el orquestador puede lanzar agentes.
   Lee el índice y revisa la última evidencia de `main`. Registra SHA base, plan, rutas,
   contratos, exclusiones y pruebas. Si no hay
   evidencia del punto de partida, verifica una vez y comparte el resultado. Asigna un constructor
   por plan listo según cuota y dependencias, con rama local y worktree propios desde
   `origin/main` actualizado. El constructor debe tener modelo inferior y menor esfuerzo de
   razonamiento que el orquestador. Si no se pueden asegurar ambos, no se lanza. Preparar
   por worktree dependencias y entorno Python. Aislar datos de sesión, proyectos de prueba y
   temporales. No usar el perfil real ni compartir escrituras de caché, motores o salidas.
2. **Paralelismo.** Tras 17 pueden avanzar 3 y 18. Tras 4, los planes 19, 20 y 6. Tras 19, los
   planes 5, 7, 8, 22 y 24, que llenan pestañas distintas del panel. Compara primero las rutas
   reales: `project.ts`, `scene.ts`, `editor.json` y `schemaVersion` los tocan casi todos, y dos
   planes a la vez no pueden subir la misma versión: la segunda rama en integrar toma la siguiente.
   Un solo dueño por
   contrato, archivo de traducciones, esquema derivado y recurso de GPU. Si se solapan, separa
   tareas o serializa. Trabaja con un constructor a la vez salvo que el usuario amplíe el límite.
   El orquestador prepara los casos adversariales mientras tanto.
3. **Constructor.** Avanza una fase por vez. Lleva fuera del árbol una relación fase, SHA y
   pruebas. Continúa con la primera fase sin commit en ese registro aunque las marcas del plan
   sigan pendientes hasta el arbitraje. Antes de escribir, confirma que los
   `check` distinguen el cambio en su base. Prueba de comportamiento en rojo, cambio mínimo,
   prueba verde, formato y lint de rutas propias. Usa `pnpm exec vitest run <test>` o
   `.venv/Scripts/python.exe -m pytest -q <test>` dentro de `backend/` para Python. Las rutas
   de Vitest se interpretan desde la raíz. Los cierres con suites completas o pruebas manuales
   corresponden al orquestador. Para mediciones, el constructor puede ejecutar el caso propio.
   Para formato y lint usa Biome en TS y Ruff en Python sobre rutas explícitas. Añade pruebas
   directas de contratos afectados. No ejecutes el cierre global. Un commit local por tarea,
   sin push, PR ni edición de índices comunes. Prohibido lanzar agentes o delegar. Entrega SHA,
   rutas, pruebas, resultados y dudas. Al entregar el plan, deja de escribir.
4. **Seguimiento.** Tras cada tarea, bloqueo o cambio de contrato, comunica el último SHA.
   Si una tarea larga no produjo otro commit, informa avance en el siguiente punto de control
   acordado al repartir el plan. El orquestador revisa el diff ya confirmado, prepara regresiones
   y detecta conflictos con otros planes mientras avanza el constructor. Evita sondeos continuos y escrituras simultáneas en el mismo worktree.
5. **Arbitraje.** Al recibir el plan, el orquestador intenta romper cada criterio, reproduce
   errores y asume la corrección de todos los pendientes de alcance. Integra las correcciones
   en el commit local de su tarea antes de publicar. Marca cada fase con su commit y actualiza
   el índice del hito y el general al consolidar la rama. Las marcas deben coincidir con los
   estados pendiente, en curso y hecho. No declara hecho un plan con casos sin resolver.
   Registra por separado solo hallazgos ajenos al plan.
6. **Cierre único.** Integra de uno en uno. Actualiza la base, resuelve conflictos y revisa
   `git diff --check origin/main...HEAD`, el diff íntegro, título y alcance. Ejecuta `pnpm verify`
   una vez sobre el resultado final. Añade `pnpm py:test:gpu` cuando cambie el procesamiento,
   composición o salida, y los casos de integración de cada fase en `pnpm dev` o la instalación.
   Comprueba qué pruebas se ejecutaron realmente. Una prueba omitida o un entorno ausente queda
   pendiente. Anota SHA de base y punta, comandos, resultados y evidencia visual. Si cambian los
   SHA, revalida la integración. Sin cambios, reutiliza la evidencia. Si una comprobación manual
   solo era posible en una fase intermedia, hacerla sobre ese commit mientras el constructor
   avanza y verificar el recorrido que la sustituye en el resultado final.
7. **Publicación.** Solo tras cierre verde y autorización de publicación, un PR por plan contra
   `main`. Un commit por tarea en la rama. Squash al integrar deja un commit por plan en `main`.
   El siguiente plan dependiente parte del resultado fusionado.

### Qué se comprueba una sola vez

| Momento | Responsable | Evidencia |
| ------- | ----------- | --------- |
| Durante cada tarea | Constructor | Prueba del cambio, formato y lint de sus rutas. Incluir el contrato consumidor si cambia la interfaz |
| Al recibir cada SHA | Orquestador | Diferencia revisada, comportamiento que intentará romper y conflictos previsibles |
| Con el plan consolidado | Orquestador | Revisión completa, pruebas de regresión, `pnpm verify` y los recorridos específicos |
| Antes del push | Orquestador | SHA vigente, un commit por tarea y ningún pendiente de alcance |

No repetir `typecheck` global tras cada edición ni mutar mecánicamente todo el cableado. Reservar
las mutaciones para decisiones de alto riesgo como límites de corte, mezcla, identidad de caché
y eliminación de archivos. Si el constructor modifica un contrato y necesita comprobar tipos,
verificar los paquetes afectados antes de continuar. Usar `pnpm verify` para la cobertura global.

### Datos del encargo

En `ORQUESTA`, usa el formato de `orchestrate`. Incluye enlace al plan y a esta sección, SHA base,
worktree, rutas exclusivas, contratos compartidos y responsables, pruebas focalizadas y permiso
de commit local por fase. El orquestador asume las correcciones tras la entrega y resuelve los
fallos de CI. Si faltan permisos de fusión, continúa con los planes independientes disponibles.

`pnpm plans` solo inspecciona bloques marcados. El orquestador comprueba también el estado de
las filas y los resultados observables. `tested` busca nombres en tests y admite coincidencias
accidentales. Acompañarlo con una prueba específica. Los cierres de cada fase describen lo que
hay que demostrar, el cierre global se ejecuta una vez. Comparar tiempo de espera, fallos tardíos
y repeticiones tras los primeros dos PR antes de endurecer el ciclo.

## Deudas y responsables

- **17** asume la restricción de tamaño y cadencia entre medios, la validación de intervalos y la
  identidad de receta. **18** asume los códecs de software, el corte de audio repetido y los archivos
  a medias. **21** asume el autoguardado. **5** asume la validez de opciones por medio, el inventario,
  la suspensión, la falta de disco y la detención. **6** asume la cola, el estado y registros de
  salida y los comandos IPC. **10** mide antes de optimizar.
- Los planes 17, 18, 19 y 6 retiran archivos que los planes 1 y 2, ya hechos, comprueban. Cada uno
  corrige esas líneas del plan hecho en el mismo commit que retira el archivo.
- Conservar `job.ts` mientras siga siendo necesario. Separarlo cuando lo justifique un cambio
  funcional. Si un plan sustituye una garantía anterior, actualizar su comprobación y conservar
  una prueba equivalente. No borrar la evidencia histórica para conseguir un verde.

### Estado heredado al terminar los planes 1 y 2

Estas observaciones describen la base anterior al plan 3. Al cerrar cada plan, retirar del índice
las saldadas y conservar su contexto en el documento de origen. No son requisitos de compatibilidad.

**Cimientos**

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

**Opciones individuales**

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
- Los planes ya hechos se quedan con sus fases marcadas, y `pnpm plans` los vuelve a
  evaluar en cada `pnpm verify`: cuando un plan cambie lo que una de sus líneas afirma, se corrige
  esa línea del plan hecho, o se decide que el gate deje de mirar los planes en `hecho`.
