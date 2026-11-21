import { subscribeEvents } from './bridge';
import { useConnection } from './connection';
import { useJobs } from './jobs';

/** Single event pump: main-process pushes fan out to the stores that care. */
export function installEventPump(): () => void {
  return subscribeEvents((event) => {
    switch (event.type) {
      case 'job:updated':
        useJobs.getState().applyEvent(event.state);
        break;
      case 'job:removed':
        useJobs.getState().dropJob(event.id);
        break;
      case 'pipeline:status':
        useConnection.getState().setConnected(event.connected);
        break;
      case 'job:log':
        break; // terminal log view arrives with the pipeline phase
    }
  });
}
