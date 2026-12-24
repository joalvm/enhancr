# Quitar el fondo

## Problema y alcance

`../hito-2/capas.md` quita un color, para quien grabó con una tela verde. Casi nadie la tiene. Poner a
una persona sobre otra imagen pide recortarla fotograma a fotograma.

Se gana una casilla en Vídeo › Fondo que deja solo a la persona, o el objeto en una imagen, y lo de abajo
se ve detrás. Fuera: elegir a quién con un clic, corregir la máscara a mano, desenfocar el fondo y
rellenar el hueco.

## Librerías antes que código

| Pieza | Candidata | Decisión |
| ----- | --------- | -------- |
| Personas en vídeo | Robust Video Matting 1.0.0 (GPL-3.0, 2021-09-17; ONNX de 7 y de 51 MB en 16 bits) | **Candidata**. Recuerda los fotogramas anteriores, así que el borde no tiembla. Su licencia es la de este proyecto. Es de 2021: un modelo no caduca como una librería, y la fase 1 dice si alcanza |
| Objetos y personas en imagen | BiRefNet (MIT, 2026-12-19; `lite` en 16 bits, 109 MB) | **Candidata** para imágenes. En vídeo mira cada fotograma por separado y el borde vibra |
| Vídeo | MatAnyone | No: su licencia, S-Lab 1.0, solo permite uso no comercial y no cabe en un proyecto GPL-3.0. MatAnyone 2 no enseña una que se pueda comprobar |
| Ejecutar | `onnxruntime-directml` 1.24.4 (MIT, 2026-03-17, 23 MB) | **Candidata**: sirve en NVIDIA, AMD e Intel. `vs-mlrt` no pasa memoria de un fotograma al siguiente |

## Fases

### [ ] Fase 1: medir y elegir

**Objetivo.** Se sabe qué modelo, a qué tamaño y a qué velocidad, con vídeos de verdad.

**Cambios.** `tools/bench/matting.py` y `docs/decisions/quitar-fondo.md` (nuevos). Ocho clips de 10 s:
persona quieta, caminando, pelo al viento, dos personas, sentada con un objeto en la mano, poca luz,
fondo del color de la ropa y nadie en cuadro. Se anota cuadros por segundo, memoria, y si el borde
tiembla: cuánto cambia la máscara entre fotogramas donde la imagen no cambia.

Pasa con 15 fps o más a 1080p en la RTX 3060 Ti, hasta 4 GB de memoria de vídeo, y seis de ocho clips
utilizables sin retoque a juicio de quien pide la función. Si no pasa, se entrega solo para imágenes.

**No hacer.** Escribir pantalla antes de este resultado.

**Cierre.** `python tools/bench/matting.py` repite la tabla y deja los clips compuestos sobre un fondo
liso. La decisión queda escrita.

```check
file tools/bench/matting.py
file docs/decisions/quitar-fondo.md
contains docs/decisions/quitar-fondo.md "Tiembla"
```

### [ ] Fase 2: la máscara es material del medio

**Objetivo.** Se pide, se estima, se detiene y se reutiliza como cualquier mejora.

**Cambios.** `backend/src/pipeline/jobs/matte.py` (nuevo) y su clase de paso en el contrato.

- Usa los tramos de `usedRanges`: solo lo que se ve. Cada tramo empieza 1 s antes para que el modelo
  recuerde, y ese segundo se tira.
- La máscara se calcula con el lado corto a 1080 como mucho y se guarda en gris sin pérdida.
- Se hace de lo que se va a pintar. Con «Suavizar movimiento» encendido, sale de los fotogramas ya
  mejorados: habrá una por cada uno.
- Imagen: una sola máscara, en segundos.
- Cambiar el borde, el tamaño o la velocidad no la repite.

**No hacer.** Guardar el vídeo recortado con transparencia: ocupa diez veces más.

**Cierre.** `pnpm py:test` y `pnpm py:test:gpu`: un fotograma, tramo a mitad de vídeo igual que de una
pasada (± 2/255 después del primer segundo), nadie en cuadro, detener y memoria estable en 10 min.

```check
file backend/src/pipeline/jobs/matte.py
file backend/tests/jobs/test_matte.py
matches packages/contracts/src /matte/
```

### [ ] Fase 3: el compositor la usa

**Objetivo.** El visor y el archivo recortan igual y sin desfase.

**Cambios.**

- `packages/compositor/src/shaders/matte.ts` (nuevo), en el sitio de «quitar color». Los dos juntos
  multiplican su transparencia.
- Imagen y máscara tienen que ser del mismo fotograma. Para ver, la copia lleva las dos en un solo
  vídeo, una encima de otra: es imposible que se separen. Para el archivo, se leen por número.
- «Borde suave», de 1 a 100 %: abre el borde hasta un 0,5 % del lado corto. El color del borde se toma
  de dentro, para que no quede un hilo del fondo viejo.
- Mientras falta la máscara se ve el original entero, y la fila lo dice. Al exportar se hace antes.

**No hacer.** Dos `<video>` sincronizados. Una sombra inventada.

**Cierre.** La prueba de píxeles suma `matte.json`: todo dentro, todo fuera, borde a media tinta, girado,
con recorte y con máscara de forma. Con `pnpm dev`: 200 saltos al azar sin una máscara de otro fotograma.

```check
file packages/compositor/src/shaders/matte.ts
file packages/compositor/tests/fixtures/matte.json
```

### [ ] Fase 4: la casilla

**Objetivo.** Se quita el fondo de un clip, un vídeo encima o una imagen desde el panel.

**Cambios.** `features/panel/video/RemoveBackground.tsx` (nuevo), en Fondo: «Quitar el fondo (IA)», «Deja
solo a la persona o el objeto», Borde suave y el pie con «Mejorar ≈ tiempo».

- En la pista principal, lo de atrás es el fondo del proyecto. La fila sugiere una vez «Ponlo encima de
  otro video para cambiar el fondo», con «Poner encima».
- Si en más de la mitad de los fotogramas no encontró a nadie: «No se encontró a una persona», y se ve el
  original.
- El modelo se prepara desde Ajustes › Modelos. Sin tarjeta que sirva, se bloquea con su motivo.
- «Aplicar a todo» no lo incluye: tarda y casi nunca se quiere en todos.

**No hacer.** Una galería de fondos.

**Cierre.** `pnpm exec vitest run RemoveBackground`. Con `pnpm dev`: una persona sobre una foto, exportar y
comparar con el visor.

```check
file apps/desktop/src/renderer/features/panel/video/RemoveBackground.tsx
tested apps/desktop/src/renderer/features/panel/video/RemoveBackground.tsx
contains packages/i18n/src/lang/es/editor.json "Quitar el fondo"
```
