import { Minus, Square, X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { call } from '../runtime/bridge';

// Electron-only CSS property; typed via cast because CSSProperties lacks it.
const dragStyle = { WebkitAppRegion: 'drag' } as CSSProperties;
const noDragStyle = { WebkitAppRegion: 'no-drag' } as CSSProperties;

export function TitleBar() {
  return (
    <header
      className="flex h-9 shrink-0 items-center justify-between pl-4 select-none"
      style={dragStyle}
    >
      <div className="flex items-baseline gap-2.5">
        <span className="text-sm font-[590] tracking-tight text-primary">enhancr</span>
        <span className="text-2xs text-faint">v0.1.0</span>
      </div>
      <div className="flex h-full" style={noDragStyle}>
        <TitleBarButton label="Minimize" onClick={() => void call({ type: 'window:minimize' })}>
          <Minus size={14} strokeWidth={1.5} />
        </TitleBarButton>
        <TitleBarButton
          label="Maximize"
          onClick={() => void call({ type: 'window:maximizeToggle' })}
        >
          <Square size={11} strokeWidth={1.5} />
        </TitleBarButton>
        <TitleBarButton label="Close" danger onClick={() => void call({ type: 'window:close' })}>
          <X size={14} strokeWidth={1.5} />
        </TitleBarButton>
      </div>
    </header>
  );
}

type TitleBarButtonProps = {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
};

function TitleBarButton({ label, onClick, danger = false, children }: TitleBarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-full w-11 items-center justify-center transition-colors ${
        danger
          ? 'text-secondary hover:bg-danger hover:text-white'
          : 'text-secondary hover:bg-surface-hover hover:text-primary'
      }`}
    >
      {children}
    </button>
  );
}
