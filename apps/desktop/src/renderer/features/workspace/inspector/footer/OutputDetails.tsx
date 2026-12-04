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
      <div className="flex items-center gap-3.5">
        <OutputEstimate />
        <span className="flex-1" />
        <LinkButton expanded={open} onClick={() => setOpen(!open)}>
          {t('result.formatAndCodec')}
        </LinkButton>
      </div>
      {open ? <OutputFormat /> : null}
    </div>
  );
}
