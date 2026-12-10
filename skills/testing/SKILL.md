---
name: testing
description: Estándar de pruebas para TypeScript, React y Python — TDD en rojo primero, el tipo de test más barato que puede fallar, recursos reales en vez de mocks, consultas por rol, dobles tipados y e2e solo entre procesos. Usar al escribir, revisar o depurar cualquier test.
---

# Testing

## Ciclo

1. Nombrar el bug que se teme o la regla que se promete.
2. Elegir el **tipo más barato que puede fallar** por ese bug (tabla abajo).
3. Escribir el test y verlo **rojo por el motivo correcto** (el mensaje nombra la regla, no un
   import roto).
4. Código mínimo hasta verde. Refactor con verde.
5. Archivo nuevo de código: su test en el mismo commit, que lo nombra y lo ejercita. Sin
   excepción por tamaño. Si solo envuelve una API de plataforma, el test de su consumidor lo
   importa con un doble de esa API.

Un test que nunca se vio rojo no prueba nada. Un test que nombra el archivo sin ejercitarlo
tampoco: se comprueba rompiendo el código a propósito.

## Tipos

| Tipo        | Entorno              | Prueba                                          |
| ----------- | -------------------- | ----------------------------------------------- |
| `unit-node` | Vitest (node)        | lógica pura: contratos, parsers, cadenas, libs  |
| `unit-dom`  | Vitest (jsdom)       | componentes, stores, selectores, temas, i18n    |
| `fs`        | node + disco temp    | persistencia real (`SettingsStore`, `JobStore`) |
| `contract`  | jsdom + doble IPC    | feature contra el contrato del puente           |
| `python`    | pytest + `tmp_path`  | protocolo, planes, catálogo, engines, encode    |
| `e2e`       | Playwright Electron  | solo caminos que cruzan procesos                |

Un e2e que comprueba una regla de dominio es un unit lento y frágil. Los tests reflejan las
carpetas del código que prueban.

## Recursos reales

- **Disco (TS)**: directorio de `mkdtemp`, borrado en `afterEach`. El sujeto recibe la raíz por
  parámetro; si lee su ruta de la plataforma, el defecto es de diseño. Se afirma leyendo el
  archivo, nunca contando llamadas a `writeFile`.
- **Disco (Python)**: fixture `tmp_path` de pytest, nunca rutas fijas ni escritura en el repo.
- **Store**: la instancia real, reiniciada en `beforeEach`.
- **Subprocesos y pipeline**: dobles de proceso controlados (`support/backend.py`, binarios
  scripted en temp) solo cuando no existe GPU o binario externo en el entorno; nunca mockear
  funciones internas del propio módulo bajo prueba.
- Rutas con `join` / `Path`; la suite corre en Windows sin suponer separadores POSIX.

## Dobles

- El doble **implementa el tipo del contrato**. Si el contrato gana una operación, el doble deja
  de compilar: ese es su valor.
- El doble recibe **lo que el puente envía de verdad**, no el valor que te gustaría.
- Caminos de error: devolver `{ ok: false, error: { code } }` y afirmar el mensaje traducido de
  ese `code`, nunca el `message` crudo.
- Una suscripción devuelve su baja, y el test comprueba que se llama al desmontar.

## Afirmar y consultar

- Se afirma el **efecto observable**: texto en pantalla, archivo en disco, estado del store,
  mensaje enviado. Nunca llamadas internas ni estructura del DOM.
- Orden de consulta:
    1. rol y nombre accesible (`getByRole`, `getByLabelText`);
    2. `data-part` a través de un ayudante que falla nombrando la parte ausente;
    3. texto visible, solo cuando el texto es lo que se prueba.
- Nunca por clase CSS, `id` ni `data-testid`. Si hace falta `data-part` donde debería bastar un
  rol, al componente le falta un rol o una etiqueta.
- Ausencia: `queryBy…` + `toBeNull()`.
- Una consulta no puede aceptar el estado contrario. Con etiquetas solapadas, usar coincidencia
  exacta o una expresión anclada.
- `fireEvent`, no `userEvent`. Esperas por condición, nunca por tiempo (`waitForTimeout`,
  `setTimeout(fn, >0)`, `time.sleep` sin marca `timing-policy:`).
- Selectores: se prueba el resultado y la **identidad** (dos lecturas sin cambios devuelven la
  misma referencia).

## La ventana y las actualizaciones de React

Un aviso de `not wrapped in act(...)` no se calla ni se ignora: señala una escritura de estado
que el usuario no ve llegar.

- `cleanup()` es la primera línea de todo `afterEach` que toca estado.
- Cargas iniciales y respuestas diferidas se vacían dentro de `act`.
- Con `vi.useFakeTimers()`, avanzar dentro de `act` y restaurar `vi.useRealTimers()` al salir.
- La consola es una aserción: un `console.error` o `console.warn` inesperado falla el test.

## Python (pytest)

- `filterwarnings = ["error"]`: ningún warning sin tratar pasa en silencio.
- `--strict-markers` y `--strict-config` siempre activos.
- Prohibido `pytest.mark.skip` sin comentario `# skip-policy: <motivo>` en la línea anterior.
- Prohibido `time.sleep` en tests sin `# timing-policy: <motivo>`.
- En tests de protocolos JSONL, validar contra el esquema real o los dataclasses del protocolo.
- Los tests que prueban lógica pura de `backend/src/pipeline` corren sin importar `vapoursynth`
  ni requerir GPU; las pruebas con runtime real viven marcadas explícitamente (`@pytest.mark.gpu`).

## Lo que el gate no deja pasar

- Un test enfocado (`.only`) en el árbol.
- Un test saltado sin su marca `skip-policy:`.
- Esperas por reloj (`waitForTimeout`, `setTimeout`, `time.sleep`) sin `timing-policy:`.
- Un test que no llega a ninguna aserción (`expect.requireAssertions`).
- Un archivo con forma de test fuera de los globs del runner.

## Nombres

- TS: `describe` por comportamiento (`'persisting settings'`), `it` en inglés tercera persona
  enunciando la regla (`it('falls back to defaults when settings file is corrupt')`).
- Python: `test_<regla_en_snake_case>` con docstring breve solo si el porqué no es obvio.

## E2E

- Directorio de datos de usuario temporal (`--user-data-dir` / `mkdtemp`) en `try/finally`: cerrar
  la app y borrar temporales pase lo que pase (con reintentos en Windows).
- Esperar por condición (`expect(locator).toBeVisible()`).
- Geometría o CSS calculado solo cuando el estilo es el requisito, con comentario.
- Flujos con persistencia cierran y reabren la app para confirmar que todo sigue.

## Cobertura

Umbral numérico en todo paquete puro (contratos y núcleo puro de Python), nunca como métrica
ciega en UI. En features y apps la garantía es: todo archivo nuevo llega con su test.

## Mutaciones

Una mutación cambia el código a sabiendas para ver si la suite se pone roja: prueban las pruebas.
Cada una cuesta una ejecución, y cada mutante vivo una prueba nueva. Por eso solo se muta lo que
la fase escribió o reescribió, y según lo que ese código decide:

- **Completas** donde decide y no se mira a ojo: lo que ordena trabajo, lo que transforma datos,
  lo que escribe o nombra en disco, lo que cruza un proceso.
- **Muestreadas** en el cableado: despachantes, enchufes de la entrada, esquemas que repiten
  campos, trasvases. Una por rama culpable basta.
- Un mutante vivo pide su prueba. Uno equivalente —el comportamiento no cambia— se anota y se deja.
- Una mutación que no aplicó no es un muerto: se corrige el texto y se repite.
