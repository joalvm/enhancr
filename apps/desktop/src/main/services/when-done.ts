import { execFile } from 'node:child_process';
import type { WhenDone } from '@contracts';
import { app } from 'electron';

/** Seconds Windows waits before shutting down, so a person at the desk can still stop it (`shutdown /a`). */
const SHUTDOWN_GRACE_SECONDS = 60;

const ACTIONS: Record<Exclude<WhenDone, 'nothing'>, () => void> = {
  quit: () => app.quit(),
  sleep: () => run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']),
  shutdown: () => run('shutdown.exe', ['/s', '/t', String(SHUTDOWN_GRACE_SECONDS)]),
};

function run(command: string, args: readonly string[]): void {
  execFile(command, args, (error) => {
    if (error !== null) {
      console.error(`[queue] could not run "${command}" once the queue finished:`, error);
    }
  });
}

/** What the user asked to happen once the queue ran out of work. */
export function afterQueue(whenDone: WhenDone): void {
  if (whenDone !== 'nothing') {
    ACTIONS[whenDone]();
  }
}
