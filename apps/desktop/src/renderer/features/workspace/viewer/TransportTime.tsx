import { formatTimecode } from '../../../media/format';
import { usePlayer } from '../hooks/use-player';

/** Where the playhead is and how long the road is: `00:17.04 / 00:59.00`. */
export function TransportTime() {
  const { time, duration } = usePlayer();

  return (
    <span
      data-part="transport-time"
      className="shrink-0 font-mono text-xs whitespace-nowrap text-primary tabular-nums"
    >
      {formatTimecode(time)} <span className="text-muted">/ {formatTimecode(duration)}</span>
    </span>
  );
}
