import { promises as fs } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PreviewService, previewsPath } from '../../../src/main/services/preview';
import { createJobsHarness, flush, type JobsHarness } from '../support/jobs-harness';

describe('preview folder', () => {
  let h: JobsHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      h.store.dispose();
      h.client.stop();
      await flush();
      await h.store.saved();
      await fs.rm(h.dir, { recursive: true, force: true });
      h = undefined;
    }
  });

  it('lives under the data folder, so another instance never clears what this one rendered', async () => {
    // The single-instance lock lives in the data folder: two apps open at once have two of them.
    h = await createJobsHarness();
    const mine = previewsPath(path.join(h.dir, 'data-of-this-app'));
    const theirs = previewsPath(path.join(h.dir, 'data-of-another-app'));
    await fs.mkdir(theirs, { recursive: true });
    await fs.writeFile(path.join(theirs, 'done.mp4'), 'a rendered stretch');

    const previews = new PreviewService({
      pipeline: h.client,
      jobs: h.store,
      dir: mine,
      onState: () => undefined,
    });
    await previews.prepare();

    expect(await fs.readdir(mine)).toEqual([]);
    expect(await fs.readFile(path.join(theirs, 'done.mp4'), 'utf8')).toBe('a rendered stretch');
  });
});
