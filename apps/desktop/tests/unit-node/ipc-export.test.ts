import { exportStateSchema, ipcCommandSchema } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import type { IpcDeps } from '../../src/main/ipc-deps';
import { runExportCommand } from '../../src/main/ipc-export';
import {
  closeExportHarness,
  createExportHarness,
  type ExportHarness,
} from './support/export-harness';
import { projectOf } from './support/processing-harness';

describe('export commands over the bridge', () => {
  let h: ExportHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeExportHarness(h);
      h = undefined;
    }
  });

  function deps(): Pick<IpcDeps, 'exports'> {
    if (h === undefined) {
      throw new Error('No export service was made');
    }

    return { exports: h.exports };
  }

  it('start hands the project over and answers with how the export stands', async () => {
    h = await createExportHarness();
    const command = ipcCommandSchema.parse({ type: 'export:start', project: projectOf() });

    // What comes back over the bridge is nobody's word until the contract says it is a state.
    const state = exportStateSchema.parse(await runExportCommand(command, deps()));

    expect(state).toMatchObject({ status: 'blocks', blocksDone: 0, blocksTotal: 3 });
    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });

  it('cancel stops the export and answers with how it ended', async () => {
    h = await createExportHarness();
    await h.exports.start({ ...projectOf(), steps: [] });
    const command = ipcCommandSchema.parse({ type: 'export:cancel' });

    const state = exportStateSchema.parse(await runExportCommand(command, deps()));

    expect(state).toMatchObject({ status: 'cancelled', output: null });
    expect(h.backend.commands()).toEqual(['export.run', 'export.cancel']);
  });

  it('setWhenDone answers with the state that carries it', async () => {
    h = await createExportHarness();
    await h.exports.start({ ...projectOf(), steps: [] });
    const command = ipcCommandSchema.parse({ type: 'export:setWhenDone', whenDone: 'sleep' });

    const state = exportStateSchema.parse(await runExportCommand(command, deps()));

    expect(state).toMatchObject({ status: 'composing', whenDone: 'sleep' });
  });

  it('refuses a command that is not one of its own, naming it', async () => {
    h = await createExportHarness();

    await expect(runExportCommand({ type: 'processing:stop' }, deps())).rejects.toThrow(
      'Unhandled export command: processing:stop',
    );
  });
});
