import type { IpcCommand } from '@contracts';
import type { IpcDeps } from './ipc-deps';

/** The commands about projects: make one, open it, keep it, list them and throw one away. */
export async function runProjectCommand(
  command: IpcCommand,
  deps: Pick<IpcDeps, 'projects'>,
): Promise<unknown> {
  switch (command.type) {
    case 'project:create':
      return deps.projects.create();
    case 'project:open':
      return deps.projects.open(command.id);
    case 'project:save':
      return deps.projects.save(command.project);
    case 'project:list':
      return deps.projects.list();
    case 'project:delete':
      await deps.projects.remove(command.id);
      return null;
    default:
      throw new Error(`Unhandled project command: ${command.type}`);
  }
}
