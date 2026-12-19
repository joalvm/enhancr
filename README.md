# enhancr

**English** · [Español](README.es.md)

A desktop app that enhances your videos with AI on your own computer, without uploading anything to the cloud.

With **enhancr** you can clean up noisy or heavily compressed videos, increase their resolution and make motion smoother, switching on one by one the enhancements you need.

---

## What you can do with your videos

### Clean up the picture, one fix at a time

Restore old videos, footage shot in low light, or files that were compressed too hard. Each fix is an option of its own, with its switch:

- **Remove noise** with AI (`DRUNet` for color video, compression deblocking, or black and white).
- **Reduce flicker** between frames.
- **Smooth color banding** in skies and gradients.
- **Smooth residual noise**, **sharpen details** and **add film grain** to keep a natural look.

### Upscale

Double the size of the video (`2×`) while keeping edges sharp and textures natural:

- **LiveActionV1**, tuned for real footage and film, without making faces look plastic.
- **AnimeSharpV4 Fast**, tuned for animation and illustration.

### Smooth motion

Generate in-between frames (`2×`, `3×` or `4×`) with **RIFE 4.26**. Scene cuts are detected automatically, so two different shots are never blended together.

### Switch on what you need

The eight options are always in view, in the order the video goes through them. Switch on the ones you want, or start from a preset (_Restore old video_, _Upscale to 4K_, _Smoother motion_, _Anime and drawings_). Before you start, see at a glance how the resolution and frame rate will change. An option your video has no use for, or whose model is missing, is greyed out and says why.

---

## Built to be easy to use

- **Drop and go.** Open any video and step through it frame by frame in the built-in viewer. Format, orientation, resolution and frame rate do not matter.
- **Simple by default, powerful when you need it.** The settings that matter are always in view, each with a clear explanation. Technical options stay folded under **Advanced**: the codec (`HEVC`, `H.264` or `AV1`), quality, GPU encoding, tiled processing and scene sensitivity.
- **A queue that persists.** Add several videos in a row and follow each job's speed (`fps`), time remaining and detailed log. You can pause or retry, and the queue survives closing the app.
- **Bring your own models.** Copy any `.onnx` model into your models folder and it shows up ready to use.
- **Easy on your disk and your GPU.**
  - Videos are processed as a stream, without writing temporary frames to disk.
  - The original audio, subtitles and chapters are kept.
  - Memory use adjusts itself, even on cards with 6–8 GB of VRAM.
- **Make it yours.**
  - 4 themes: Dark, Light and two high-contrast variants, plus an automatic mode that follows the system.
  - Comfortable or Compact density.
  - The whole interface in **English** and **Spanish**.

---

## Requirements

- **Operating system:** Windows 10 or 11 (64-bit).
- **Graphics card:** an NVIDIA card with TensorRT support is recommended for top speed. Without a TensorRT compiler, the engine falls back to OpenVINO.
- **Where videos go:** by default, processed files are saved to `Documents/enhancr/outputs` and never overwrite earlier versions. You can change the folder under _Output_ or _Settings_.

---

## Run from source

> This section is for people who want to build or develop the app locally.

### Development requirements

- [Node.js](https://nodejs.org/) ≥ 22 and [pnpm](https://pnpm.io/)
- [Python](https://www.python.org/) ≥ 3.11
- A local `runtime/` folder with:
  - portable VapourSynth;
  - `ffmpeg` and `ffprobe`;
  - the plugins (`vs-mlrt`, `LSMASHSource`, etc.);
  - the `.onnx` models in `runtime/models/`.

### Install and start

```bash
# Install the Node dependencies (monorepo)
pnpm install

# Create the backend's Python environment
cd backend
python -m venv .venv
.venv\Scripts\pip install -e ".[dev]"
cd ..

# Open the app in development mode
pnpm dev
```

### Useful commands

```bash
pnpm dev        # Opens the app in development mode
pnpm build      # Builds the desktop app and its packages
pnpm test       # Runs the TypeScript and Python tests
pnpm verify     # Full check: format, lint, types, boundaries, tests and build
```

For the structure of the monorepo and the design system, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DESIGN.md](docs/DESIGN.md).

---

## License

Released under the **GPL-3.0** license (see [LICENSE](LICENSE)), inherited from the original `enhancr` project. Each ONNX model keeps its own license (MIT, Apache-2.0, CC BY-NC-SA 4.0, etc.).
