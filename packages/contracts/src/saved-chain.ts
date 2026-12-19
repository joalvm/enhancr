import { z } from 'zod';
import {
  debandStepSchema,
  denoiseStepSchema,
  grainStepSchema,
  sharpenStepSchema,
  spatialStepSchema,
  temporalStepSchema,
} from './enhance-steps.js';
import { type JobStep, OPTION_ORDER } from './job.js';
import { numStreamsSchema } from './step-fields.js';

/**
 * A chain as an older version saved it, brought forward to the steps of today. Before every
 * option was a step of its own, the chain carried one bundled clean-up with six fixes inside:
 * each fix it had on becomes a step of its own with the numbers it carried. Reading only —
 * nothing writes the bundled shape again.
 */

/** One fix of the bundled clean-up as it was saved: whether it was on, and whatever numbers it carried. */
const SAVED_FIX = z.looseObject({ enabled: z.boolean().default(false) });

type SavedFix = z.infer<typeof SAVED_FIX>;

/** The bundled clean-up, the way chains on disk still carry it. */
const BUNDLED = z.object({
  kind: z.literal('restore'),
  /** The denoiser's model; only the noise fix needs it. */
  model: z.string().min(1).nullish(),
  numStreams: numStreamsSchema,
  deband: SAVED_FIX.nullish(),
  temporal: SAVED_FIX.nullish(),
  denoiseML: SAVED_FIX.nullish(),
  spatial: SAVED_FIX.nullish(),
  sharpen: SAVED_FIX.nullish(),
  grain: SAVED_FIX.nullish(),
});

type Bundled = z.infer<typeof BUNDLED>;

/** The fixes in the order the bundled clean-up ran them. */
const FIXES = ['deband', 'temporal', 'denoiseML', 'spatial', 'sharpen', 'grain'] as const;
type Fix = (typeof FIXES)[number];

/** What one fix becomes, read by the schema of the step it stood for; null for one left behind on purpose. */
type Brought = (saved: Bundled) => z.ZodSafeParseResult<JobStep> | null;

/** The numbers of a saved fix, without the switch it was saved with. */
function numbersOf(saved: SavedFix): Record<string, unknown> {
  const { enabled: _on, ...numbers } = saved;

  return numbers;
}

/** A step of its own: a new identity, its kind, and the numbers the fix carried. */
function stepOf(
  kind: 'deband' | 'temporal' | 'spatial' | 'sharpen' | 'grain',
  saved: SavedFix | null | undefined,
): Record<string, unknown> {
  return { id: crypto.randomUUID(), kind, ...numbersOf(saved ?? { enabled: true }) };
}

const BROUGHT: Record<Fix, Brought> = {
  deband: ({ deband }) => debandStepSchema.safeParse(stepOf('deband', deband)),
  temporal: ({ temporal }) => temporalStepSchema.safeParse(stepOf('temporal', temporal)),
  // Noise was never taken out without a model: a fix saved without one stays behind.
  denoiseML: ({ denoiseML, model, numStreams }) =>
    model === null || model === undefined
      ? null
      : denoiseStepSchema.safeParse({
          id: crypto.randomUUID(),
          kind: 'denoise',
          model,
          sigma: denoiseML?.sigma,
          numStreams,
        }),
  spatial: ({ spatial }) => spatialStepSchema.safeParse(stepOf('spatial', spatial)),
  sharpen: ({ sharpen }) => sharpenStepSchema.safeParse(stepOf('sharpen', sharpen)),
  grain: ({ grain }) => grainStepSchema.safeParse(stepOf('grain', grain)),
};

/**
 * The steps the bundled clean-up stands for, one per fix it had on; null when a fix on cannot
 * be read as the step it stood for — then nothing of the clean-up is invented.
 */
function stepsOf(saved: Bundled): JobStep[] | null {
  const steps: JobStep[] = [];

  for (const fix of FIXES) {
    if (saved[fix]?.enabled !== true) {
      continue;
    }

    const made = BROUGHT[fix](saved);

    if (made === null) {
      continue;
    }

    if (!made.success) {
      return null;
    }

    steps.push(made.data);
  }

  return steps;
}

/** The steps one saved step stands for: the clean-up opens into its fixes, and anything else stands as it is. */
function brought(step: unknown): readonly unknown[] {
  const read = BUNDLED.safeParse(step);

  if (!read.success) {
    return [step];
  }

  // Left for the contract to refuse: a clean-up that cannot be read whole is not made up.
  return stepsOf(read.data) ?? [step];
}

const KIND = z.object({ kind: z.string() });
const WITH_CHAIN = z.object({ steps: z.array(z.unknown()) });

/** Where a step sits in the order the video goes through the options; anything else goes last. */
function rankOf(step: unknown): number {
  const read = KIND.safeParse(step);
  const at = read.success ? OPTION_ORDER.findIndex((kind) => kind === read.data.kind) : -1;

  return at === -1 ? OPTION_ORDER.length : at;
}

/** A saved chain brought to the steps of today, in the order the video goes through them. */
export function bringForwardChain(steps: readonly unknown[]): unknown[] {
  return steps.flatMap(brought).sort((first, second) => rankOf(first) - rankOf(second));
}

/** A project as its file holds it, with its chain brought forward; whatever is not one comes back as it is. */
export function bringForwardProject(file: unknown): unknown {
  const read = WITH_CHAIN.safeParse(file);

  return read.success && typeof file === 'object' && file !== null
    ? { ...file, steps: bringForwardChain(read.data.steps) }
    : file;
}
