import { PROTOCOL_VERSION } from '@contracts';
import { describe, expect, it, vi } from 'vitest';
import { PipelineClient } from '../../../src/main/services/pipeline';
import { PipelineError } from '../../../src/main/services/pipeline-error';
import { ScriptedBackend, type ScriptedBackendOptions } from '../support/scripted-backend';

const HOME = { pythonEnv: null, backendModule: 'pipeline', home: null };

type Start = {
  backends: ScriptedBackend[];
  statuses: boolean[];
  client: PipelineClient;
};

type OnRequest = NonNullable<ScriptedBackendOptions['onRequest']>;

/** A client whose backend is scripted; every (re)start pushes a new stand-in onto `backends`. */
function start(
  onRequest: OnRequest | undefined = undefined,
  announceAtOnce = true,
  statuses: boolean[] = [],
): Start {
  const backends: ScriptedBackend[] = [];
  const client = new PipelineClient(
    HOME,
    {
      status: (connected: boolean) => statuses.push(connected),
    },
    () => {
      const backend =
        onRequest === undefined ? new ScriptedBackend() : new ScriptedBackend({ onRequest });
      backends.push(backend);

      return backend;
    },
  );
  client.start();

  if (announceAtOnce) {
    backends[0]?.announce();
  }

  return { backends, statuses, client };
}

function codeOf(promise: Promise<unknown>): Promise<string> {
  return promise.then(
    () => 'resolved',
    (error: unknown) => (error as PipelineError).code,
  );
}

describe('PipelineClient', () => {
  it('is not connected until the backend announces the protocol', () => {
    const { backends, statuses, client } = start(undefined, false);

    expect(client.connected).toBe(false);
    expect(statuses).toEqual([]);

    backends[0]?.announce();

    expect(client.connected).toBe(true);
    expect(statuses).toEqual([true]);
    client.stop();
  });

  it('refuses a backend that speaks another protocol', () => {
    const { backends, statuses, client } = start(undefined, false);

    backends[0]?.announce(PROTOCOL_VERSION + 1);
    backends[0]?.die(1);

    expect(client.connected).toBe(false);
    expect(statuses).toEqual([]);
    client.stop();
  });

  it('answers a command with the result the backend sends', async () => {
    const { backends, client } = start((request, backend) =>
      backend.reply({ id: request.id, ok: true, result: { os: 'windows' } }),
    );

    await expect(client.call('system.info')).resolves.toEqual({ os: 'windows' });
    expect(backends[0]?.requests).toEqual([{ id: 1, cmd: 'system.info', payload: {} }]);
    client.stop();
  });

  it('rejects with the code the backend reported', async () => {
    const { client } = start((_request, backend) =>
      backend.reply({
        id: 1,
        ok: false,
        error: { code: 'busy', message: 'A job is already running' },
      }),
    );

    const failure = await client.call('job.run').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(PipelineError);
    expect(failure).toMatchObject({ code: 'busy', message: 'A job is already running' });
    client.stop();
  });

  it('fails a command that gets no answer in time', async () => {
    const { client } = start();

    await expect(client.call('system.info', {}, { timeoutMs: 20 })).rejects.toMatchObject({
      code: 'timeout',
      message: expect.stringContaining('system.info'),
    });
    client.stop();
  });

  it('gives an engine build all the time it needs, and everything else fifteen seconds', async () => {
    vi.useFakeTimers();
    const { backends, client } = start();

    const settled: string[] = [];
    const build = client.call('engine.build', { modelId: 'm' }).then(
      () => settled.push('build'),
      (error: PipelineError) => settled.push(`build:${error.code}`),
    );
    const info = client.call('system.info').then(
      () => settled.push('info'),
      (error: PipelineError) => settled.push(`info:${error.code}`),
    );

    await vi.advanceTimersByTimeAsync(16_000);
    expect(settled).toEqual(['info:timeout']);

    backends[0]?.reply({ id: 1, ok: true, result: { engine: 'x.engine' } });
    await build;
    await info;
    expect(settled).toEqual(['info:timeout', 'build']);
    client.stop();
    vi.useRealTimers();
  });

  it('reports a backend that died, fails what it was waiting for, and restarts it with a growing pause', async () => {
    vi.useFakeTimers();
    const { backends, statuses, client } = start();

    const waiting = codeOf(client.call('system.info'));
    backends[0]?.die(1);

    expect(await waiting).toBe('disconnected');
    expect(statuses).toEqual([true, false]);
    expect(backends).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(backends).toHaveLength(2);

    // A backend that answered resets the pause: the next attempt is a second away again.
    backends[1]?.announce();
    backends[1]?.die(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(backends).toHaveLength(3);

    backends[2]?.die(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(backends).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(backends).toHaveLength(4);
    client.stop();
    vi.useRealTimers();
  });

  it('gives up restarting once stopped', async () => {
    vi.useFakeTimers();
    const { backends, client } = start();

    backends[0]?.die(1);
    client.stop();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(backends).toHaveLength(1);
    vi.useRealTimers();
  });

  it('a backend that cannot even start is retried like one that died', async () => {
    vi.useFakeTimers();
    const { backends, client } = start(undefined, false);

    backends[0]?.failToStart('spawn python ENOENT');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(backends).toHaveLength(2);
    client.stop();
    vi.useRealTimers();
  });

  it('ignores lines that are not part of the protocol', () => {
    const events: string[] = [];
    const { backends, client } = start((_request, backend) =>
      backend.emit({ type: 'ready', protocol: 1 }),
    );

    client.on('event', (event) => events.push(event.type));
    backends[0]?.stdout.write('not json at all\n');
    backends[0]?.stdout.write('{"type": "job.something"}\n');
    backends[0]?.stdout.write('{"id": 99, "ok": true, "result": null}\n');
    backends[0]?.emit({ type: 'job.log', jobId: 'a', line: 'x' });

    expect(events).toEqual(['job.log']);
    client.stop();
  });

  it('tells every listener, not only the last to subscribe — the queue and the preview both listen', () => {
    const queue: string[] = [];
    const preview: string[] = [];
    const statuses: boolean[] = [];
    const { backends, client } = start(undefined, false, statuses);

    client.on('event', (event) => queue.push(event.type));
    client.on('event', (event) => preview.push(event.type));
    client.on('status', (connected) => statuses.push(connected));
    backends[0]?.announce();
    backends[0]?.emit({ type: 'job.log', jobId: 'a', line: 'x' });

    expect(queue).toEqual(['job.log']);
    expect(preview).toEqual(['job.log']);
    expect(statuses).toEqual([true, true]);
    client.stop();
  });

  it('refuses a command while the backend is not there', async () => {
    const client = new PipelineClient(HOME, {}, () => new ScriptedBackend());

    await expect(client.call('system.info')).rejects.toMatchObject({ code: 'disconnected' });
  });
});
