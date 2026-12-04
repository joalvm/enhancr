import { useMessages } from '@i18n';
import { Button } from '@ui';
import { ChevronLeft } from 'lucide-react';
import { queueStore } from './queue-store';

/** The way back from the queue to the video being set up, where the file name would be. */
export function BackToEditor() {
  const { t } = useMessages('queue');

  return (
    <div data-part="back-to-editor" className="min-w-0">
      <Button variant="ghost" onClick={() => queueStore.getState().setOpen(false)}>
        <ChevronLeft aria-hidden="true" size={14} strokeWidth={2} />
        {t('back')}
      </Button>
    </div>
  );
}
