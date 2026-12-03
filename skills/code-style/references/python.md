# Python code style

Estándar espejo del código TypeScript para el backend Python (`>=3.11`, stdlib-first). Lo
mecánico lo imponen **Ruff** (formato + lint) y **Pyright** (estricto). Una supresión
(`# noqa: <CODE>` o `# pyright: ignore[<rule>]`) requiere motivo concreto en la misma línea.

## Archivo y nombres

- **Un archivo, una idea.** Nombre en `snake_case.py`, reflejando su operación o entidad
  (`builder.py`, `catalog.py`, `progress.py`).
- Prohibidos nombres cajón: `utils.py`, `helpers.py`, `common.py`, `shared.py`, `misc.py`,
  `types.py`, `constants.py`.
- Techo de **200 líneas de código** (sin blancas ni comentarios; **250 en tests**). Al acercarse,
  se busca la costura de dominio; no se comprime código.
- `__init__.py` mínimo o vacío; solo reexporta API pública del subpaquete cuando hace falta.
- Sin prefijar paquetes, carpetas o archivos con el nombre del proyecto: nombrar por propósito.

## Imports

- Orden gestionado por Ruff (`I`): 1. `from __future__ import annotations`, 2. stdlib,
  3. terceros, 4. paquete local (`pipeline.*`).
- Imports de tipo pesados o solo para anotación dentro de `if TYPE_CHECKING:` (`TC`).
- Ningún módulo fuera de `render/inference.py` y `render/steps.py` importa `vapoursynth` o
  `numpy` en el top-level: el proceso de control debe arrancar con Python stdlib pura.

## Función y complejidad

Cuatro bloques separados por línea en blanco cuando aplica: **declaraciones, guardas, trabajo,
resultado**.

- Salida temprana en guardas; sin `else` tras `return` (`RET505`), sin cadenas largas `elif`
  para despachar casos cerrados (usar tabla `dict[Key, Callable]` o `match` exhaustivo).
- Techos mecánicos en Ruff:
  - Complejidad ciclomática `<= 10` (`C901`).
  - Parámetros `<= 4` (`PLR0913`); al quinto o ante booleanos posicionales, usar `@dataclass(frozen=True, slots=True)` o argumentos solo por nombre (`*`).
  - Sentencias `<= 20` (`PLR0915`); ramas `<= 10` (`PLR0912`).
  - Profundidad de anidación `<= 2` en lógica de negocio (extraer función nombrada por costura).

## Tipos

- `from __future__ import annotations` en todos los módulos.
- Anotaciones completas en parámetros y retorno de toda función y método (Pyright `strict`).
- Cero `Any` sin motivo documentado: en bordes JSON usar `object` y estrechar con funciones de
  parseo validadas.
- Modelos de datos inmutables: `@dataclass(frozen=True, slots=True)` para specs, planes y
  mensajes de protocolo; `Literal[...]` y uniones discriminadas para variantes.
- `Sequence[T]` / `Mapping[K, V]` en parámetros de solo lectura; no mutar colecciones de entrada.
- `Path` (`pathlib`) para rutas, nunca concatenación manual con `/` o `\\`.
- Comparaciones explícitas: `is None`, `is not None`, `len(items) == 0`, `text == ""`.

## Errores y recursos

- Errores de dominio con `code` estable del contrato (`BackendError(code, message)`); nunca
  `except Exception: pass` ni captura muda.
- Subprocesos, pipes y archivos siempre con context manager (`with`) o `try/finally` que cierra
  el árbol completo de procesos hijos al cancelar o fallar.
- Prohibido dejar `TODO`, `FIXME`, `XXX`, `HACK` en el árbol (`TD`/`FIX`).

## Comentarios

- En inglés, sobre el **porqué** (tradeoffs, restricciones de VapourSynth/TensorRT/Windows).
- Docstring breve de una línea en funciones públicas y dataclasses no obvias.
