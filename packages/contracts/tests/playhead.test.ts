import { describe, expect, it } from 'vitest';
import { atFrame, clipStarts, timelineFrames } from '../src/playhead.js';
import type { Clip } from '../src/project.js';
import cases from './fixtures/timeline-cases.json' with { type: 'json' };

const ID = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

/** A fixture's clip as the project stores it: ids and framing do not move the playhead. */
function clipOf(range: { sourceStart: number; sourceEnd: number }): Clip {
  return { id: ID, mediaId: ID, ...range, framing: { zoom: 1, x: 0, y: 0 } };
}

describe('timelineFrames', () => {
  it('counts the frames of its clips together, whatever they show of their sources', () => {
    for (const { name, clips, frames } of cases.playhead) {
      expect(timelineFrames(clips.map(clipOf)), name).toBe(frames);
    }
  });
});

describe('clipStarts', () => {
  it('starts each clip where the last one ends, whatever it shows of its source', () => {
    for (const { name, clips, starts } of cases.playhead) {
      expect(clipStarts(clips.map(clipOf)), name).toEqual(starts);
    }
  });
});

describe('atFrame', () => {
  it('names the clip a timeline frame falls on and the source frame it shows', () => {
    for (const { name, clips, seeks } of cases.playhead) {
      const track = clips.map(clipOf);

      for (const { frame, at } of seeks) {
        expect(atFrame(track, frame), `${name} — frame ${String(frame)}`).toEqual(at);
      }
    }
  });
});
