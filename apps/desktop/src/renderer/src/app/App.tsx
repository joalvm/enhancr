import { type JSX, useEffect } from 'react';
import { Sidebar } from '../components/Sidebar';
import { StatusBar } from '../components/StatusBar';
import { TitleBar } from '../components/TitleBar';
import { InterpolateView } from '../features/interpolate';
import { ModelsView } from '../features/models';
import { QueueView } from '../features/queue';
import { RestoreView } from '../features/restore';
import { SettingsView } from '../features/settings';
import { UpscaleView } from '../features/upscale';
import { installEventPump } from '../runtime/events';
import { useJobs } from '../runtime/jobs';
import { useNav, type ViewId } from '../runtime/nav';
import { useSettings } from '../runtime/settings';
import { useSystem } from '../runtime/system';

// One component per case, chosen from a typed table — no cascading branches.
const views: Record<ViewId, () => JSX.Element> = {
  queue: QueueView,
  interpolate: InterpolateView,
  upscale: UpscaleView,
  restore: RestoreView,
  models: ModelsView,
  settings: SettingsView,
};

export function App() {
  const view = useNav((s) => s.view);
  const View = views[view];

  useEffect(() => {
    void useJobs.getState().load();
    void useSettings.getState().load();
    void useSystem.getState().load();
    return installEventPump();
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <View />
        </main>
      </div>
      <StatusBar />
    </div>
  );
}
