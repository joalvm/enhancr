import { useMessages } from '@i18n';
import { Button } from '@ui';
import { Folder } from 'lucide-react';
import { useOutputFolder } from '../../../../shell/hooks/use-output-folder';
import { folderTrail } from '../../lib/output';

/** Where the file is saved, as a breadcrumb, and how to choose another folder. */
export function OutputFolder() {
  const { t } = useMessages('workspace');
  const { t: ts } = useMessages('settings');
  const { folder, change } = useOutputFolder();

  return (
    <div
      data-part="output-folder"
      title={folder ?? undefined}
      className="flex h-8.5 items-center gap-2 rounded-sm bg-surface-raised pr-1 pl-2.5"
    >
      <Folder aria-hidden="true" size={14} strokeWidth={1.6} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate text-xs text-secondary">
        {folder === null ? ts('notFound') : folderTrail(folder)}
      </span>
      <Button variant="ghost" onClick={() => void change()}>
        {t('result.change')}
      </Button>
    </div>
  );
}
