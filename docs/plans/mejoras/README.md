# Hito: mejoras

Lo que hace la app más útil tras el rediseño: diálogos al sistema nuevo, accesibilidad de las
piezas nuevas, integración con Windows, un editor de cortes, recetas propias y lotes, y un instalador. Todos
parten de `main` con el hito `rediseno` ya cerrado: tocan los mismos archivos
de la cola, del contrato de trabajos y de los textos.

| Orden | Plan                                           | Entrega                                                                                                                                                                                                   | Prerrequisitos                                                    | Estado    |
| ----- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------- |
| 1     | [ajustes-y-modelos.md](ajustes-y-modelos.md)   | Un control de tema, cada dato en un sitio, Ajustes en cuatro grupos, Modelos explica y muestra la preparación, aviso de primera preparación en el paso                                                    | `rediseno` cerrado                                                | pendiente |
| 2     | [accesibilidad.md](accesibilidad.md)           | Contraste medido de las piezas nuevas, vacíos de una idea, un anuncio por trabajo, atajos a la vista                                                                                                      | `ajustes-y-modelos` (la lista de atajos va en sus grupos)         | pendiente |
| 3     | [escritorio-nativo.md](escritorio-nativo.md)   | Progreso en la barra de tareas, aviso del sistema al terminar, abrir con enhancr, la ventana recuerda su sitio                                                                                            | `rediseno` cerrado                                                | pendiente |
| 4     | [editor-de-cortes.md](editor-de-cortes.md)     | Modo Cortar: línea de tiempo con zoom hasta el fotograma, dividir, borrar, ajustar bordes, reordenar, unir otros vídeos, deshacer; el trabajo procesa solo lo que queda, con su sonido, con o sin mejoras | `rediseno` cerrado                                                | pendiente |
| 5     | [recetas-y-lotes.md](recetas-y-lotes.md)       | Guardar la receta como preajuste, elegirla, renombrarla y borrarla; encolar varios vídeos con la misma receta                                                                                             | `rediseno` cerrado                                                | pendiente |
| 6     | [instalador.md](instalador.md)                 | Decisión medida del runtime, `pnpm dist`, pantalla que guía sin runtime, asociaciones y actualizaciones                                                                                                   | `escritorio-nativo` fase 3 (para su fase 4)                       | pendiente |

El 1 y el 2 van seguidos. El 3 y el 4 no se pisan y pueden ir en paralelo, cada uno en su rama. El
5 va después del 4: los dos tocan `store/run-actions.ts`. El 4 pone sus atajos en la tabla del 2
si ya existe.
