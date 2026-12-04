import { useMessages } from '@i18n';
import { Menu } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { selectStepCount } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { useStep } from '../hooks/use-step';

type StepGripProps = {
  /** The pointer went down on the grip — where a drag starts. */
  onGrab: () => void;
};

/** The handle a step is dragged by; a click opens the same moves for the keyboard, and removal. */
export function StepGrip({ onGrab }: StepGripProps) {
  const { t } = useMessages('workspace');
  const { id, index } = useStep();
  const count = useStore(workspaceStore, selectStepCount);
  const options = useMemo(
    () => [
      ...(index > 0 ? [{ value: 'up', label: t('chain.moveUp') }] : []),
      ...(index < count - 1 ? [{ value: 'down', label: t('chain.moveDown') }] : []),
      { value: 'remove', label: t('chain.remove') },
    ],
    [count, index, t],
  );

  const onSelect = (value: string) => {
    const store = workspaceStore.getState();

    if (value === 'remove') {
      store.remove(id);
    } else {
      store.move(id, value === 'up' ? -1 : 1);
    }
  };

  return (
    <Menu
      look="grip"
      label={t('chain.stepMenu')}
      options={options}
      onSelect={onSelect}
      onGrab={onGrab}
    />
  );
}
