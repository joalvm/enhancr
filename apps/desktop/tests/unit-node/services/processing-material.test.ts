import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blockRequestSchema, recipeId } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import {
  foldersOf,
  found,
  manifestOf,
  materialOf,
  requestOf,
} from '../../../src/main/services/processing-material';
import { MEDIA, targetOf, wanted } from '../support/processing-harness';

const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const ID = '33333333-3333-4333-8333-333333333333';
const SECOND = '22222222-2222-4222-8222-222222222222';
const PROJECTS = 'D:/projects';

describe('a target’s material', () => {
  let root: string | undefined;

  afterEach(async () => {
    if (root !== undefined) {
      await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
      root = undefined;
    }
  });

  it('is worked out from where the projects live: its chain, the chain’s name, and its project', async () => {
    const target = targetOf([0]);

    expect(await materialOf(target, PROJECTS)).toEqual({
      steps: target.steps,
      recipe: await recipeId(target.steps),
      folder: path.join(PROJECTS, PROJECT, 'processed'),
    });
  });

  it('is refused for a project that is not one: no path the renderer sends reaches the disk', async () => {
    const stray = { ...targetOf([0]), project: '../outside' };

    await expect(materialOf(stray, PROJECTS)).rejects.toThrow('Not a project id');
  });

  it('is asked of the backend with the block: the chain it goes through, and where it is kept', async () => {
    const target = targetOf([2]);
    const material = await materialOf(target, PROJECTS);
    const request = requestOf(wanted(2), ID, material);

    expect(request).toEqual({
      id: ID,
      source: 'C:/videos/clip.mp4',
      frameCount: 240,
      fpsNum: 24,
      fpsDen: 1,
      index: 2,
      steps: target.steps,
      recipe: material.recipe,
      folder: path.join(material.folder, MEDIA, material.recipe),
    });
    expect(blockRequestSchema.safeParse(request).success).toBe(true);
  });

  it('is told by medium to an export: where the blocks it needs are kept, each medium apart, and once', async () => {
    const material = await materialOf(targetOf([0]), PROJECTS);
    const another = { ...wanted(0), media: SECOND };

    expect(foldersOf([wanted(0), wanted(2), another, wanted(1)], material)).toEqual({
      [MEDIA]: path.join(material.folder, MEDIA, material.recipe),
      [SECOND]: path.join(material.folder, SECOND, material.recipe),
    });
  });

  it('is made once the manifest is there, in its medium’s folder, named by the block’s place', async () => {
    const material = await materialOf(targetOf([2]), PROJECTS);

    expect(manifestOf(wanted(2), material)).toBe(
      path.join(material.folder, MEDIA, material.recipe, 'block-2.json'),
    );
  });

  it('is on disk exactly where its manifest is: the block that has one is made, the next is not', async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'enhancr-material-'));
    const target = targetOf([0, 1]);
    const material = await materialOf(target, root);
    const manifest = manifestOf(wanted(0), material);

    await fs.mkdir(path.dirname(manifest), { recursive: true });
    await fs.writeFile(manifest, '{}', 'utf-8');

    expect(await found(target, root)).toEqual({ material, onDisk: [true, false] });
  });

  it('is nowhere yet when no block was ever made: not made is not an error', async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'enhancr-material-'));

    expect((await found(targetOf([0]), root)).onDisk).toEqual([false]);
  });
});
