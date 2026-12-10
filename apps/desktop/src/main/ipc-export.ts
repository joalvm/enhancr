import type { IpcCommand } from '@contracts';
import type { IpcDeps } from './ipc-deps';

/** The commands about exporting: start one, stop it, and what the computer does once it ends. */
export async function runExportCommand(
  command: IpcCommand,
  deps: Pick<IpcDeps, 'exports'>,
): Promise<unknown> {
  switch (command.type) {
    case 'export:start':
      return deps.exports.start(command.project);
    case 'export:cancel':
      return deps.exports.cancel();
    case 'export:setWhenDone':
      return deps.exports.setWhenDone(command.whenDone);
    default:
      throw new Error(`Unhandled export command: ${command.type}`);
  }
}
