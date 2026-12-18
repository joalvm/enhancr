# Skills

Fuente única, versionada. `.claude/skills` y `.agents/skills` son enlaces (junctions) a este
directorio, ignorados por git, que se crean por checkout o worktree con:

```bash
npm run skills:link
```

Se edita aquí. Un enlace edita este mismo archivo; una copia real se desincroniza.

Las skills son **estándares agnósticos**: no nombran archivos ni documentos del repo.
Lo propio del proyecto (comandos, paquetes, rutas) vive en el `AGENTS.md` local de cada checkout, que no se versiona.

| Skill              | Cargar cuando                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `code-style`       | Escribir, revisar o refactorizar cualquier código TypeScript o Python                         |
| `architecture`     | Crear o mover un archivo, paquete o capa; tocar main, preload, IPC, persistencia o backend    |
| `react-components` | Escribir, revisar o descomponer un componente; hook, store o selector                         |
| `ui-design`        | Crear, cambiar o revisar cualquier cosa visible, token, tema, densidad, pantalla o layout     |
| `testing`          | Escribir, revisar o depurar cualquier test en TypeScript, React o Python                      |
| `performance`      | Escribir o revisar código que corre en renderer, main o pipeline; tocar IPC o progreso de jobs |
| `plan-writing`     | Escribir, partir o revisar un plan de implementación con bloques `check` verificables         |
| `plan-execution`   | Ejecutar una fase de un plan versionado siguiendo la escalera de gates                        |
| `git-workflow`     | Crear rama, commit o PR; fusionar y limpiar                                                   |

Una skill por pregunta. Cada regla vive en una sola: si dos se tocan, una apunta a la otra.
