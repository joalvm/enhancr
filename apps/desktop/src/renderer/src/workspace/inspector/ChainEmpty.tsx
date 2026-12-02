import { msg } from '../../app/messages';

/** What the chain says while nothing is done to the video. */
export function ChainEmpty() {
  return (
    <p data-part="chain-empty" className="chain-node text-xs leading-relaxed text-muted">
      {msg.chain.empty}
    </p>
  );
}
