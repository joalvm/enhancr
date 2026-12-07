# Python backend architecture

Arquitectura del backend en `backend/src/pipeline/` (src layout, stdlib pura en control,
VapourSynth aislado en el worker).

## Capas y fronteras de importación

Dependencias estrictamente unidireccionales hacia abajo, sin ciclos:

1. **Base (`errors`, `protocol`, `runtime`)**: sin dependencias de otros subpaquetes. Define
   errores tipados, dataclasses espejo del contrato JSONL y rutas del runtime embebido.
2. **Capacidades puras (`models`, `system`, `processes`)**: solo importan Base (y `processes`
   solo stdlib/Base). No conocen `jobs`, `render`, `encode` ni `app`.
3. **Dominio de compilación y video (`engines`, `encode`, `render`)**:
   - `engines/` compila y cachea engines TensorRT; puede leer `models` y `system`.
   - `encode/` elige encoder y hace muxing; puede leer `system` y `processes`.
   - `render/` construye planes (`plan.py`, stdlib pura) y el grafo VapourSynth (`chain.py`,
     `inference.py`, `steps.py`, `restore.py`, `tiling.py`, `color.py`).
   - Los tres no importan `jobs/` ni `app.py`.
4. **Orquestación (`jobs/`)**: coordina `render.plan`, `engines`, `encode`, `processes` y
   parseo de progreso. No importa `app.py`.
5. **Entrada (`app.py`, `__main__.py`)**: loop JSONL por stdio y tabla de despacho de comandos.

## Reglas duras

- **Aislamiento de VapourSynth**: solo los scripts ejecutados por `vspipe` (`render/chain.py`,
  `render/inference.py`, `render/steps.py`, `render/restore.py`) importan `vapoursynth` o
  `numpy`. Todo el resto del paquete corre con Python stdlib pura para que tests y arranque sean
  instantáneos y sin dependencia de GPU.
- **Contrato espejo**: todo mensaje que cruza stdio refleja `packages/contracts/src/backend-protocol.ts`.
  Ningún comando o evento inventa campos ad-hoc fuera de `protocol.py`.
- **Sin fotogramas sueltos a disco**: streaming `vspipe -c y4m - | ffmpeg -i pipe:` + muxing final.
  A disco van solo el paso entre modelos (`ffv1`, temporal) y el material procesado del proyecto
  (`jobs/block.py`: máster `ffv1`, copia H.264 y su ficha, escrita la última).
- **Cancelación limpia**: todo subproceso vivo se gestiona por `processes/tree.py` para terminar
  el árbol completo en Windows sin dejar procesos huérfanos.
- **Clases solo por recurso**: funciones libres por defecto; clase solo si posee estado de
  recurso vivo (proceso, cola, servicio con cierre explícito).
