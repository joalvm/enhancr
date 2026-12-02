import type { BackendErrorCode } from '@contracts';

/** What went wrong between the main process and the backend, beyond what the backend reported. */
export type PipelineErrorCode = BackendErrorCode | 'disconnected' | 'timeout' | 'protocol';

export class PipelineError extends Error {
  readonly code: PipelineErrorCode;

  constructor(code: PipelineErrorCode, message: string) {
    super(message);
    this.name = 'PipelineError';
    this.code = code;
  }
}
