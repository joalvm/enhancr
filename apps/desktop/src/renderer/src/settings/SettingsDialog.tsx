import { useStore } from 'zustand';
import { msg } from '../app/messages';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field } from '../components/ui/Field';
import { FieldGroup } from '../components/ui/FieldGroup';
import { NumberInput } from '../components/ui/NumberInput';
import { PathField } from '../components/ui/PathField';
import { SwitchField } from '../components/ui/SwitchField';
import { useOutputFolder } from '../shell/hooks/use-output-folder';
import { overlayStore } from '../shell/overlay-store';
import { settingsStore } from '../shell/settings-store';
import { RuntimeFacts } from './RuntimeFacts';

/** Where finished videos go, what new enhancements start with, and what the app found on this machine. */
export function SettingsDialog() {
  const settings = useStore(settingsStore, (state) => state.settings);
  const { folder, change, open } = useOutputFolder();

  // Read at the moment of the change: two quick edits must not overwrite each other with a stale copy.
  const save = (patch: (current: typeof settings) => typeof settings) => {
    void settingsStore.getState().save(patch(settingsStore.getState().settings));
  };

  return (
    <Dialog
      title={msg.settings.title}
      closeLabel={msg.settings.close}
      onClose={() => overlayStore.getState().hide()}
    >
      <div className="flex flex-col gap-5">
        <p className="text-xs text-muted">{msg.settings.saved}</p>
        <PathField label={msg.settings.folder} value={folder} empty={msg.settings.notFound}>
          <Button onClick={() => void change()}>{msg.result.change}</Button>
          <Button onClick={() => void open()}>{msg.result.openFolder}</Button>
        </PathField>
        <FieldGroup title={msg.settings.defaults}>
          <Field label={msg.settings.streams} hint={msg.settings.streamsHint}>
            <NumberInput
              label={msg.settings.streams}
              value={settings.hardware.numStreams}
              range={{ min: 1, max: 16 }}
              onChange={(numStreams) =>
                save((current) => ({ ...current, hardware: { ...current.hardware, numStreams } }))
              }
            />
          </Field>
          <SwitchField
            label={msg.settings.tiling}
            hint={msg.settings.tilingHint}
            checked={settings.processing.tilingByDefault}
            onChange={(tilingByDefault) =>
              save((current) => ({
                ...current,
                processing: { ...current.processing, tilingByDefault },
              }))
            }
          />
          <SwitchField
            label={msg.settings.sceneDetection}
            hint={msg.settings.sceneDetectionHint}
            checked={settings.processing.sceneDetectionByDefault}
            onChange={(sceneDetectionByDefault) =>
              save((current) => ({
                ...current,
                processing: { ...current.processing, sceneDetectionByDefault },
              }))
            }
          />
        </FieldGroup>
        <FieldGroup title={msg.settings.technical}>
          <RuntimeFacts />
        </FieldGroup>
      </div>
    </Dialog>
  );
}
