---
name: plan-execution
description: Ejecuta una fase de un plan versionado — baseline reutilizable, primera fase sin marcar, check antes que código, TDD, escalera de gates sin repeticiones, verificación visual y un commit por fase. Usar antes de tocar código para cualquier tarea que venga de un plan.
---

# Plan execution

Una fase está hecha cuando una máquina comprueba que existe y alguien miró el resultado. Antes,
es una opinión.

## Antes del código

1. **Baseline.** Si la fase anterior cerró en verde y la base no cambió desde entonces, ese
   cierre **es** la baseline: no se repite. Si no, **verify** una vez con el árbol limpio y se
   anota lo que ya falla. Sin baseline, cualquier rojo posterior es tuyo.
2. Leer contexto, decisiones y criterios del plan, la fase entera y, de las siguientes, solo
   título y objetivo: explican por qué esta se corta donde se corta. Por rangos y con búsqueda;
   un archivo entero solo si se va a reescribir. Lo leído ocupa el contexto, y un reinicio obliga
   a releerlo.
3. En el índice del hito: ningún prerrequisito pendiente; los hechos están en la tabla, marcados.
   Antes de gastar se dice cuánto pesa el plan, en fases y líneas: si es el mayor de su hito, se
   dice entonces.
4. Tomar la **primera fase sin marcar**. Nada de fases posteriores, aunque parezca obvio.
5. Su bloque `check` debe fallar entero; el gate no evalúa fases sin marcar, así que se
   comprueba a mano (un `ls` o una búsqueda por línea). Si falta, se escribe ahora: escrito
   después describe lo que salió, no lo que se pedía.
6. Si la fase toca algo visible, cargar `ui-design`. Si no, no.

## Durante

- **Alcance** = lo que dice la fase. Lo que está en «no hacer» no se hace.
- **TDD**: test primero, visto en rojo por el motivo correcto (corriendo solo ese archivo);
  luego el código mínimo.
- **Tipos al vuelo**: en una fase que toca TypeScript, `pnpm typecheck` al terminar cada bloque
  de edición. Vitest no pasa tipos; dejarlo para el cierre junta los errores lejos de su causa.
- **Pieza grande**: repartida en archivos por idea antes de la primera línea (`code-style`).
- **Mutaciones** sobre lo que la fase escribió, como dice `testing`: completas donde decide,
  muestreadas en el cableado.
- **Archivo nuevo nace con su test** en el mismo commit, sin excepción por tamaño.
- Librería antes que módulo propio (criterio de `plan-writing`).
- Lo que el plan difiere entra como parámetro tipado con su valor por defecto escrito en la
  llamada.
- Fase imposible tal como está escrita: parar y explicar por qué. El plan no se reinterpreta
  en silencio.
- **Hallazgo fuera de alcance**: una línea en la sección de deudas del plan. Ni se arregla (ensucia
  el diff) ni se calla (se pierde).

## Escalera de gates

Cada gate responde una pregunta distinta; correr uno más caro antes de tiempo da la misma
respuesta, más tarde.

| Gate                | Cuándo                                       | Alcance           |
| ------------------- | -------------------------------------------- | ----------------- |
| test de un archivo  | ciclo TDD                                    | ese archivo       |
| **check**           | tras cada bloque coherente de edición        | rutas tocadas     |
| **verify**          | una vez, al cerrar la fase                   | repo entero       |
| gate de integración | una vez, tras el último commit, antes del PR | QA + verify + e2e |

- **Un gate en verde no se repite sin cambios** en medio. Rojo: se corrige y se repite solo ese
  gate, no la escalera entera.
- Tras el `verify` del cierre no se toca código: una línea cambiada lo obliga a repetirse.
- **Medición o intermitencia:** se permite repetir el alcance mínimo con configuración y semillas
  registradas para comparar tiempos o reproducir una carrera; seguir `testing`. Es un
  experimento acotado, no una repetición de `verify` entero ni un reintento para obtener verde.
- En la última fase del plan, el gate de integración tras su commit hace de `verify`: no se
  corren los dos.
- De la salida se lee el fallo, no el log entero: filtrar por error y leer el primero.

## Verificación visual

Si la fase cambia algo que se ve, no está cerrada hasta mirarlo:

1. Arrancar la app compilada o en desarrollo.
2. Mirar en todos los temas (oscuro, claro, alto contraste) y densidades, con la spec al lado.
3. Recorrer cada estado que la spec nombra: reposo, hover, foco, activo, deshabilitado, vacío,
   error.
4. Lo que la spec da en píxeles o contraste se fija en un test automatizado, no a ojo.
5. Cerrar la app. Un proceso de escritorio suelto sigue vivo días después.

## Cierre de fase

En orden:

1. Regenerar todo artefacto derivado que la fase dejó atrás (esquemas, textos, tokens) e
   incluirlo.
2. Auditoría del diff: secretos fuera del árbol, rutas con `join`, timers y listeners con
   cleanup, nada vivo tras cerrar la vista.
3. Mutaciones sobre lo que la fase escribió (`testing`), y una prueba para cada mutante vivo.
4. Marcar `[x]` la fase y ajustar la fila del índice: la fila **siempre** refleja las marcas
   (`pendiente` sin marcas, `en curso` con alguna, `hecho` con todas).
5. **verify** entero, ya con la marca: es lo que hace correr el bloque `check` de la fase.
6. Un commit por fase (`git-workflow`) cuando el usuario pida commitear.
7. Reindexar la memoria de código si cambió mucho código.
8. Reportar resultado y continuar si el usuario autorizó ejecutar el plan completo.

## Plan terminado

Un plan terminado se queda como registro de lo hecho. Con la última fase marcada, su `verify` en
verde y su commit:

1. Las deudas que sigan abiertas en su sección pasan al índice del hito
   (`docs/plans/<hito>/README.md`), una línea cada una: no se arreglan ni se pierden.
2. Su fila del índice pasa a `hecho`. Las fases marcadas y esa fila son lo que dice que se hizo.
3. Sus fases marcadas siguen pasando por el gate: cuando un plan posterior cambie lo que una
   línea afirma, esa línea se corrige en el plan hecho.

## Fallos típicos

| Error                                        | Consecuencia                                     |
| -------------------------------------------- | --------------------------------------           |
| `[x]` sin bloque `check` o con gate rojo     | «Hecho» vuelve a ser opinión                     |
| Marca sin mover la fila del índice           | El gate de planes en rojo                        |
| `check` escrito después del código           | Describe lo que salió, no lo pedido              |
| Dos fases en un commit                       | El revisor no puede aislar el fallo              |
| Test escrito después                         | No se sabe si el test prueba algo                |
| `verify` dentro del bucle o repetido verde   | Minutos gastados en la misma respuesta           |
| Cerrar una fase visible sin abrir la app     | Estados y holguras que nadie miró                |
| Pieza grande escrita sin repartirla          | Se parte tras el verde y se rehace               |
| Tipos mirados solo al cierre                 | Errores de tipos lejos de su causa               |
| Tocar código tras el `verify`                | El verify se repite, minutos de más              |
| Leer archivos y registros enteros            | Contexto lleno: reinicio y releer                |
| Paquete o capa que el plan no pide           | Alcance que nadie pidió ni revisó                |
| Borrar un plan terminado                     | El avance deja de verse: parece que no se hizo   |
