import { FolderOpen } from 'lucide-react';
import { call } from '../../runtime/bridge';
import { basename } from '../../runtime/format';

type FileInputProps = {
  value: string | null;
  onPick: (path: string | null) => void;
  ariaLabel?: string;
};

/** Read-only file row with a picker button. The picked path is data, never markup. */
export function FileInput({ value, onPick, ariaLabel }: FileInputProps) {
  const pick = async () => {
    const path = await call<string | null>({ type: 'files:pickVideo' });
    onPick(path);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => void pick()}
        className="flex h-[30px] min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline-strong bg-surface-raised px-2.5 text-sm transition-colors hover:bg-surface-hover"
      >
        <FolderOpen size={14} strokeWidth={1.5} className="shrink-0 text-faint" />
        <span className={`truncate ${value === null ? 'text-faint' : 'text-secondary'}`}>
          {value === null ? 'No file selected' : basename(value)}
        </span>
      </button>
    </div>
  );
}
