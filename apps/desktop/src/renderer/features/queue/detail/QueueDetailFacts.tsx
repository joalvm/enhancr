import type { JobState } from '@contracts';
import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { basename } from '../../../media/format';
import { recipeSteps } from '../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { selectOutputDir, settingsStore } from '../../../shell/settings-store';
import { statsOf } from '../lib/details';
import { selectPlaceOf } from '../queue-selectors';
import { queueStore } from '../queue-store';

type QueueDetailFactsProps = {
  job: JobState;
};

const SECTION = 'flex flex-col gap-1.5';
const TITLE = 'text-xs font-emphasis text-muted';

/** Where the file goes: the one it wrote, or where it will land. */
function outputOf(job: JobState, folder: string | null): string | null {
  if (job.outputPath !== null) {
    return job.outputPath;
  }

  const directory = job.spec.output.directory ?? folder;
  const stem = basename(job.spec.inputPath).replace(/\.[^.]+$/, '');

  return directory === null ? null : `${directory}/${stem}_enhancr.${job.spec.output.container}`;
}

/** The figures of a job, what is done to it step by step, and where the result goes. */
export function QueueDetailFacts({ job }: QueueDetailFactsProps) {
  const { t, locale, i18n } = useMessages('queue');
  const catalog = useStore(modelsStore, selectCatalog);
  const folder = useStore(settingsStore, selectOutputDir);
  const place = useStore(queueStore, selectPlaceOf(job.spec.id));
  const output = outputOf(job, folder);

  return (
    <>
      <dl data-part="queue-detail-stats" className="grid grid-cols-2 gap-2">
        {statsOf(job, { i18n, locale, catalog, place }).map((stat) => (
          <div
            key={stat.key}
            className="flex min-w-0 flex-col gap-0.5 rounded-md bg-surface-raised px-3 py-2"
          >
            <dt className="text-2xs text-muted">{stat.label}</dt>
            <dd title={stat.value} className="truncate font-mono text-sm text-primary tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
      <section className={SECTION}>
        <h2 className={TITLE}>{t('recipe')}</h2>
        <ol className="flex flex-col gap-1">
          {recipeSteps(job.spec, catalog, i18n).map((step, index) => (
            <li key={step.id} className="flex min-w-0 items-baseline gap-2 text-sm">
              <span className="w-4 shrink-0 font-mono text-xs text-muted">{index + 1}</span>
              <span className="shrink-0 text-primary">{step.name}</span>
              <span className="min-w-0 truncate text-xs text-muted">{step.summary}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className={SECTION}>
        <h2 className={TITLE}>{t('output')}</h2>
        <p className="font-mono text-xs break-all text-secondary select-text">
          {output ?? t('outputPending')}
        </p>
      </section>
    </>
  );
}
