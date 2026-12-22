# Un proyecto que no se pierde

## Problema y alcance

- El guardado escribe un archivo temporal y lo pone en su sitio
  (`apps/desktop/src/main/services/projects.ts:134-140`), pero no obliga a Windows a llevarlo al disco:
  un corte de luz puede dejar el archivo vacío. Si un antivirus lo tiene abierto, falla y no insiste.
- No hay ninguna copia. Un `project.json` dañado es un proyecto perdido
  (`apps/desktop/src/main/services/projects.ts:100-122`).
- Un proyecto recuerda rutas. Mover una carpeta o quitar un disco deja los clips sin archivo y sin
  manera de decir dónde están ahora.

Se gana que nadie pierda más que el último gesto, y que un archivo movido se resuelva una vez.
Fuera: cuándo se guarda, que ya lo hace `pantalla-del-editor.md` (800 ms después de cada gesto); la
tarjeta del proyecto dañado, que ya sale en Inicio (`exportar-y-proyectos.md`); y el material de IA
dañado (`procesado-visible.md`).

## Librerías antes que código

No entra ninguna. `write-file-atomic` hace lo que aquí son quince líneas de `node:fs/promises`:
escribir, `sync()`, renombrar. Lo que falta es saber cuándo insistir, y eso no lo trae.

## Fases

### [ ] Fase 1: guardar de verdad

**Objetivo.** «Guardado» quiere decir que está en el disco. Si no se pudo, se dice y se insiste.

**Cambios.** `apps/desktop/src/main/services/autosave.ts` (nuevo). `project:save` lleva el número de
revisión del documento.

- Una escritura a la vez por proyecto. Si llegan varias, se queda la última. Una revisión menor que la
  escrita se descarta. La respuesta dice qué revisión quedó en el disco.
- Escribe `project.json.tmp`, llama a `sync()`, lo vuelve a leer con `readProject` y lo renombra.

| Fallo | Qué hace |
| ----- | -------- |
| Otro programa lo tiene abierto (`EPERM`, `EBUSY`, `EACCES`) | Insiste a 50, 200, 500 y 1000 ms antes de decir nada |
| Disco lleno (`ENOSPC`) | «No hay espacio para guardar. Libera 20 MB en C:». El archivo anterior sigue bueno |
| Carpeta que falta o de solo lectura | Dice la ruta. «Reintentar» y «Abrir la carpeta» |

- Mientras falle, vuelve a probar cada 10 s y la barra de título lo dice en ámbar. Editar no se
  bloquea.
- Al cerrar la ventana o apagar Windows espera hasta 5 s. Si no pudo: «Los últimos cambios no se
  guardaron», con «Cerrar igual» y «Volver al editor».

**No hacer.** Un botón «Guardar». Guardar a mitad de un gesto.

**Cierre.** `pnpm exec vitest run autosave`, con archivos de verdad: cien guardados seguidos, dos
revisiones que llegan al revés, archivo abierto por otro proceso 300 ms y 5 s, `ENOSPC` y `EROFS`
simulados en la escritura, y cerrar con uno pendiente. Con `pnpm dev`: carpeta de solo lectura.

```check
file apps/desktop/src/main/services/autosave.ts
tested apps/desktop/src/main/services/autosave.ts
contains packages/i18n/src/lang/es/editor.json "No hay espacio para guardar"
```

### [ ] Fase 2: copias, y volver a una

**Objetivo.** Un proyecto dañado o un error grande tienen una versión anterior a la que volver.

**Cambios.**

- `services/project-backup.ts` (nuevo) copia `project.json` a `backups/<fecha>.json`: al abrir, cada
  10 min si hubo cambios, y antes de migrar de versión. Solo si `readProject` lo da por bueno: una
  copia nunca es de un archivo roto.
- Se quedan las diez últimas y la última de cada uno de los siete días anteriores. Un proyecto de 500
  clips ocupa medio mega: 17 copias son menos de 10 MB.
- «Proyecto dañado», en Inicio, ofrece «Abrir la última copia (hace 4 min)». El archivo malo se guarda
  como `damaged-<fecha>.json`. Sin copias buenas, lo dice y deja abrir la carpeta.
- El menú del proyecto en Inicio suma «Versiones anteriores…»: fecha, duración y número de clips.
  Volver a una guarda antes la actual como copia. Se puede deshacer eligiendo esa.
- Las copias no cuentan como material: ni «Liberar espacio» ni la limpieza de Ajustes las tocan.

**No hacer.** Copias en la nube. Copiar los vídeos. Nombrar versiones.

**Cierre.** `pnpm exec vitest run project-backup`: archivo de cero bytes, cortado por la mitad, JSON
válido que no es un proyecto, de una versión posterior, reloj del equipo atrasado un año, y limpieza
con 40 copias. Con `pnpm dev`: vaciar un `project.json`, abrir su copia y seguir editando.

```check
file apps/desktop/src/main/services/project-backup.ts
tested apps/desktop/src/main/services/project-backup.ts
contains packages/contracts/src/ipc.ts "project:backups"
contains packages/i18n/src/lang/es/editor.json "Versiones anteriores"
```

### [ ] Fase 3: seguir donde estaba después de un cierre inesperado

**Objetivo.** Un corte de luz o una caída devuelven al mismo proyecto y al mismo fotograma.

**Cambios.** `services/open-session.ts` (nuevo) escribe en `userData` qué proyecto está abierto y su
cabezal, y lo borra al cerrar bien.

- Si al arrancar sigue ahí, abre ese proyecto en ese fotograma y dice, sin tapar nada: «La app se
  cerró sin avisar. Tu proyecto está como quedó a las 18:42».
- Un `project.json.tmp` que quedó: si es bueno y más nuevo, se usa; si no, se borra.
- Si la pantalla se cae y la app sigue viva (`render-process-gone`), la ventana se recarga y vuelve al
  proyecto. Lo que se procesa o se exporta, en otra ventana, no se detiene.
- Dos caídas en un minuto con el mismo proyecto: se queda en Inicio y ofrece «Versiones anteriores…».
  Así un proyecto que rompe la app no la deja sin arrancar.

**No hacer.** Preguntar si se quiere recuperar. Guardar el historial de deshacer.

**Cierre.** `pnpm exec vitest run open-session`. Con `pnpm dev`: terminar el proceso a mitad de una
edición, cinco veces, y comprobar que falta como mucho el último gesto; tirar solo la pantalla con
`process.crash()` mientras se exporta.

```check
file apps/desktop/src/main/services/open-session.ts
tested apps/desktop/src/main/services/open-session.ts
matches apps/desktop/src/main /render-process-gone/
```

### [ ] Fase 4: archivos que se movieron o cambiaron

**Objetivo.** Se señala un archivo y la app encuentra los demás.

**Cambios.** `services/relink.ts` y `features/library/MissingMedia.tsx` (nuevos). Al abrir y al volver
a la ventana se mira cada medio: está, falta o cambió.

- Antes de preguntar busca solo: la misma ruta desde la carpeta del proyecto y las carpetas donde ya
  apareció otro medio. Cuenta como el mismo si coinciden nombre y bytes.
- Si faltan: «Faltan 3 archivos» en el panel de Medios, con «Buscar…». Al señalar uno, los demás se
  buscan en esa carpeta y en las que cuelgan de ella, hasta 20 000 archivos, con «Cancelar».
- El clip sin archivo conserva su sitio, su largo y sus opciones, y el visor enseña un recuadro con el
  nombre.

| Lo que se señaló | Qué pasa |
| ---------------- | -------- |
| Mismos bytes, otro nombre | Se usa |
| Otro archivo, misma cadencia y fotogramas de sobra | «No es el mismo archivo.» «Usarlo igual» o «Elegir otro» |
| Más corto que lo que usan los clips, u otra clase | No se usa, y dice cuánto falta |

- Un archivo que cambió en su misma ruta se vuelve a analizar. Si sirve, se sigue; su material de IA y
  sus copias se rehacen. Si no, cuenta como que falta.
- Una unidad que no está conectada se nombra («No está el disco E:»). Se mira cada 5 s mientras falte
  y la ventana esté delante; al volver, todo sigue solo.
- El modal de exportar no deja empezar si un clip usado no tiene archivo: dice cuáles y lleva a
  «Buscar…». Un medio que falta y no se usa no molesta.

**No hacer.** Recorrer discos enteros sin que se pida. Copiar los originales. Cambiar rutas sin decirlo.

**Cierre.** `pnpm exec vitest run relink`: carpeta renombrada con 30 archivos; dos con el mismo nombre
y distintos bytes; uno reemplazado por otro más corto; una ruta de red caída que no congela la app.
Con `pnpm dev`: sacar un USB con el proyecto abierto y volver a ponerlo.

```check
file apps/desktop/src/main/services/relink.ts
tested apps/desktop/src/main/services/relink.ts
file apps/desktop/src/renderer/features/library/MissingMedia.tsx
tested apps/desktop/src/renderer/features/library/MissingMedia.tsx
contains packages/contracts/src/ipc.ts "media:relink"
```
