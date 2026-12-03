import { describe, expect, it } from 'vitest';
import { parseIncomingLine, timeoutForCommand } from '../../../src/main/services/pipeline-framing';

describe('pipeline framing', () => {
  it('resolves command deadlines and preserves explicit null for unlimited builds', () => {
    expect(timeoutForCommand('system.info', undefined)).toBe(15_000);
    expect(timeoutForCommand('engine.build', undefined)).toBeNull();
    expect(timeoutForCommand('shutdown', undefined)).toBe(5_000);
    expect(timeoutForCommand('system.info', 250)).toBe(250);
    expect(timeoutForCommand('system.info', null)).toBeNull();
  });

  it('classifies responses, events, malformed lines and non-JSON noise', () => {
    expect(parseIncomingLine('not json at all')).toEqual({ kind: 'ignore' });
    expect(parseIncomingLine('{"id":1,"ok":true,"result":{"a":1}}')).toMatchObject({
      kind: 'response',
      response: { id: 1, ok: true },
    });
    expect(parseIncomingLine('{"id":"bad"}')).toMatchObject({ kind: 'malformed-response' });
    expect(parseIncomingLine('{"type":"ready","protocol":1}')).toEqual({
      kind: 'event',
      event: { type: 'ready', protocol: 1 },
    });
    expect(parseIncomingLine('{"type":"unknown"}')).toMatchObject({ kind: 'unknown-event' });
  });
});
