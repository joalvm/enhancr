import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type JobStep, jobStepSchema } from '../src/job.js';
import { canonicalSteps, recipeId } from '../src/recipe.js';

const ONE = '11111111-2222-4333-8444-555555555555';
const TWO = '22222222-2222-4222-8222-222222222222';

const UPSCALE: JobStep = {
  id: ONE,
  kind: 'upscale',
  model: 'realesrgan-animevideo-x2',
  size: 1080,
  tiling: false,
  numStreams: 4,
};

const RESTORE: JobStep = jobStepSchema.parse({
  id: TWO,
  kind: 'restore',
  denoiseML: { enabled: true },
});

describe('canonicalSteps', () => {
  it('spells a step one way: no id, every default filled in, the fields as the schema lists them', () => {
    // A step as a chain saved before it carried its defaults.
    const bare = { id: TWO, kind: 'upscale', model: 'm' };

    expect(canonicalSteps([bare])).toBe(
      canonicalSteps([{ ...bare, tiling: false, numStreams: 4 }]),
    );
    expect(canonicalSteps([bare])).toBe(
      '[{"kind":"upscale","model":"m","tiling":false,"numStreams":4}]',
    );
  });

  it('is the same for a chain written with other ids, or its fields in another order', () => {
    const rewritten = { model: 'm', numStreams: 4, tiling: false, kind: 'upscale', id: ONE };
    const regrouped = {
      kind: 'restore',
      id: TWO,
      deband: { cr: 64, cb: 64, y: 64, range: 15, enabled: false },
      faces: { maxFaces: 4, fidelity: 0.5, enabled: false },
      denoiseML: { sigma: 15, enabled: true },
    };

    expect(canonicalSteps([rewritten])).toBe(canonicalSteps([{ ...rewritten, id: TWO }]));
    expect(canonicalSteps([regrouped])).toBe(canonicalSteps([RESTORE]));
  });

  it('keeps the order of the chain: the same steps the other way round are not the same chain', () => {
    const chain = [UPSCALE, RESTORE];
    const reversed = [...chain].reverse();

    expect(canonicalSteps(chain)).not.toBe(canonicalSteps(reversed));
  });
});

describe('recipeId', () => {
  it('is the SHA-256 of the canonical steps, in hex, cut to 16 digits', async () => {
    const chain = [UPSCALE, RESTORE];
    const digest = createHash('sha256').update(canonicalSteps(chain)).digest('hex');

    expect(await recipeId(chain)).toBe(digest.slice(0, 16));
    expect(await recipeId(chain)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('names alike a chain written another way, and apart two chains that differ', async () => {
    const copied = { ...UPSCALE, id: TWO };
    const taller = { ...UPSCALE, size: 2160 };

    expect(await recipeId([copied])).toBe(await recipeId([UPSCALE]));
    expect(await recipeId([taller])).not.toBe(await recipeId([UPSCALE]));
  });

  it('changes with a mode switched deep inside a step', async () => {
    const withFaces = jobStepSchema.parse({ ...RESTORE, faces: { enabled: true } });

    expect(await recipeId([withFaces])).not.toBe(await recipeId([RESTORE]));
  });
});
