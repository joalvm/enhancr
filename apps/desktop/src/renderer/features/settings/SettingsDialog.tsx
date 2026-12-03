import { useMessages } from '@i18n';
import { Button, Dialog, Field, FieldGroup, NumberInput, PathField, SwitchField } from '@ui';
import { useStore } from 'zustand';
import { useOutputFolder } from '../../shell/hooks/use-output-folder';
import { overlayStore } from '../../shell/overlay-store';
import { settingsStore } from '../../shell/settings-store';
import { AppearanceSection } from './AppearanceSection';
import { RuntimeFacts } from './RuntimeFacts';

/** Where finished videos go, what new enhancements start with, and what the app found on this machine. */
export function SettingsDialog() {
  const { t } = useMessages('settings');
  const { t: tc } = useMessages('common');
  const settings = useStore(settingsStore, (state) => state.settings);
  const { folder, change, open } = useOutputFolder();

  const save = (patch: (current: typeof settings) => typeof settings) => {
    void settingsStore.getState().save(patch(settingsStore.getState().settings));
  };

  return (
    <Dialog
      title={t('title')}
      closeLabel={t('close')}
      onClose={() => overlayStore.getState().hide()}
    >
      <div className="flex flex-col gap-5">
        <p className="text-xs text-muted">{t('saved')}</p>
        <AppearanceSection
          appearance={settings.appearance}
          onChange={(patch) =>
            save((current) => ({
              ...current,
              appearance: { ...current.appearance, ...patch },
            }))
          }
        />
        <PathField label={t('folder')} value={folder} empty={t('notFound')}>
          <Button onClick={() => void change()}>{tc('change')}</Button>
          <Button onClick={() => void open()}>{tc('openFolder')}</Button>
        </PathField>
        <FieldGroup title={t('defaults')}>
          <Field label={t('streams')} hint={t('streamsHint')}>
            <NumberInput
              label={t('streams')}
              value={settings.hardware.numStreams}
              range={{ min: 1, max: 16 }}
              onChange={(numStreams) =>
                save((current) => ({ ...current, hardware: { ...current.hardware, numStreams } }))
              }
            />
          </Field>
          <SwitchField
            label={t('tiling')}
            hint={t('tilingHint')}
            checked={settings.processing.tilingByDefault}
            onChange={(tilingByDefault) =>
              save((current) => ({
                ...current,
                processing: { ...current.processing, tilingByDefault },
              }))
            }
          />
          <SwitchField
            label={t('sceneDetection')}
            hint={t('sceneDetectionHint')}
            checked={settings.processing.sceneDetectionByDefault}
            onChange={(sceneDetectionByDefault) =>
              save((current) => ({
                ...current,
                processing: { ...current.processing, sceneDetectionByDefault },
              }))
            }
          />
        </FieldGroup>
        <FieldGroup title={t('technical')}>
          <RuntimeFacts />
        </FieldGroup>
      </div>
    </Dialog>
  );
}
