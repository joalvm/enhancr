import { useMessages } from '@i18n';
import { Dialog } from '@ui';
import { overlayStore } from '../../shell/overlay-store';
import { ModelsHeader } from './ModelsHeader';
import { ModelsList } from './ModelsList';

/** Every model the backend can use, and whether its engine is compiled for this GPU. */
export function ModelsDialog() {
  const { t } = useMessages('models');

  return (
    <Dialog
      title={t('title')}
      closeLabel={t('close')}
      onClose={() => overlayStore.getState().hide()}
    >
      <ModelsHeader />
      <ModelsList />
    </Dialog>
  );
}
