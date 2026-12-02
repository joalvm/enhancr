/**
 * The words of the shell around the workspace: the title bar, the two dialogs,
 * the words more than one screen shares, and the one error screen.
 */
import type { ModelCategory, ModelUse } from '@contracts';

export const shell = {
  app: { name: 'enhancr' },

  common: {
    advanced: 'Advanced',
    strength: 'Strength',
    strengthLow: 'Gentle',
    strengthHigh: 'Strong',
    model: 'AI model',
    notInstalled: 'Not installed',
  },

  titlebar: {
    noVideo: 'No video loaded',
    models: 'Models',
    settings: 'Settings',
    minimize: 'Minimize',
    maximize: 'Maximize',
    restore: 'Restore',
    close: 'Close',
  },

  backend: {
    connecting: 'Starting up…',
    noGpu: 'No graphics card detected',
  },

  models: {
    title: 'Models',
    close: 'Close',
    hint: 'To add a model, drop its .onnx file into the models folder. It shows up here, ready to use.',
    openFolder: 'Open models folder',
    engineReady: 'Optimized',
    engineMissing: 'Not optimized yet',
    engineHint:
      'Optimizing adapts a model to this graphics card, so it runs faster. Once is enough.',
    build: 'Optimize',
    buildDone: 'Optimized',
    buildFailed: 'Optimizing failed',
    missing: 'Not installed',
    none: 'No models of this kind yet',
    scale: (scale: number) => `${String(scale)}× bigger`,
    /** A model's own name and how much bigger it makes the picture, short enough to sit beside its name for a person. */
    tagged: (name: string, scale: number) => `${name} ${String(scale)}×`,
    others: 'Other models',
    categories: {
      upscale: 'Increase resolution',
      interpolate: 'Smooth motion',
      restore: 'Clean up picture',
    } satisfies Record<ModelCategory, string>,
    /** What each recommended model is for, in a person's words. */
    uses: {
      liveAction: 'For real-life video',
      animation: 'For anime and drawings',
      anyVideo: 'For any video',
      colorVideo: 'For color video',
      compression: 'For compressed video',
      monochromeVideo: 'For black-and-white video',
    } satisfies Record<ModelUse, string>,
    phases: { parsing: 'Reading', building: 'Building', refitting: 'Adjusting', done: 'Done' },
    loading: 'Loading the models…',
  },

  settings: {
    title: 'Settings',
    close: 'Close',
    saved: 'Changes are saved as you make them',
    folder: 'Save finished videos in',
    defaults: 'New enhancements',
    streams: 'Parallel processing streams',
    streamsHint:
      'More is faster, until the graphics card runs out of memory. 4 suits most computers.',
    tiling: 'Process in tiles by default',
    tilingHint: 'New resolution enhancements start with tiles on',
    sceneDetection: 'Detect scene cuts by default',
    sceneDetectionHint: 'New smooth-motion enhancements skip cuts',
    technical: 'Technical details',
    gpu: 'Graphics card',
    runtimePython: 'Python',
    runtimeVspipe: 'VSPipe',
    runtimeFfmpeg: 'ffmpeg',
    runtimeModels: 'Models folder',
    openModels: 'Open models folder',
    notFound: 'Not found',
  },

  error: { title: 'Something went wrong', reload: 'Reload' },
} as const;
