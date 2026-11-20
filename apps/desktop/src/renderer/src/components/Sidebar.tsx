import type { LucideIcon } from 'lucide-react';
import { Boxes, Expand, FastForward, ListVideo, Settings2, Wand2 } from 'lucide-react';
import { useConnection } from '../runtime/connection';
import { useNav, type ViewId } from '../runtime/nav';

type NavItem = { id: ViewId; label: string; icon: LucideIcon };

const groups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { id: 'interpolate', label: 'Interpolate', icon: FastForward },
      { id: 'upscale', label: 'Upscale', icon: Expand },
      { id: 'restore', label: 'Restore', icon: Wand2 },
    ],
  },
  {
    title: 'Library',
    items: [
      { id: 'queue', label: 'Queue', icon: ListVideo },
      { id: 'models', label: 'Models', icon: Boxes },
    ],
  },
];

export function Sidebar() {
  const view = useNav((s) => s.view);
  const setView = useNav((s) => s.setView);
  const connected = useConnection((s) => s.connected);

  return (
    <nav className="hairline-r flex w-52 shrink-0 flex-col justify-between bg-surface px-2 py-3">
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="px-3 pb-1.5 text-2xs font-[510] tracking-wide text-faint uppercase">
              {group.title}
            </div>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <NavButton
                  key={item.id}
                  item={item}
                  active={view === item.id}
                  onClick={() => setView(item.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-0.5">
        <NavButton
          item={{ id: 'settings', label: 'Settings', icon: Settings2 }}
          active={view === 'settings'}
          onClick={() => setView('settings')}
        />
        <div className="flex items-center gap-2 px-3 pt-2 text-2xs text-muted">
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-success' : 'bg-faint'}`} />
          {connected ? 'Pipeline ready' : 'Pipeline offline'}
        </div>
      </div>
    </nav>
  );
}

function NavButton({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${
        active
          ? 'bg-surface-active font-[510] text-primary'
          : 'text-secondary hover:bg-surface-hover hover:text-primary'
      }`}
    >
      <Icon size={15} strokeWidth={1.5} className={active ? 'text-accent' : 'text-faint'} />
      {item.label}
    </button>
  );
}
