import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Project, ProjectSummary } from '@contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectStore } from '../../../src/main/services/projects';

const OTHER = '11111111-2222-4333-8444-555555555555';

const MEDIA = {
  id: OTHER,
  path: 'C:/videos/clip.mp4',
  name: 'clip.mp4',
  width: 1920,
  height: 1080,
  fpsNum: 24,
  fpsDen: 1,
  frameCount: 1440,
};

const CLIP = {
  id: OTHER,
  mediaId: OTHER,
  sourceStart: 0,
  sourceEnd: 240,
  framing: { zoom: 1, x: 0, y: 0 },
};

describe('ProjectStore', () => {
  let root: string;
  let store: ProjectStore;
  let clock: number;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'enhancr-projects-'));
    clock = 1_000;
    store = new ProjectStore({ folder: () => root, now: () => (clock += 1) });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });

  function fileOf(id: string): string {
    return path.join(root, id, 'project.json');
  }

  it('creates an empty project in a folder named after it', async () => {
    const project = await store.create();

    expect(project).toMatchObject({
      media: [],
      steps: [],
      tracks: [{ kind: 'video', clips: [] }],
      canvas: { width: 1920, height: 1080, fpsNum: 30, fpsDen: 1 },
    });
    expect(JSON.parse(await fs.readFile(fileOf(project.id), 'utf-8'))).toEqual(project);
  });

  it('keeps a project whole, the way it was saved', async () => {
    const created = await store.create();
    const saved = await store.save({
      ...created,
      media: [MEDIA],
      tracks: [{ kind: 'video', clips: [CLIP] }],
    });

    expect(await store.open(created.id)).toEqual(saved);
    expect(saved.updatedAt).toBeGreaterThan(created.updatedAt);
    expect(saved.createdAt).toBe(created.createdAt);
  });

  it('refuses to keep anything that is not a project, and leaves the file as it was', async () => {
    const created = await store.create();

    await expect(store.save({ ...created, tracks: [] } as unknown as Project)).rejects.toThrow();

    expect(await store.open(created.id)).toEqual(created);
  });

  it('lists the projects, the one changed last first, with the length of its timeline', async () => {
    const first = await store.create();
    const second = await store.create();
    const cut = await store.save({
      ...first,
      media: [MEDIA],
      tracks: [{ kind: 'video', clips: [CLIP] }],
    });
    const listed: ProjectSummary[] = [
      {
        id: first.id,
        canvas: cut.canvas,
        frames: 240,
        createdAt: cut.createdAt,
        updatedAt: cut.updatedAt,
      },
      {
        id: second.id,
        canvas: second.canvas,
        frames: 0,
        createdAt: second.createdAt,
        updatedAt: second.updatedAt,
      },
    ];

    expect(await store.list()).toEqual(listed);
  });

  it('lists nothing where no project was ever made', async () => {
    const empty = new ProjectStore({ folder: () => path.join(root, 'nowhere'), now: Date.now });

    expect(await empty.list()).toEqual([]);
  });

  it('says nothing of a project whose file is damaged or missing, and says so in the log', async () => {
    const good = await store.create();
    const damaged = await store.create();
    const missing = await store.create();
    await fs.writeFile(fileOf(damaged.id), '{not json', 'utf-8');
    await fs.rm(fileOf(missing.id));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect((await store.list()).map((summary) => summary.id)).toEqual([good.id]);
    expect(logged).toHaveBeenCalledTimes(2);
  });

  it('says nothing of a folder that holds no project, or one filed under another id', async () => {
    const own = await store.create();
    const stray = await store.create();
    await fs.mkdir(path.join(root, OTHER));
    await fs.copyFile(fileOf(stray.id), fileOf(OTHER));
    await fs.mkdir(path.join(root, 'notes'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect((await store.list()).map((summary) => summary.id)).toEqual([stray.id, own.id]);
  });

  it('refuses to open a project that is not there', async () => {
    await expect(store.open(OTHER)).rejects.toThrow('could not be read');
  });

  it('refuses a project whose file no longer describes one', async () => {
    const created = await store.create();
    await fs.writeFile(fileOf(created.id), JSON.stringify({ ...created, tracks: [] }), 'utf-8');

    await expect(store.open(created.id)).rejects.toThrow('is damaged');
  });

  it('lists and opens a project an older version saved with the bundled clean-up, its fixes as steps', async () => {
    const created = await store.create();
    // Written by hand: no version writes this step any more; the projects on disk still carry it.
    const bundled = {
      id: OTHER,
      kind: 'restore',
      model: 'drunet_color',
      numStreams: 4,
      deband: { enabled: true, range: 15, y: 64, cb: 64, cr: 64 },
      temporal: { enabled: false, thsad: 400, blockSize: 16 },
      denoiseML: { enabled: true, sigma: 15 },
      spatial: { enabled: false, sigma: 2, blockSize: 16 },
      sharpen: { enabled: false, strength: 0.4 },
      grain: { enabled: false, strength: 4, seed: 1 },
    };
    await fs.writeFile(
      fileOf(created.id),
      JSON.stringify({ ...created, steps: [bundled] }),
      'utf-8',
    );

    expect((await store.list()).map((summary) => summary.id)).toEqual([created.id]);

    const opened = await store.open(created.id);

    expect(opened.steps.map((step) => step.kind)).toEqual(['deband', 'denoise']);
    expect(opened.steps[1]).toMatchObject({ model: 'drunet_color', sigma: 15, numStreams: 4 });
    expect(opened.tracks).toEqual(created.tracks);
  });

  it('refuses an id that is not one, before it touches the disk', async () => {
    const created = await store.create();

    await expect(store.open('../outside')).rejects.toThrow('Not a project id');
    await expect(store.remove('..')).rejects.toThrow('Not a project id');
    expect(JSON.parse(await fs.readFile(fileOf(created.id), 'utf-8'))).toEqual(created);
  });

  it('removes a project with everything in its folder', async () => {
    const created = await store.create();
    const material = path.join(root, created.id, 'processed', 'block-0.mkv');
    await fs.mkdir(path.dirname(material), { recursive: true });
    await fs.writeFile(material, 'material');

    await store.remove(created.id);

    expect(await fs.readdir(root)).toEqual([]);
  });
});
