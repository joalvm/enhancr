import { spawn } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import type { BackendRequest } from '@contracts';

/** The slice of a child process the transport needs — a scripted stand-in implements the same shape. */
export type BackendProcess = {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  on(event: 'exit', listener: (code: number | null) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  kill(): unknown;
};

export type SpawnOptions = {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
};

export type SpawnBackend = (options: SpawnOptions) => BackendProcess;

export type BackendHandlers = {
  /** A complete line the backend wrote to stdout. */
  line: (text: string) => void;
  /** Whatever the backend wrote to stderr — diagnostics, never protocol. */
  diagnostic: (text: string) => void;
  exited: (code: number | null) => void;
  failed: (message: string) => void;
};

function spawnBackendProcess(options: SpawnOptions): BackendProcess {
  return spawn(options.command, options.args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    env: options.env,
  });
}

/**
 * One backend process: stdin carries requests, stdout answers, stderr is diagnostics.
 * Interface: `open`, `send`, `close`. It frames lines and nothing else —
 * reconnecting is the client's policy, not the socket's.
 */
export class BackendTransport {
  private child: BackendProcess | null = null;
  private buffer = '';

  constructor(private readonly handlers: BackendHandlers) {}

  open(options: SpawnOptions, spawnBackend: SpawnBackend = spawnBackendProcess): void {
    this.buffer = '';
    this.child = spawnBackend(options);
    this.child.stdout.setEncoding('utf-8');
    this.child.stdout.on('data', (chunk: string) => this.onData(chunk));
    this.child.stderr.setEncoding('utf-8');
    this.child.stderr.on('data', (chunk: string) => this.handlers.diagnostic(chunk));
    this.child.on('error', (error: Error) => this.handlers.failed(error.message));
    this.child.on('exit', (code: number | null) => this.handlers.exited(code));
  }

  send(request: BackendRequest): void {
    this.child?.stdin.write(`${JSON.stringify(request)}\n`);
  }

  close(): void {
    this.child?.kill();
    this.child = null;
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line.trim() !== '') {
        this.handlers.line(line);
      }
    }
  }
}
