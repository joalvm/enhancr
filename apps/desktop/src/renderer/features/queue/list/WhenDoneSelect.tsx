import { whenDoneSchema } from '@contracts';
import { useMessages } from '@i18n';
import { Select } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { selectWhenDone } from '../queue-selectors';
import { queueStore } from '../queue-store';

/** What the computer does once the queue runs dry — asked once, forgotten after it happens. */
export function WhenDoneSelect() {
  const { t } = useMessages('queue');
  const whenDone = useStore(queueStore, selectWhenDone);
  const options = useMemo(
    () => whenDoneSchema.options.map((value) => ({ value, label: t(`whenDone.${value}`) })),
    [t],
  );

  return (
    <div data-part="when-done" className="shrink-0">
      <Select
        look="compact"
        label={t('whenDone.label')}
        caption={t('whenDone.label')}
        options={options}
        value={whenDone}
        onChange={(value) => {
          const parsed = whenDoneSchema.safeParse(value);

          if (parsed.success) {
            queueStore.getState().setWhenDone(parsed.data);
          }
        }}
      />
    </div>
  );
}
