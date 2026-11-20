import { ListVideo } from 'lucide-react';
import { useJobs } from '../../runtime/jobs';
import { JobCard } from './JobCard';

export function QueueView() {
  const jobs = useJobs((s) => s.jobs);
  const loaded = useJobs((s) => s.loaded);

  if (loaded && jobs.length === 0) return <EmptyQueue />;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-lg font-[590] tracking-tight text-primary">Queue</h1>
        <p className="tabular text-xs text-muted">
          {jobs.length === 0
            ? 'no jobs'
            : `${String(jobs.length)} job${jobs.length === 1 ? '' : 's'}`}
        </p>
      </header>
      {jobs.map((state) => (
        <JobCard key={state.spec.id} state={state} />
      ))}
    </div>
  );
}

function EmptyQueue() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-hairline bg-surface">
          <ListVideo size={20} strokeWidth={1.5} className="text-faint" />
        </div>
        <h1 className="text-md font-[590] text-primary">Queue is empty</h1>
        <p className="text-sm leading-relaxed text-muted">
          Pick a video from any workspace — interpolate, upscale or restore — and it will show up
          here with live progress.
        </p>
      </div>
    </div>
  );
}
