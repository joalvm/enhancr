import { Button } from '../components/ui/Button';
import { msg } from './messages';

type CrashScreenProps = {
  error: Error;
};

/** What the window shows when the interface itself failed: what happened, why, and the way back. */
export function CrashScreen({ error }: CrashScreenProps) {
  return (
    <div
      data-part="crash-screen"
      className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center"
    >
      <p className="text-md text-primary">{msg.error.title}</p>
      <p className="max-w-md text-xs text-secondary select-text">{error.message}</p>
      <div className="mt-3">
        <Button variant="primary" onClick={() => window.location.reload()}>
          {msg.error.reload}
        </Button>
      </div>
    </div>
  );
}
