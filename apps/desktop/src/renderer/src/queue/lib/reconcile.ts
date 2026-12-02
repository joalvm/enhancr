import type { JobState } from '@contracts';

/** What became of each job while a list was on its way: its last state, or null once it was taken away. */
export type Touched = ReadonlyMap<string, JobState | null>;

/**
 * The list as it stands now, once what changed while it was on its way is
 * laid over it. A change that arrived after the list was taken is the newer
 * word about its job, and the list says nothing about a job it never saw.
 */
export function reconcile(listed: readonly JobState[], touched: Touched): JobState[] {
  const known = new Set(listed.map((job) => job.spec.id));
  const kept = listed.flatMap((job) => {
    const change = touched.get(job.spec.id);

    return change === null ? [] : [change ?? job];
  });
  const arrived = [...touched.values()].flatMap((job) =>
    job !== null && !known.has(job.spec.id) ? [job] : [],
  );

  return [...kept, ...arrived];
}
