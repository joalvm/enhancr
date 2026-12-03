# Interaction

Superposiciones, diálogos, menús, teclado, avisos y acciones destructivas.

## Superposiciones

Elegir por necesidad, siempre en superficie sólida (sin vidrio ni desenfoque), borde sutil de
1 px y sombra de flotante:

| Necesidad                          | Pieza         | Abre                               | Cierra                          |
| ---------------------------------- | ------------- | ---------------------------------- | ------------------------------- |
| Nombrar control de icono           | tooltip       | reposo 400 ms; foco teclado 0 ms   | al salir, Escape                |
| Elegir valor de lista              | desplegable   | clic, ↓, Enter                     | elegir, Escape, clic fuera      |
| Ejecutar una orden                 | menú          | clic, ↓, menú contextual           | elegir, Escape, clic fuera      |
| Ajustar algo anclado a un control  | popover       | clic                               | Escape, clic fuera              |
| Detener la ventana                 | diálogo       | solo con motivo explícito          | Escape, sus botones             |

- Solo una capa flotante ligera abierta a la vez; Escape cierra y devuelve foco al disparador.
- Ningún diálogo sobre otro diálogo.

## Desplegables y menús

- Ancho mínimo igual al disparador. Opciones con título y frase breve de ayuda cuando aporta
  claridad; la elegida lleva check.
- Se anclan en la top layer (`popover="manual"` + CSS anchor positioning) y se voltean cerca
  del borde para no tapar el botón principal.
- Más de 10 opciones: incluir búsqueda inline.

## Diálogos

Un diálogo detiene la ventana. Solo entra por uno de cuatro motivos documentados:
`system-dialog`, `irreversible-confirmation`, `security-decision` o `short-config-form`.

- Una sola superficie continua, radio de diálogo (`12px`), relleno amplio, controles de 32 px.
- Pie con acciones alineadas al final: primaria sólida al extremo, secundaria en relleno.
- Diálogo de alerta sin icono decorativo; en acciones destructivas el foco inicial cae en la
  opción segura (cancelar).

## Avisos y errores

- Errores de proceso o red se traducen a partir de su `code` estable del contrato, nunca
  volcando mensajes técnicos crudos al usuario.
- El rojo pinta lo que ya falló o el verbo destructivo dentro de su diálogo de confirmación.
- Validar al salir o al enviar, nunca castigando cada pulsación de tecla.
