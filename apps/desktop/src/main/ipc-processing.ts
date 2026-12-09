import type { IpcCommand } from '@contracts';
import type { IpcDeps } from './ipc-deps';

/** The commands about processing: what the project needs made, what is already made, and when to stop. */
export async function runProcessingCommand(
  command: IpcCommand,
  deps: Pick<IpcDeps, 'processing'>,
): Promise<unknown> {
  switch (command.type) {
    case 'processing:setTarget':
      return deps.processing.setTarget(command.target);
    case 'processing:inventory':
      return deps.processing.inventory(command.target);
    case 'processing:stop':
      return deps.processing.stop();
    default:
      throw new Error(`Unhandled processing command: ${command.type}`);
  }
}
