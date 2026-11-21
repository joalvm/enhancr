import { ListVideo, TriangleAlert } from 'lucide-react';
import { useJobs } from '../../runtime/jobs';
import { useSystem } from '../../runtime/system';
import { JobCard } from './JobCard';

export function QueueView() {
  const jobs = useJobs((s) => s.jobs);
  const loaded = useJobs((s) => s.loaded);
  const gpu = useSystem((s) => s.info?.gpus?.[0]);

  const notice = gpu !== undefined && gpu.vendor !== 'nvidia' ? <GpuNotice /> : null;

  if (loaded && jobs.length === 0) return <EmptyQueue notice={notice} />;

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
      {notice}
      {jobs.map((state) => (
        <JobCard key={state.spec.id} state={state} />
      ))}
    </div>
  );
}

/** Informational only — a compute-less GPU never blocks using the app. */
function GpuNotice() {
  return (
    <div className="hairline flex items-start gap-2.5 rounded-lg border-warning/25 bg-warning/5 p-3 text-xs text-muted">
      <TriangleAlert size={14} strokeWidth={1.5} className="mt-0.5 shrink-0 text-warning" />
      <p className="leading-relaxed">
        <span className="font-[510] text-primary">No GPU acceleration detected.</span> The GPU
        pipeline (TensorRT engines) needs an NVIDIA card — jobs will run on slower backends until
        one is available.
      </p>
    </div>
  );
}

function EmptyQueue({ notice }: { notice: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        {notice}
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
