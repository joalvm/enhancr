import { defaultAppSettings, type GrainStep, type ModelInfo, type VideoProbe } from '@contracts';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { useOption } from '../../../src/renderer/features/workspace/inspector/hooks/use-option';
import {
  newGrain,
  newInterpolate,
  newUpscale,
} from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

const PROBE: VideoProbe = {
  path: 'C:/v/clip.mp4',
  width: 854,
  height: 480,
  fps: 24,
  fpsNum: 24,
  fpsDen: 1,
  durationSeconds: 59.25,
  frameCount: 1422,
  pixFmt: 'yuv420p',
  bitDepth: 8,
  sizeBytes: 12_900_000,
  streams: [],
};

const ENLARGER: ModelInfo = {
  id: 'enlarger',
  name: 'enlarger',
  category: 'upscale',
  use: null,
  recommended: true,
  license: 'BSD-3',
  description: '',
  scale: 2,
  engineReady: false,
  installed: true,
  sizeMb: 1,
};

/** Says on screen how wide the clip coming into an option is. */
function ClipBefore({ kind }: { kind: 'interpolate' | 'grain' }) {
  const { before } = useOption(kind);

  return (
    <output>
      {String(before.width)}×{String(before.fps)}
    </output>
  );
}

/** Says on screen why an option cannot be turned on, or that it can. */
function LimitOf({ kind }: { kind: 'upscale' }) {
  const { limit } = useOption(kind);

  return <output>{limit ?? 'can'}</output>;
}

/** The ways a panel has to change the grain option, each on its own button. */
function GrainChanges() {
  const { set } = useOption('grain');
  const plus =
    (amount: number) =>
    (step: GrainStep): GrainStep => ({ ...step, strength: step.strength + amount });

  return (
    <>
      <button type="button" onClick={() => set(plus(1))}>
        one
      </button>
      <button
        type="button"
        onClick={() => {
          set(plus(1));
          set(plus(10));
        }}
      >
        both
      </button>
    </>
  );
}

describe('the one option a row and its panel are about', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], opened: [], preset: null });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: [ENLARGER] });
  });

  it('hands an option the clip the steps before it leave, not the video as it came in', () => {
    workspaceStore.setState({
      source: 'C:/v/clip.mp4',
      probe: PROBE,
      steps: [
        newUpscale('enlarger', defaultAppSettings, 1080),
        { ...newInterpolate('smoother', defaultAppSettings), multiplier: 2 },
      ],
    });
    render(<ClipBefore kind="grain" />);

    // The grain meets 480p asked to be 1080p — 1922 wide, the nearest even size — before
    // the motion is smoothed, so still at 24 frames a second.
    expect(screen.getByRole('status').textContent).toBe('1922×24');
  });

  it('leaves the chain and its preset alone when a change changes nothing', () => {
    const steps = [newInterpolate('smoother', defaultAppSettings)];

    workspaceStore.setState({ steps, preset: 'smooth' });
    render(<GrainChanges />);
    fireEvent.click(screen.getByRole('button', { name: 'one' }));

    expect(workspaceStore.getState().preset).toBe('smooth');
    expect(workspaceStore.getState().steps).toBe(steps);
  });

  it('lands two changes made one after the other, each on the chain as it stands then', () => {
    workspaceStore.setState({ steps: [newGrain()] });
    render(<GrainChanges />);
    fireEvent.click(screen.getByRole('button', { name: 'both' }));

    expect(workspaceStore.getState().steps[0]).toMatchObject({ kind: 'grain', strength: 15 });
  });

  it('says why an option cannot be turned on for this video, and nothing once it is on', () => {
    workspaceStore.setState({
      source: 'C:/v/clip.mp4',
      probe: { ...PROBE, width: 3840, height: 2160 },
    });
    render(<LimitOf kind="upscale" />);

    expect(screen.getByRole('status').textContent).toBe('already4k');

    // The chain is the person's: an option that is on is never told it does not serve.
    act(() => {
      workspaceStore.setState({
        steps: [newUpscale('enlarger', defaultAppSettings, 2160)],
      });
    });

    expect(screen.getByRole('status').textContent).toBe('can');
  });

  it('says the missing model when the catalog has none that can run the option', () => {
    render(<LimitOf kind="upscale" />);

    expect(screen.getByRole('status').textContent).toBe('can');

    act(() => {
      modelsStore.setState({ catalog: [] });
    });

    expect(screen.getByRole('status').textContent).toBe('needsModel');
    modelsStore.setState({ catalog: [ENLARGER] });
  });
});
