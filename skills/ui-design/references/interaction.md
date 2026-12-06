# Interaction

Superposiciones, vista previa y comparar, cola, errores, formatos y acciones destructivas. La
conducta completa de cada pantalla: `docs/DESIGN.md` → *Comportamiento*.

## Superposiciones

Superficie sólida, borde hairline, `shadow-float` o `shadow-modal`:

| Necesidad                       | Pieza       | Abre                             | Cierra                     |
| ------------------------------- | ----------- | -------------------------------- | -------------------------- |
| Nombrar un control de icono     | tooltip     | reposo 400 ms; foco teclado 0 ms | al salir, Escape           |
| Elegir un valor                 | `Select`    | clic, ↓, Enter                   | elegir, Escape, clic fuera |
| Ejecutar una orden              | `Menu`      | clic, ↓                          | elegir, Escape, clic fuera |
| Detener la ventana              | `Dialog`    | solo con motivo explícito        | Escape, sus botones        |

- `popover="manual"` en la top layer, anclado con CSS anchor positioning; se voltea cerca del
  borde y nunca sale de la ventana. Las listas que cuelgan de *Salida* abren hacia arriba para no
  tapar el botón principal.
- El disparador nunca es más ancho que su sitio: lo que no cabe se corta dentro, con `…`.
- Opciones con título y frase de ayuda; la elegida con check. Más de 10 → búsqueda.
- Una capa ligera a la vez; ningún diálogo sobre otro. Escape devuelve el foco al disparador.
- Un diálogo entra solo por `system-dialog`, `irreversible-confirmation`, `security-decision` o
  `short-config-form`. Pie con la primaria al extremo; en lo destructivo el foco inicial cae en
  *Cancelar*. Sin icono decorativo.

## Vista previa y comparar

- *Previsualizar* (P) procesa unos segundos desde la posición; la tira del visor dice
  *esperando*, el porcentaje, el tramo listo (`1.200–1.440`) o el fallo. El tramo se marca en la
  línea de tiempo.
- Lista la vista previa, el visor pasa a *Comparar*: `Compare` con el original a la izquierda del
  asa y el resultado a la derecha; `PictureLabel` nombra cada lado. *Original* y *Resultado*
  muestran uno solo.
- La vista previa ocupa la GPU antes que la cola: la cola espera, no se cancela.

## Cola

- *Añadir a la cola* no arranca nada; *Procesar ahora* (Ctrl ↵) la pone en marcha. Pausar retiene
  el trabajo en curso donde está; reanudar sigue desde ahí.
- La píldora de la titlebar y la tira bajo el visor muestran el trabajo en curso; la cola abierta,
  todos. El detalle muestra el trabajo elegido o, sin elección, el último que corrió.
- Acciones de una tarjeta según su estado (cancelar, reintentar, subir, mover al final, quitar)
  en su menú; *Quitar terminados* y *Al terminar* (nada, cerrar, suspender, apagar) en la
  cabecera.

## Errores y avisos

- Un error se muestra por su **código** estable del contrato (`jobErrorCodeSchema`), con el texto
  del namespace `errors` de `@i18n`, en el sitio del trabajo (detalle, tira del visor). El mensaje
  técnico crudo solo va en `title`.
- El texto dice qué probar, no qué pasó por dentro.
- El rojo pinta lo que ya falló o el verbo destructivo dentro de su confirmación.
- Validar al salir del campo o al enviar, nunca en cada tecla.

## Formatos

Todo con `Intl` en el idioma activo, desde `@i18n` (`formatFrameRate`, `formatSpeed`, `formatPercent`,
`formatInteger`, `formatDuration`…) o `renderer/media/format.ts` (`formatSize`):

| Dato                  | Forma                                     | Ejemplo (es)   |
| --------------------- | ----------------------------------------- | -------------- |
| Cadencia de un vídeo  | hasta 3 decimales                         | `23,976 fps`   |
| Velocidad de proceso  | exactamente 1 decimal                     | `18,4 fps`     |
| Tamaño                | GB con 2 decimales; MB con 1 (0 desde 100) | `10,3 MB`     |
| Fotogramas, enteros   | separador de miles del idioma             | `1.440`        |
| Porcentaje            | sin decimales                             | `42 %`         |

Estimaciones: el tiempo sale de la media de fps de trabajos anteriores en esta GPU y no aparece
sin historial; el tamaño, de bits por píxel del códec y la calidad.
