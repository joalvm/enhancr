# Hito 3. IA nueva en el editor

Cuatro funciones que en otros editores se pagan, hechas en el equipo y sin cuenta. Cada una es una
fila con casilla en el panel de opciones, con su tiempo estimado, su avance y su «Detener». Ninguna
hace falta para editar ni exportar.

**Prueba del hito.** Una entrevista grabada con el móvil: se le quita el temblor, se limpia el ruido
de la calle, se crean los subtítulos, se corrige uno a mano, se recorta el fondo de un clip y se
exporta el vídeo con su `.srt`. Se cierra, se reabre y todo sigue ahí. Sin conexión.

## Planes

Los cuatro requieren el [hito 2](../hito-2/README.md) terminado. No dependen entre sí.

| Id | Plan | Entrega comprobable | Requiere | Estado |
| -- | ---- | ------------------- | -------- | ------ |
| 1 | [Subtítulos](subtitulos.md) | Crearlos desde el audio, editarlos, importar y exportar `.srt` | hito 2 | pendiente |
| 2 | [Sonido limpio](sonido-limpio.md) | Quitar ruido de fondo, mejorar la voz, separar voz y música | hito 2 | pendiente |
| 3 | [Quitar el fondo](quitar-fondo.md) | Dejar solo a la persona o el objeto, en vídeo e imagen | hito 2 | pendiente |
| 4 | [Estabilizar](estabilizar.md) | Quitar el temblor sin volver a codificar | hito 2 | pendiente |

## Decisiones compartidas

- **Todo local, gratis y repartible.** Entra un modelo solo si su código y sus pesos permiten uso y
  reparto dentro de un proyecto GPL-3.0. Los pesos con licencia no comercial quedan fuera.
- **Mismo camino que las mejoras del hito 2.** Se pide, se estima, se ordena, se detiene y se guarda
  como material por medio y receta. El original no se toca y quitar la casilla lo devuelve.
- **El compositor pinta el resultado.** Una máscara o un movimiento se aplican al pintar; el sonido
  limpio entra como material de audio. El visor y el archivo comparten el resultado.
- **Los modelos se preparan desde Ajustes › Modelos**, la primera vez que hacen falta, diciendo antes
  tamaño y tiempo.
- **Sin tarjeta NVIDIA** cada función dice si puede hacerse con el procesador y cuánto tardaría, o
  queda bloqueada con su motivo.
- Se aplican las reglas de [construcción con agentes](../hito-2/README.md#construcción-con-agentes)
  del hito 2.
