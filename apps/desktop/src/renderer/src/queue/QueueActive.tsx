import type { JobState } from '@contracts';
import { useStore } from 'zustand';
import { msg } from '../app/messages';
import { Meter } from '../components/ui/Meter';
import { basename, formatEta, formatRate } from '../media/format';
import { statusView } from './lib/status';
import { selectActiveJob, selectJobCount } from './queue-selectors';
import { queueStore } from './queue-store';

type Fact = {
  /** Stable from tick to tick, so the line is not rebuilt every time a number moves. */
  key: string;
  text: string;
};

/** The frames done so far; null while the job does not know how many there are. */
function framesDone(job: JobState): string | null {
  const { currentFrame, totalFrames } = job;

  return currentFrame !== null && totalFrames !== null
    ? msg.queue.frames(currentFrame, totalFrames)
    : null;
}

/** The numbers of a running job; one it does not have yet is left out, because a dash says nothing. */
function factsOf(job: JobState): Fact[] {
  const facts = [
    { key: 'frames', text: framesDone(job) },
    { key: 'rate', text: job.fps === null ? null : `${formatRate(job.fps)} fps` },
    { key: 'eta', text: job.etaSeconds === null ? null : formatEta(job.etaSeconds) },
  ];

  return facts.filter((fact): fact is Fact => fact.text !== null);
}

/** What the graphics card is doing, in numbers: which video, how far, how fast, how long is left. */
export function QueueActive() {
  const job = useStore(queueStore, selectActiveJob);
  const count = useStore(queueStore, selectJobCount);

  if (job === null) {
    return (
      <div data-part="queue-active" className="flex min-w-0 flex-1 justify-end">
        <span className="truncate text-xs text-muted">
          {count === 0 ? msg.queue.empty : msg.queue.idle}
        </span>
      </div>
    );
  }

  return (
    <div
      data-part="queue-active"
      className="flex min-w-0 flex-1 items-center justify-end gap-3 text-xs text-muted tabular-nums"
    >
      {/* Spoken when the job changes state: the line is the only place the queue says what is happening. */}
      <span aria-live="polite" className="min-w-0 truncate">
        <span className="text-secondary">{basename(job.spec.inputPath)}</span>
        {' · '}
        {statusView(job).label}
      </span>
      <div className="w-24 shrink-0">
        <Meter value={job.progress} tone="running" />
      </div>
      {factsOf(job).map((fact) => (
        <span key={fact.key} className="shrink-0">
          {fact.text}
        </span>
      ))}
    </div>
  );
}
