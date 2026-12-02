import { PassThrough } from 'node:stream';
import {
  type BackendEvent,
  type BackendRequest,
  type BackendResponse,
  PROTOCOL_VERSION,
} from '@contracts';
import type { BackendProcess } from '../../../src/main/services/backend-transport';

type ExitListener = (code: number | null) => void;
type ErrorListener = (error: Error) => void;

export type ScriptedBackendOptions = {
  /** Announce the protocol as soon as the process exists, like the real backend does. */
  announce?: boolean;
  onRequest?: (request: BackendRequest, backend: ScriptedBackend) => void;
};

/**
 * A backend that says exactly what a test tells it to — over the same pipes,
 * with the same framing, as the python process. It receives synchronously,
 * so a test can assert on what crossed the boundary without waiting.
 */
export class ScriptedBackend implements BackendProcess {
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly requests: BackendRequest[] = [];

  private readonly options: ScriptedBackendOptions;
  private readonly exitListeners: ExitListener[] = [];
  private readonly errorListeners: ErrorListener[] = [];
  private pending = '';

  constructor(options: ScriptedBackendOptions = {}) {
    this.options = options;
    this.stdin.setEncoding('utf-8');
    this.stdin.on('data', (chunk: string) => this.onInput(chunk));

    if (options.announce) {
      this.emit({ type: 'ready', protocol: PROTOCOL_VERSION });
    }
  }

  on(event: 'exit', listener: ExitListener): void;
  on(event: 'error', listener: ErrorListener): void;
  on(event: 'exit' | 'error', listener: ExitListener | ErrorListener): void {
    if (event === 'exit') {
      this.exitListeners.push(listener as ExitListener);
    } else {
      this.errorListeners.push(listener as ErrorListener);
    }
  }

  kill(): void {
    this.die(null);
  }

  reply(response: BackendResponse): void {
    this.stdout.write(`${JSON.stringify(response)}\n`);
  }

  emit(event: BackendEvent): void {
    this.stdout.write(`${JSON.stringify(event)}\n`);
  }

  /** The first line the real backend writes: it is up and speaks `protocol`. */
  announce(protocol: number = PROTOCOL_VERSION): void {
    this.emit({ type: 'ready', protocol });
  }

  writeStderr(text: string): void {
    this.stderr.write(text);
  }

  /** The process ends: streams close and the exit code reaches the client. */
  die(code: number | null): void {
    this.stdin.end();
    this.stdout.end();
    this.stderr.end();
    for (const listener of this.exitListeners) {
      listener(code);
    }
  }

  failToStart(message: string): void {
    for (const listener of this.errorListeners) {
      listener(new Error(message));
    }
  }

  /** What the backend was asked, as `cmd` names in order. */
  commands(): string[] {
    return this.requests.map((request) => request.cmd);
  }

  private onInput(chunk: string): void {
    this.pending += chunk;
    const lines = this.pending.split('\n');
    this.pending = lines.pop() ?? '';

    for (const line of lines) {
      if (line.trim() === '') {
        continue;
      }

      const request = JSON.parse(line) as BackendRequest;
      this.requests.push(request);
      this.options.onRequest?.(request, this);
    }
  }
}

/** One whole job, as a test names it. */
export function acknowledge(backend: ScriptedBackend, request: BackendRequest): void {
  backend.reply({ id: request.id, ok: true, result: { accepted: true } });
}
