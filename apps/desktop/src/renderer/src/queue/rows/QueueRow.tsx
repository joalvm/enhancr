import { memo, useState } from 'react';
import { cn } from '../../components/ui/cn';
import { ROW } from './cells';
import { EtaCell } from './EtaCell';
import { NameCell } from './NameCell';
import { ProgressCell } from './ProgressCell';
import { QueueLog } from './QueueLog';
import { RateCell } from './RateCell';
import { RowActions } from './RowActions';
import { StatusCell } from './StatusCell';
import { TimeCell } from './TimeCell';

type QueueRowProps = {
  id: string;
};

/** One job: its line, and under it what the pipeline said about it while the log is open. */
export const QueueRow = memo(function QueueRow({ id }: QueueRowProps) {
  const [logOpen, setLogOpen] = useState(false);

  return (
    <div data-part="queue-row" className="hairline-b">
      <div className={cn(ROW, 'h-12')}>
        <NameCell id={id} />
        <TimeCell id={id} />
        <StatusCell id={id} />
        <ProgressCell id={id} />
        <RateCell id={id} />
        <EtaCell id={id} />
        <RowActions id={id} logOpen={logOpen} onToggleLog={() => setLogOpen(!logOpen)} />
      </div>
      {logOpen ? <QueueLog id={id} /> : null}
    </div>
  );
});
