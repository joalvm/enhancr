import { useMessages } from '@i18n';
import { LinkButton } from '@ui';
import { useState } from 'react';
import { OutputEstimate } from './OutputEstimate';
import { OutputFormat } from './OutputFormat';

/** How long and how big, and — folded until asked for — how the file is made. */
export function OutputDetails() {
  const { t } = useMessages('workspace');
  // Whether the format settings are showing; they fold again when the panel goes.
  const [open, setOpen] = useState(false);

  return (
    <div data-part="output-details" className="flex flex-col gap-2.5">
      {/* The figures do not bend, so the row breaks when they do not fit beside the link: at the
          end of its own line the link stays to the right, and nothing is drawn over it. */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        <OutputEstimate />
        <span className="ml-auto">
          <LinkButton expanded={open} onClick={() => setOpen(!open)}>
            {t('result.formatAndCodec')}
          </LinkButton>
        </span>
      </div>
      {open ? <OutputFormat /> : null}
    </div>
  );
}
