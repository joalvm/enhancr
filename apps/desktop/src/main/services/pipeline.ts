import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import type { BackendEvent, BackendRequest, BackendResponse } from '@contracts';

type PipelineEvents = {
  event: (event: BackendEvent) => void;
  status: (connected: boolean) => void;
};

type PipelineOptions = {
  pythonEnv: string | null;
  backendModule: string;
  /** Runtime root (bin/plugins/models) — passed to the backend as ENHANCR_HOME. */
  home: string | null;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
};

/**
 * Connection to the python backend (`python -m enhancr_backend`).
 *
 * Interface: `call(cmd, payload)` for request/response and `on` for the event
 * stream. Everything else — process lifecycle, JSONL framing, request
 * correlation, timeouts, restart — is the implementation. The main process
 * never touches the child process directly.
 */
export class PipelineClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private readonly pending = new Map<number, PendingRequest>();
  private nextId = 1;
  private buffer = '';
  private started = false;

  constructor(
    private readonly options: PipelineOptions,
    private readonly listeners: Partial<PipelineEvents> = {},
  ) {}

  on<K extends keyof PipelineEvents>(key: K, fn: PipelineEvents[K]): void {
    this.listeners[key] = fn;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.spawn();
  }

  stop(): void {
    this.started = false;
    this.rejectAll(new Error('Pipeline shutting down'));
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
  }

  call(cmd: BackendRequest['cmd'], payload: Record<string, unknown> = {}): Promise<unknown> {
    const child = this.child;
    if (!child) {
      return Promise.reject(new Error('Pipeline not connected'));
    }
    const id = this.nextId++;
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Pipeline request '${cmd}' timed out`));
      }, 15_000);

      this.pending.set(id, { resolve, reject, timer });
      this.write({ id, cmd, payload });
    });
  }

  isRunning(): boolean {
    return this.child !== null;
  }

  private spawn(): void {
    const python = this.options.pythonEnv ?? 'python';
    const env: NodeJS.ProcessEnv = this.options.home
      ? { ...process.env, ENHANCR_HOME: this.options.home }
      : process.env;
    try {
      this.child = spawn(python, ['-I', '-m', this.options.backendModule], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env,
      });
      this.child.on('error', (error) => {
        console.error('[pipeline] spawn error:', error.message);
      });
    } catch (error) {
      console.error('[pipeline] spawn threw:', error instanceof Error ? error.message : error);
      this.listeners.status?.(false);
      this.retryLater();
      return;
    }

    const stdout = this.child.stdout;
    stdout.setEncoding('utf-8');
    stdout.on('data', (chunk: string) => this.onData(chunk));

    this.child.stderr.setEncoding('utf-8');
    this.child.stderr.on('data', (chunk: string) => {
      console.error('[pipeline-stderr]', chunk.trim());
      // stderr is diagnostics only — surface it as a pipeline-less log line.
      this.listeners.event?.({ type: 'job.log', jobId: 'system', line: chunk.trim() });
    });

    this.child.on('exit', (code) => {
      console.error('[pipeline] backend exited with code', code);
      this.child = null;
      this.listeners.status?.(false);
      this.rejectAll(new Error('Pipeline exited unexpectedly'));
      if (this.started) this.retryLater();
    });

    this.listeners.status?.(true);
  }

  private retryLater(): void {
    if (!this.started) return;
    setTimeout(() => this.spawn(), 2_000);
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    for (const line of this.buffer.split('\n').slice(0, -1)) {
      if (line.trim().length === 0) continue;
      this.handleLine(line);
    }
    const lastNewline = this.buffer.lastIndexOf('\n');
    this.buffer = lastNewline === -1 ? this.buffer : this.buffer.slice(lastNewline + 1);
  }

  private handleLine(line: string): void {
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      return; // non-JSON line on stdout — ignore, never crash the app
    }

    if (isResponse(message)) {
      const pending = this.pending.get(message.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(message.id);
        // Unwrap the envelope: callers get the backend payload directly, and
        // backend errors reject like any other failure.
        if (message.ok) pending.resolve(message.result);
        else pending.reject(new Error(message.error ?? 'Backend error'));
      }
      return;
    }

    if (isEvent(message)) {
      this.listeners.event?.(message);
    }
  }

  private write(request: BackendRequest): void {
    this.child?.stdin.write(`${JSON.stringify(request)}\n`);
  }

  private rejectAll(reason: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(reason);
    }
    this.pending.clear();
  }
}

function isResponse(value: unknown): value is BackendResponse {
  return typeof value === 'object' && value !== null && 'id' in value && 'ok' in value;
}

function isEvent(value: unknown): value is BackendEvent {
  return typeof value === 'object' && value !== null && 'type' in value && !('id' in value);
}
