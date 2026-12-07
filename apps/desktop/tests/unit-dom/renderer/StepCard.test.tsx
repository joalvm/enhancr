import type { ModelInfo, UpscaleStep, VideoProbe } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { StepCard } from '../../../src/renderer/features/workspace/inspector/step/StepCard';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import type { DragProps } from '../../../src/renderer/shell/hooks/use-reorder';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string, category: ModelInfo['category'], scale: number | null): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

const CATALOG = [model('live-2x', 'upscale', 2)];

const FULL_HD: VideoProbe = {
  path: 'C:/v/hd.mp4',
  width: 1920,
  height: 1080,
  fps: 24,
  fpsNum: 24,
  fpsDen: 1,
  durationSeconds: 2,
  frameCount: 48,
  pixFmt: 'yuv420p',
  bitDepth: 8,
  sizeBytes: 1_300_000,
  streams: [],
};

const STEP: UpscaleStep = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'upscale',
  model: 'live-2x',
  size: 2160,
  tiling: false,
  numStreams: 4,
};

/** The card takes drag handlers from its list; nothing is dragged here. */
const DRAG: DragProps = {
  draggable: false,
  'data-drop': undefined,
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDrop: () => undefined,
  onDragEnd: () => undefined,
};

function show(): HTMLElement {
  render(
    <MessagesProvider locale="es">
      <StepCard id={STEP.id} index={0} drag={DRAG} onGrab={() => undefined} />
    </MessagesProvider>,
  );

  return screen.getByRole('button', { name: /^Aumentar resolución/ });
}

describe('StepCard', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], off: [], opened: [] });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: CATALOG });
  });

  it('opens its settings from the figure of what the step changes', () => {
    workspaceStore.setState({ probe: FULL_HD, source: FULL_HD.path, steps: [STEP] });
    const button = show();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(screen.getByText('1080p → 4K'));

    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});
