import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ipcCommandSchema, projectSchema, projectSummarySchema } from '@contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { IpcDeps } from '../../src/main/ipc-deps';
import { runProjectCommand } from '../../src/main/ipc-projects';
import { ProjectStore } from '../../src/main/services/projects';

describe('project commands over the bridge', () => {
  let root: string;
  let deps: Pick<IpcDeps, 'projects'>;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'enhancr-projects-ipc-'));
    deps = { projects: new ProjectStore({ folder: () => root, now: Date.now }) };
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });

  it('makes a project, opens it, keeps it, lists it and throws it away', async () => {
    const created = projectSchema.parse(
      await runProjectCommand(ipcCommandSchema.parse({ type: 'project:create' }), deps),
    );

    expect(
      projectSchema.parse(
        await runProjectCommand(
          ipcCommandSchema.parse({ type: 'project:open', id: created.id }),
          deps,
        ),
      ),
    ).toEqual(created);

    const saved = projectSchema.parse(
      await runProjectCommand(
        ipcCommandSchema.parse({ type: 'project:save', project: created }),
        deps,
      ),
    );
    const listed = projectSummarySchema
      .array()
      .parse(await runProjectCommand(ipcCommandSchema.parse({ type: 'project:list' }), deps));

    expect(saved.id).toBe(created.id);
    expect(listed).toMatchObject([{ id: created.id, frames: 0 }]);

    await runProjectCommand(
      ipcCommandSchema.parse({ type: 'project:delete', id: created.id }),
      deps,
    );

    expect(await fs.readdir(root)).toEqual([]);
  });

  it('refuses to open a project that is not there, with the reason', async () => {
    const command = ipcCommandSchema.parse({
      type: 'project:open',
      id: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
    });

    await expect(runProjectCommand(command, deps)).rejects.toThrow('could not be read');
  });
});
