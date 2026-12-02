import { msg } from '../../app/messages';

/** The app's name, as a desktop app says it: the word alone. */
export function Brand() {
  return (
    <span className="shrink-0 text-sm font-heading tracking-tight text-primary">
      {msg.app.name}
    </span>
  );
}
