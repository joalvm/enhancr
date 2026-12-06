# Hito: rediseño

Lo que quedó tras llevar el editor, la cola y el primer uso a los boards del diseño
(`docs/DESIGN.md`). Cerrado el 2026-12-06: sus dos planes, `pulido-cola-y-errores` y
`pasadas-en-disco-y-flujos`, se terminaron y se borraron; su contenido queda en el historial de git.

## Deudas abiertas

Las que sus planes dejaron sin cerrar, para quien las tome:

- En tema claro, la etiqueta del escenario («Original 1080p») es ilegible: `PictureLabel` escribe
  con el color de texto del tema sobre una píldora oscura que es la misma en los dos temas
  (`--label`). Se pierde igual la etiqueta «Original» de la miniatura del detalle de la cola. Pide
  un color de texto que no dependa del tema.
- El nombre de un paso se recorta cuando el paso lleva ficha de cifra y el inspector tiene barra de
  desplazamiento: en cómoda a 1280 px «Suavizar movimiento» tiene 128,8 px y pide 129,6; en
  compacta tiene 96,8 px, y «Aumentar resolución» 103,4 de 129,2. Cambiar dónde va la ficha (a la
  línea del resumen, con el interruptor solo en la del nombre) es decisión de diseño.
- Si el backend muere con un trabajo a medias —la app se cierra a la fuerza, o el proceso cae—, la
  carpeta temporal del trabajo (`enhancr-*` en `%TEMP%`) se queda: nada la barre al arrancar y,
  con las pasadas en disco, puede ocupar gigas. Lo resuelve una barrida al arrancar de las carpetas
  que ningún backend vivo está usando.
