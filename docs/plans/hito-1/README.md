# Hito 1: la base del editor

Lo que el editor necesita antes de tener pantalla: el proyecto con sus medios y su lienzo, el
material procesado por segmentos en la carpeta del proyecto, la exportación a un solo archivo y las
mejoras de IA como ocho opciones individuales. Cada plan salió de `main` con el anterior ya
fusionado y volvió a `main` con su propio PR, en squash: el de los cimientos en el PR #7 y el de
las opciones en el PR #8, los dos el 2026-12-19.

| Orden | Plan                                                 | Entrega                                                                                                                                                                        | Prerrequisitos | Estado |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------ |
| 1     | [cimientos-del-editor.md](cimientos-del-editor.md)   | Contrato del proyecto, proyectos en disco, material procesado por segmentos, composición y corte del audio, planificador de la GPU, exportar desde main; sin tocar la interfaz | —              | hecho  |
| 2     | [opciones-individuales.md](opciones-individuales.md) | Ocho clases de paso en el contrato y en el backend; lista de ocho opciones con casilla y chevron; fuera `restore`; opción bloqueada con su motivo                              | —              | hecho  |

Las deudas que dejaron abiertas están en el índice del [hito 2](../hito-2/README.md).
