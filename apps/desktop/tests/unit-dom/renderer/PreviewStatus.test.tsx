import type { PreviewState } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PreviewStatus } from '../../../src/renderer/features/workspace/viewer/PreviewStatus';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

const OUT_OF_MEMORY =
  'the GPU ran out of memory — VSPipe exited with code 1 (the render could not start)';

function aPreview(overrides: Partial<PreviewState>): PreviewState {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    status: 'failed',
    range: { start: 0, end: 48 },
    progress: 0.5,
    file: null,
    error: null,
    errorCode: null,
    ...overrides,
  };
}

function show(preview: PreviewState): void {
  workspaceStore.setState({ preview });
  render(
    <MessagesProvider locale="es">
      <PreviewStatus />
    </MessagesProvider>,
  );
}

describe('PreviewStatus', () => {
  afterEach(cleanup);

  it('says why a preview failed when its failure has a name', () => {
    show(aPreview({ errorCode: 'gpu-memory', error: OUT_OF_MEMORY }));

    const status = screen.getByText(
      'La tarjeta gráfica se quedó sin memoria con este video. Prueba una resolución de salida menor u otro modelo.',
    );

    expect(status.getAttribute('title')).toBe(
      'La tarjeta gráfica se quedó sin memoria con este video. Prueba una resolución de salida menor u otro modelo.\n' +
        OUT_OF_MEMORY,
    );
    expect(status.className).toContain('text-danger');
  });

  it('keeps the plain words when the failure has no name', () => {
    show(aPreview({ error: 'the render could not start (VSPipe exited with code 1)' }));

    expect(screen.getByText('La vista previa falló').getAttribute('title')).toBe(
      'La vista previa falló\nthe render could not start (VSPipe exited with code 1)',
    );
  });

  it('does not borrow the failure words while it is still working', () => {
    show(aPreview({ status: 'running', progress: 0.25 }));

    expect(screen.getByText(/^Preparando vista previa ·/).getAttribute('title')).toBeNull();
  });
});
