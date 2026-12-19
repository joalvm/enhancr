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

const DENOISE: JobStep = jobStepSchema.parse({
  id: TWO,
  kind: 'denoise',
  model: 'drunet_color',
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
    const regrouped = { sigma: 15, model: 'drunet_color', kind: 'denoise', id: TWO };

    expect(canonicalSteps([rewritten])).toBe(canonicalSteps([{ ...rewritten, id: TWO }]));
    expect(canonicalSteps([regrouped])).toBe(canonicalSteps([DENOISE]));
  });

  it('keeps the order of the chain: the same steps the other way round are not the same chain', () => {
    const chain = [UPSCALE, DENOISE];
    const reversed = [...chain].reverse();

    expect(canonicalSteps(chain)).not.toBe(canonicalSteps(reversed));
  });
});

describe('recipeId', () => {
  it('is the SHA-256 of the canonical steps, in hex, cut to 16 digits', async () => {
    const chain = [UPSCALE, DENOISE];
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

  it('changes with a setting changed deep inside a step', async () => {
    const quieter = jobStepSchema.parse({ ...DENOISE, sigma: 20 });

    expect(await recipeId([quieter])).not.toBe(await recipeId([DENOISE]));
  });
});
