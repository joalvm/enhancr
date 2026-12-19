# enhancr

[English](README.md) · **Español**

Aplicación de escritorio para mejorar tus vídeos con inteligencia artificial, directamente en tu
ordenador y sin subir archivos a la nube.

Con **enhancr** puedes limpiar vídeos con ruido o mala compresión, aumentar su resolución y hacer el
movimiento más fluido, encendiendo una a una las mejoras que necesites.

---

## Qué puedes hacer con tus vídeos

### Limpiar la imagen, ajuste por ajuste

Recupera vídeos antiguos, grabados con poca luz o muy comprimidos. Cada ajuste es una opción propia,
con su interruptor:

- **Quitar ruido** con IA (`DRUNet` para vídeo en color, desbloqueo de compresión o blanco y negro).
- **Reducir parpadeo** entre fotogramas.
- **Suavizar bandas de color** en cielos y degradados.
- **Suavizar ruido residual**, **enfocar detalles** y **añadir grano de cine** para mantener un aspecto natural.

### Aumentar resolución

Amplía el tamaño del vídeo al doble (`2×`) manteniendo bordes nítidos y texturas naturales:

- **LiveActionV1** — optimizado para grabaciones reales y cine, sin plastificar rostros.
- **AnimeSharpV4 Fast** — optimizado para animación e ilustración.

### Suavizar movimiento

Genera fotogramas intermedios (`2×`, `3×` o `4×`) con **RIFE 4.26** y detección automática de cortes
de escena para que no se mezclen dos planos distintos.

### Enciende las que necesites

Las ocho opciones están siempre a la vista, en el orden en que el vídeo pasa por ellas. Enciende las
que quieras, o parte de un preajuste (_Restaurar video antiguo_, _Ampliar a 4K_, _Movimiento más
fluido_, _Anime y dibujo_). Antes de empezar compruebas de un vistazo cómo cambiarán la resolución y
los fotogramas por segundo. La opción que no sirve para tu vídeo, o a la que le falta un modelo, se
ve en gris y dice por qué.

---

## Pensada para usar sin complicaciones

- **Arrastra y listo:** abre cualquier vídeo (sin importar formato, orientación vertical u
  horizontal, resolución o fps) y revísalo fotograma a fotograma en el visor integrado.
- **Simple por defecto, potente cuando lo necesitas:** los ajustes importantes están siempre a la
  vista con explicaciones claras; las opciones técnicas (códec `HEVC`, `H.264` o `AV1`, calidad,
  codificación por GPU, procesamiento por bloques o sensibilidad de escena) se mantienen plegadas en
  **Avanzado**.
- **Cola de trabajos persistente:** añade varios vídeos seguidos, consulta velocidad (`fps`), tiempo
  restante y registro detallado, pausa o reintenta sin perder la cola al cerrar la app.
- **Usa tus propios modelos:** copia cualquier modelo `.onnx` en tu carpeta de modelos y aparecerá
  automáticamente listo para usar.
- **Rápida y respetuosa con tu disco y tu gráfica:** procesa los vídeos en flujo continuo sin
  extraer fotogramas temporales al disco, conserva el audio, subtítulos y capítulos originales, y
  ajusta el uso de memoria automáticamente incluso en tarjetas de 6–8 GB de VRAM.
- **A tu gusto:** 4 temas (Oscuro, Claro y dos variantes de alto contraste), modo automático según
  el sistema, densidad Cómoda o Compacta e interfaz completa en **Español** e **Inglés**.

---

## Requisitos

- **Sistema operativo:** Windows 10 u 11 (64 bits).
- **Tarjeta gráfica:** NVIDIA compatible con TensorRT recomendada para máxima velocidad. Si tu
  equipo no cuenta con compilador TensorRT, el motor utiliza OpenVINO como respaldo.
- **Salida de vídeos:** por defecto los archivos procesados se guardan en
  `Documentos/enhancr/outputs` (puedes cambiar la carpeta desde _Salida_ o _Ajustes_), sin
  sobrescribir versiones anteriores.

---

## Ejecutar desde el código fuente

> Esta sección es para quienes quieran compilar o desarrollar la aplicación localmente.

### Requisitos de desarrollo

- [Node.js](https://nodejs.org/) ≥ 22 y [pnpm](https://pnpm.io/)
- [Python](https://www.python.org/) ≥ 3.11
- Carpeta `runtime/` local con VapourSynth portable, `ffmpeg`/`ffprobe`, plugins (`vs-mlrt`,
  `LSMASHSource`, etc.) y los modelos `.onnx` en `runtime/models/`.

### Instalación y arranque

```bash
# Instalar dependencias de Node (monorepo)
pnpm install

# Crear entorno Python del backend
cd backend
python -m venv .venv
.venv\Scripts\pip install -e ".[dev]"
cd ..

# Abrir la aplicación en modo desarrollo
pnpm dev
```

### Comandos útiles

```bash
pnpm dev        # Abre la app en modo desarrollo
pnpm build      # Compila el escritorio y sus paquetes
pnpm test       # Ejecuta las pruebas de TypeScript y Python
pnpm verify     # Validación completa (formato, lint, tipos, fronteras, tests y build)
```

Para detalles técnicos sobre la estructura del monorepo y el sistema de diseño, consulta
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/DESIGN.md](docs/DESIGN.md).

---

## Licencia

Distribuido bajo licencia **GPL-3.0** (ver [LICENSE](LICENSE)), heredada del proyecto original
`enhancr`. Cada modelo ONNX conserva su propia licencia (MIT, Apache-2.0, CC BY-NC-SA 4.0, etc.).
