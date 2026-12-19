import { ipcCommandSchema, processingInventorySchema, processingStateSchema } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import type { IpcDeps } from '../../src/main/ipc-deps';
import { runProcessingCommand } from '../../src/main/ipc-processing';
import {
  closeProcessingHarness,
  createProcessingHarness,
  MEDIA,
  type ProcessingHarness,
  putOnDisk,
  targetOf,
} from './support/processing-harness';

describe('processing commands over the bridge', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }
  });

  function deps(): Pick<IpcDeps, 'processing'> {
    if (h === undefined) {
      throw new Error('No scheduler was made');
    }

    return { processing: h.scheduler };
  }

  it('setTarget hands the target over and answers with how it stands', async () => {
    h = await createProcessingHarness();
    const command = ipcCommandSchema.parse({
      type: 'processing:setTarget',
      target: targetOf([0, 1]),
    });

    // What comes back over the bridge is nobody's word until the contract says it is a state.
    const state = processingStateSchema.parse(await runProcessingCommand(command, deps()));

    expect(state).toMatchObject({ done: 0, pending: 1, active: { block: { index: 0 } } });
    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });

  it('inventory answers for each block of the target, and asks the backend for nothing', async () => {
    h = await createProcessingHarness();
    const target = targetOf([0, 1]);
    await putOnDisk(target, h.root, [1]);
    const command = ipcCommandSchema.parse({ type: 'processing:inventory', target });

    const made = processingInventorySchema.parse(await runProcessingCommand(command, deps()));

    expect(made).toEqual([false, true]);
    expect(h.asked).toEqual([]);
  });

  it('stop takes the target away and answers with what is still on the card', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0]));
    const command = ipcCommandSchema.parse({ type: 'processing:stop' });

    const state = processingStateSchema.parse(await runProcessingCommand(command, deps()));

    expect(state).toEqual({
      done: 0,
      pending: 0,
      active: { block: { media: MEDIA, index: 0 }, progress: 0 },
      failure: null,
    });
  });

  it('refuses a command that is not one of its own, naming it', async () => {
    h = await createProcessingHarness();

    await expect(runProcessingCommand({ type: 'jobs:list' }, deps())).rejects.toThrow(
      'Unhandled processing command: jobs:list',
    );
  });
});
