---
name: ui-design
description: Estándar de diseño de interfaz para una herramienta de escritorio densa — marco y superficies con elevación real, estados neutros, un solo acento, radio concéntrico, tipografía, densidad, bandas, foco interior, superposiciones sólidas y tokens en tres capas. Usar al crear, cambiar o revisar cualquier cosa visible, un componente, un token, un tema, una pantalla o una interacción.
---

# UI design

Una herramienta de escritorio no es una página web con formularios. Se usa horas seguidas, con
teclado, en paneles que el usuario dimensiona. El estándar es el de las herramientas de
producción actuales: un **marco** quieto, el trabajo en **superficies claras de elevación**,
estados en gris, un solo acento y respuesta inmediata.

Cómo se escribe el archivo del componente vive en `react-components`. Aquí: cómo se ve, cómo
se arma y cómo se usa.

## Principios

1. **Elevación real, nunca dos capas del mismo color.** Marco, paneles, tarjetas, controles y
   capas flotantes se distinguen por escalón de tono y hueco, nunca por saturar de líneas ni
   apoyar un elemento sobre el mismo fondo.
2. **El contenido gana; el cromo cede.** El medio o documento activo tiene el contraste más
   alto. El marco y los controles secundarios bajan un escalón.
3. **Estados en gris.** Puntero, seleccionado y activo son pasos neutros distinguibles. El
   acento no marca estado de selección: solo la acción primaria, lo encendido (casilla,
   interruptor), la marca y el foco.
4. **Superficies sólidas, tono de control para controles.** Paneles, grupos, menús, desplegables
   y diálogos son superficie sólida. Nada de vidrio, desenfoque ni gradientes decorativos.
5. **Un valor por decisión.** Alturas, radios, huecos, anchos, colores y tiempos salen de una
   escala con nombre. Ningún número suelto ni hex en un componente.
6. **El teclado es el camino.** Todo se alcanza y se opera sin ratón; el foco siempre se ve y
   nunca sale de la caja del control.
7. **Lenguaje llano, básico a la vista.** Lo común siempre visible; lo técnico plegado bajo
   opciones avanzadas.
8. **Convención antes que invento.** Si el patrón ya existe en las herramientas que el usuario
   conoce, se copia su forma.

## Decisiones rápidas

| Pregunta                      | Respuesta                                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| ¿Dónde va un contenido?       | En su superficie de trabajo (panel o tarjeta) sobre el marco. Nunca tarjeta dentro de tarjeta.     |
| ¿Qué separa dos zonas?        | Hueco y salto de tono entre zonas; línea hairline de 1 px solo cuando dos regiones del mismo tono se tocan o hay divisor. |
| ¿Radio?                       | Control y fila 3–6 · tarjeta y menú 8–10 · diálogo y aviso 12 · compacta 0 en paneles.            |
| ¿Sombra?                      | Solo lo que flota (desplegable, menú, popover, diálogo, aviso). Paneles y tarjetas nunca llevan.   |
| ¿Altura?                      | Control 28–32 · fila 24 · barra de título 36–40 · control en diálogo 32.                           |
| ¿Texto base?                  | 12–13 px, una sola familia en toda la interfaz; monoespaciada solo para rutas/código si aplica.    |
| ¿Color de un estado?          | Neutro: velo al apuntar, un paso más para seleccionado. Nunca el acento.                           |
| ¿Elegir un valor guardado?    | Desplegable flotante con valor elegido y check; si excede 10 opciones, con búsqueda.               |
| ¿Confirmar?                   | Solo lo irreversible, en un diálogo de alerta sin icono. Lo reversible se hace directo.            |
| ¿Avisar?                      | Efímero: aviso flotante. Permanente: estado o registro en su fila.                                 |

## Referencias

Cargar la del área que se toca; cada una es completa en lo suyo.

| Archivo                                     | Cubre                                                                                    |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [visual.md](references/visual.md)           | color, contraste, superficies, bordes, sombras, radio, tipografía, iconos, movimiento    |
| [layout.md](references/layout.md)           | marco, paneles, bandas, densidad, ritmo, encoger y desplazar                             |
| [components.md](references/components.md)   | capas, variantes, estados, foco, marcado, roles, teclado y tablas                        |
| [interaction.md](references/interaction.md) | superposiciones, diálogos, menús, teclado, avisos y destrucción                          |
| [tokens.md](references/tokens.md)           | capas de tokens, nombres, escalas, densidad y temas                                      |

## Señales de pantalla mal hecha

Si aparece una, la pantalla está mal antes de mirar nada más:

- Dos capas contiguas con el mismo color de fondo donde los elementos se pierden.
- Selección o fila activa en color de acento; más de un acento.
- Anillo de foco por fuera de la caja (`outline`), o borde que cambia de grosor al enfocar.
- Vidrio, desenfoque, gradientes decorativos o sombras en tarjetas/barras fijas.
- Radios fuera de la escalera o mismo radio en padre e hijo.
- Un diálogo abierto sobre otro; icono decorativo en un diálogo de alerta.
- Cromo que envuelve a dos líneas: barra de título, bandas o botones.
- Animación lenta (> 200 ms) o en acciones repetidas cien veces al día.

## Antes de cerrar

- [ ] Cada nivel tiene elevación visible en oscuro, claro y alto contraste.
- [ ] Cada valor sale de una escala con nombre: altura, radio, hueco, ancho, color, tiempo.
- [ ] Estados en gris; acento solo en primaria, encendido, marca y foco.
- [ ] Superficies sólidas; sombra solo en lo que flota.
- [ ] Cada banda: altura por token, una línea, contenido centrado en vertical, relleno por token.
- [ ] Cada componente revisado en claro, oscuro, alto contraste y densidad compacta.
- [ ] Contraste medido: texto 4.5:1 (7:1 en alto contraste); foco, iconos y bordes interactivos 3:1 (4.5:1 en alto contraste).
- [ ] Todo operable con teclado; foco dentro de la caja; el foco vuelve al cerrar una capa.
