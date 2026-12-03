import { useMessages } from '@i18n';
import { Button } from '@ui';
import { send } from '../../bridge/bridge';

/** How to add a model, and the way to the folder they live in. */
export function ModelsHeader() {
  const { t } = useMessages('models');

  return (
    <div data-part="models-header" className="flex items-start justify-between gap-4">
      <p className="min-w-0 text-sm text-secondary">{t('hint')}</p>
      <Button onClick={() => send({ type: 'shell:openFolder', folder: 'models' })}>
        {t('openFolder')}
      </Button>
    </div>
  );
}
