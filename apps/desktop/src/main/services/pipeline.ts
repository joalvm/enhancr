import {
  type BackendCommand,
  type BackendEvent,
  type BackendRequest,
  type BackendResponse,
  backendEventSchema,
  backendResponseSchema,
  PROTOCOL_VERSION,
} from '@contracts';
import { BackendTransport, type SpawnBackend, type SpawnOptions } from './backend-transport';
import { PipelineError } from './pipeline-error';

type PipelineEvents = {
  event: (event: BackendEvent) => void;
  /** True once the backend announced the protocol; false the moment it is gone. */
  status: (connected: boolean) => void;
};

export type CallOptions = {
  /** How long the command may take to answer; null waits however long it takes. */
  timeoutMs: number | null;
};

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: PipelineError) => void;
  timer: NodeJS.Timeout | null;
};

type State = 'stopped' | 'connecting' | 'ready';

// How long a command may take to answer. A job is accepted at once; an engine
// build answers only when the engine exists, which takes minutes.
const DEFAULT_TIMEOUT_MS: number = 15_000;
const TIMEOUTS: Partial<Record<BackendCommand, number | null>> = {
  'engine.build': null,
  shutdown: 5_000,
};
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/**
 * The python backend as one call surface: `call(cmd, payload)` for
 * request/response, `on('event')` for what jobs report while they run.
 * Everything else — process lifetime, the handshake, JSONL framing, request
 * correlation, deadlines, reconnection with backoff — is the implementation.
 */
export class PipelineClient {
  private readonly listeners: Partial<PipelineEvents>;
  private readonly pending = new Map<number, Pending>();
  private readonly options: SpawnOptions;
  private readonly spawnBackend: SpawnBackend | null;
  private transport: BackendTransport | null = null;
  private state: State = 'stopped';
  private started = false;
  private nextId = 1;
  private failures = 0;
  private reconnect: NodeJS.Timeout | null = null;

  constructor(
    options: { pythonEnv: string | null; backendModule: string; home: string | null },
    listeners: Partial<PipelineEvents> = {},
    spawnBackend: SpawnBackend | null = null,
  ) {
    this.listeners = listeners;
    this.spawnBackend = spawnBackend;
    this.options = {
      command: options.pythonEnv ?? 'python',
      // -I: nothing from the user's site interferes; -X utf8: a path with
      // accents or CJK characters crosses the pipe intact.
      args: ['-I', '-X', 'utf8', '-m', options.backendModule],
      env: options.home === null ? process.env : { ...process.env, ENHANCR_HOME: options.home },
    };
  }

  on<K extends keyof PipelineEvents>(key: K, listener: PipelineEvents[K]): void {
    this.listeners[key] = listener;
  }

  get connected(): boolean {
    return this.state === 'ready';
  }

  start(): void {
    if (this.started) {
      return;
    }

    this.started = true;
    this.open();
  }

  /** Stops for good: no answer is coming, nothing restarts. */
  stop(): void {
    this.started = false;
    this.clearReconnect();
    this.transport?.close();
    this.transport = null;
    this.setState('stopped');
    this.rejectAll(new PipelineError('disconnected', 'The backend was stopped'));
  }

  async call(
    cmd: BackendCommand,
    payload: Record<string, unknown> = {},
    options: Partial<CallOptions> = {},
  ): Promise<unknown> {
    // `??` would take "no deadline" (null) for "not specified".
    const timeoutMs =
      options.timeoutMs === undefined
        ? Object.hasOwn(TIMEOUTS, cmd)
          ? TIMEOUTS[cmd]
          : DEFAULT_TIMEOUT_MS
        : options.timeoutMs;

    if (this.state !== 'ready' || this.transport === null) {
      throw new PipelineError('disconnected', 'The backend is not connected');
    }

    const id = this.nextId;
    this.nextId += 1;

    return new Promise<unknown>((resolve, reject) => {
      const timer =
        timeoutMs === null
          ? null
          : setTimeout(() => {
              this.pending.delete(id);
              reject(new PipelineError('timeout', `The backend did not answer '${cmd}' in time`));
            }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.transport?.send({ id, cmd, payload } satisfies BackendRequest);
    });
  }

  private open(): void {
    this.setState('connecting');

    const transport = new BackendTransport({
      line: (text) => this.onLine(text),
      diagnostic: (text) => console.error('[backend]', text.trim()),
      exited: (code) => this.onExit(code),
      failed: (message) => {
        console.error('[backend] could not start:', message);
        this.onExit(null);
      },
    });

    this.transport = transport;
    transport.open(this.options, this.spawnBackend ?? undefined);
  }

  private onLine(text: string): void {
    let raw: unknown;

    try {
      raw = JSON.parse(text);
    } catch {
      return; // not JSON: nothing here can act on it
    }

    if (typeof raw === 'object' && raw !== null && 'id' in raw) {
      const response = backendResponseSchema.safeParse(raw);
      const settled = response.success ? this.settle(response.data) : false;

      if (!settled) {
        console.error('[backend] malformed or unsolicited response:', text);
      }

      return;
    }

    const event = backendEventSchema.safeParse(raw);

    if (!event.success) {
      console.error('[backend] unknown event:', text);
      return;
    }

    this.onEvent(event.data);
  }

  private settle(response: BackendResponse): boolean {
    const pending = this.pending.get(response.id);

    if (pending === undefined) {
      return false;
    }

    this.pending.delete(response.id);
    this.clearTimer(pending);

    if (!response.ok) {
      const error = response.error;
      pending.reject(
        new PipelineError(error?.code ?? 'internal', error?.message ?? 'Backend error'),
      );

      return true;
    }

    pending.resolve(response.result);

    return true;
  }

  private onEvent(event: BackendEvent): void {
    if (event.type !== 'ready') {
      this.listeners.event?.(event);

      return;
    }

    // Connected means "it answered": the announcement is the handshake.
    if (event.protocol === PROTOCOL_VERSION) {
      this.failures = 0;
      this.setState('ready');

      return;
    }

    console.error(
      `[backend] speaks protocol ${String(event.protocol)}, this app expects ${String(PROTOCOL_VERSION)}`,
    );
    this.transport?.close();
  }

  private onExit(code: number | null): void {
    if (this.transport === null) {
      return; // already gone: a failed start reports twice
    }

    console.error('[backend] exited with code', code);
    this.transport = null;
    this.setState('stopped');
    this.rejectAll(new PipelineError('disconnected', 'The backend disconnected'));

    if (this.started) {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** this.failures);
    this.failures += 1;

    this.reconnect = setTimeout(() => {
      this.reconnect = null;
      this.open();
    }, delay);
  }

  private clearReconnect(): void {
    if (this.reconnect !== null) {
      clearTimeout(this.reconnect);
      this.reconnect = null;
    }
  }

  private setState(state: State): void {
    const wasConnected = this.connected;
    this.state = state;

    if (wasConnected !== this.connected) {
      this.listeners.status?.(this.connected);
    }
  }

  private rejectAll(reason: PipelineError): void {
    for (const pending of this.pending.values()) {
      this.clearTimer(pending);
      pending.reject(reason);
    }

    this.pending.clear();
  }

  private clearTimer(pending: Pending): void {
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
    }
  }
}
