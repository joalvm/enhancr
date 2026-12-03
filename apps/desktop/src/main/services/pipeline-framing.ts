import {
  type BackendCommand,
  type BackendEvent,
  type BackendResponse,
  backendEventSchema,
  backendResponseSchema,
} from '@contracts';

import type { PipelineError } from './pipeline-error';

export type PipelineEvents = {
  event: (event: BackendEvent) => void;
  /** True once the backend announced the protocol; false the moment it is gone. */
  status: (connected: boolean) => void;
};

export type CallOptions = {
  /** How long the command may take to answer; null waits however long it takes. */
  timeoutMs: number | null;
};

export type PendingCall = {
  resolve: (value: unknown) => void;
  reject: (reason: PipelineError) => void;
  timer: NodeJS.Timeout | null;
};

const DEFAULT_TIMEOUT_MS = 15_000;
const TIMEOUTS: Partial<Record<BackendCommand, number | null>> = {
  'engine.build': null,
  shutdown: 5_000,
};

export type IncomingMessage =
  | { kind: 'ignore' }
  | { kind: 'response'; response: BackendResponse }
  | { kind: 'malformed-response'; raw: string }
  | { kind: 'event'; event: BackendEvent }
  | { kind: 'unknown-event'; raw: string };

/** Resolves the deadline for a backend command while preserving explicit null ("no deadline"). */
export function timeoutForCommand(
  cmd: BackendCommand,
  override: number | null | undefined,
): number | null {
  if (override !== undefined) {
    return override;
  }

  if (Object.hasOwn(TIMEOUTS, cmd)) {
    return TIMEOUTS[cmd] ?? null;
  }

  return DEFAULT_TIMEOUT_MS;
}

const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/** Exponential reconnect delay capped at 30 seconds. */
export function reconnectDelayMs(failures: number): number {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** failures);
}

/** Builds spawn options for launching the isolated UTF-8 Python backend process. */
export function backendSpawnOptions(options: {
  pythonEnv: string | null;
  backendModule: string;
  home: string | null;
}): { command: string; args: string[]; env: NodeJS.ProcessEnv } {
  return {
    command: options.pythonEnv ?? 'python',
    args: ['-I', '-X', 'utf8', '-m', options.backendModule],
    env: options.home === null ? process.env : { ...process.env, ENHANCR_HOME: options.home },
  };
}

/** Parses one JSONL line from the backend into a validated response or event. */
export function parseIncomingLine(text: string): IncomingMessage {
  let raw: unknown;

  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'ignore' };
  }

  if (typeof raw === 'object' && raw !== null && 'id' in raw) {
    const response = backendResponseSchema.safeParse(raw);

    return response.success
      ? { kind: 'response', response: response.data }
      : { kind: 'malformed-response', raw: text };
  }

  const event = backendEventSchema.safeParse(raw);

  return event.success
    ? { kind: 'event', event: event.data }
    : { kind: 'unknown-event', raw: text };
}
