import { describe, expect, it } from 'vitest';
import {
  backendEventSchema,
  backendResponseSchema,
  PROTOCOL_VERSION,
} from '../src/backend-protocol.js';

describe('backend protocol', () => {
  it('announces itself with the protocol version', () => {
    const parsed = backendEventSchema.parse({ type: 'ready', protocol: PROTOCOL_VERSION });

    expect(parsed.type).toBe('ready');
  });

  it('carries an error as a code and a message, never as a bare string', () => {
    const bare = backendResponseSchema.safeParse({ id: 1, ok: false, error: 'busy' });
    const coded = backendResponseSchema.safeParse({
      id: 1,
      ok: false,
      error: { code: 'busy', message: 'A job is already running' },
    });

    expect(bare.success).toBe(false);
    expect(coded.success).toBe(true);
  });

  it('is not an event when its type is unknown', () => {
    const known = backendEventSchema.safeParse({ type: 'job.log', jobId: 'a', line: 'x' });
    const unknown = backendEventSchema.safeParse({ type: 'job.logs', jobId: 'a', line: 'x' });

    expect(known.success).toBe(true);
    expect(unknown.success).toBe(false);
  });

  it('never lets NaN pass as a measurement', () => {
    const parsed = backendEventSchema.safeParse({
      type: 'job.progress',
      jobId: 'a',
      frame: 10,
      totalFrames: 100,
      fps: Number.NaN,
      etaSeconds: null,
    });

    expect(parsed.success).toBe(false);
  });

  it('a job that ends with an error names its code', () => {
    const parsed = backendEventSchema.parse({
      type: 'job.done',
      jobId: 'a',
      ok: false,
      error: { code: 'cancelled', message: 'Cancelled by the user' },
    });

    expect(parsed.ok).toBe(false);
  });
});
