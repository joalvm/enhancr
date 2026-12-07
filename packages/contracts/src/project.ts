import { z } from 'zod';
import { jobStepSchema, outputSettingsSchema } from './job.js';

/** The shapes a canvas can take, written as `width:height`. */
export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '4:5', '21:9'] as const;

const idSchema = z
  .string()
  .uuid()
  .default(() => crypto.randomUUID());

/** The frame every clip is fitted into: its size in pixels and its exact frame rate. */
export const canvasSchema = z.object({
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  fpsNum: z.number().int().min(1),
  fpsDen: z.number().int().min(1),
});
export type Canvas = z.infer<typeof canvasSchema>;

/** What a project starts with, until its first video brings its own size and rate. */
export const DEFAULT_CANVAS: Canvas = { width: 1920, height: 1080, fpsNum: 30, fpsDen: 1 };

/** One source video the project cuts from; the file stays where it is. */
export const mediaItemSchema = z.object({
  id: idSchema,
  /** Absolute path of the file. */
  path: z.string().min(1),
  /** The file's name, as the library shows it. */
  name: z.string().min(1),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  fpsNum: z.number().int().min(1),
  fpsDen: z.number().int().min(1),
  /** Frames the file holds: every clip is cut in frames of its source. */
  frameCount: z.number().int().min(1),
});
export type MediaItem = z.infer<typeof mediaItemSchema>;

/** How a clip sits on the canvas; it is applied after the improvements, so moving it reprocesses nothing. */
export const framingSchema = z.object({
  /** 1 fits the clip inside the canvas; larger crops it. */
  zoom: z.number().min(0.01).max(100).default(1),
  /** Offset of the clip's centre from the canvas centre, in canvas widths; 0 centres it. */
  x: z.number().min(-1).max(1).default(0),
  /** The same, in canvas heights. */
  y: z.number().min(-1).max(1).default(0),
});
export type Framing = z.infer<typeof framingSchema>;

/** A stretch of one media on the timeline, shown the way its framing places it. */
export const clipSchema = z
  .object({
    id: idSchema,
    /** The media the clip cuts from. */
    mediaId: z.string().uuid(),
    /** First frame of the source the clip shows. */
    sourceStart: z.number().int().min(0),
    /** First frame after the clip: the clip shows `[sourceStart, sourceEnd)`. */
    sourceEnd: z.number().int().min(1),
    framing: framingSchema.prefault({}),
  })
  .refine((clip) => clip.sourceEnd > clip.sourceStart, {
    message: 'A clip ends after it starts',
    path: ['sourceEnd'],
  });
export type Clip = z.infer<typeof clipSchema>;

/** One lane of the timeline. */
export const trackSchema = z.object({
  kind: z.literal('video'),
  clips: z.array(clipSchema),
});
export type Track = z.infer<typeof trackSchema>;

/** An editing project: what it cuts from, the frame it builds and the improvements it applies. */
export const projectSchema = z
  .object({
    /** Also the name of the project's folder. */
    id: z.string().uuid(),
    media: z.array(mediaItemSchema),
    canvas: canvasSchema,
    /** One video track today; a list, so sound, effects and text join without rewriting it. */
    tracks: z.tuple([trackSchema]),
    /** The improvements every clip goes through; empty when the project only cuts. */
    steps: z.array(jobStepSchema),
    output: outputSettingsSchema,
    createdAt: z.number().int(),
    updatedAt: z.number().int(),
  })
  .superRefine((project, ctx) => {
    const frames = new Map(project.media.map((item) => [item.id, item.frameCount]));

    project.tracks[0].clips.forEach((clip, index) => {
      const count = frames.get(clip.mediaId);

      if (count === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['tracks', 0, 'clips', index, 'mediaId'],
          message: 'The clip names a media the project does not have',
        });
        return;
      }

      if (clip.sourceEnd > count) {
        ctx.addIssue({
          code: 'custom',
          path: ['tracks', 0, 'clips', index, 'sourceEnd'],
          message: 'The clip reaches past the end of its media',
        });
      }
    });
  });
export type Project = z.infer<typeof projectSchema>;

/** What the list of projects shows of each one. */
export const projectSummarySchema = z.object({
  id: z.string().uuid(),
  canvas: canvasSchema,
  /** Frames the timeline holds. */
  frames: z.number().int().min(0),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;
