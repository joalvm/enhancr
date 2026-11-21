import type { JobSpec, JobState, JobStep } from '@contracts';
import { call } from './bridge';

const defaultOutput: JobSpec['output'] = {
  directory: null,
  container: 'mkv',
  videoCodec: 'auto',
  quality: 18,
  hardwareEncoder: true,
  bitDepth: '8',
};

/** One input video + the configured steps = one job in the queue. */
export async function createJob(
  inputPath: string,
  steps: JobStep[],
  output: JobSpec['output'] = defaultOutput,
): Promise<JobState> {
  const spec: JobSpec = {
    id: crypto.randomUUID(),
    inputPath,
    output,
    steps,
    createdAt: Date.now(),
  };
  return call<JobState>({ type: 'jobs:create', spec });
}
