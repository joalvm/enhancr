import { Video } from '@ui';
import { mediaUrl } from '../../../media/format';
import { usePlayer } from '../hooks/use-player';
import { useResultSync } from '../hooks/use-result-sync';

type ResultLayerProps = {
  /** The rendered preview. */
  file: string;
  /** Where the preview starts in the original, in seconds. */
  offset: number;
};

/** The preview, under the original, following its clock. */
export function ResultLayer({ file, offset }: ResultLayerProps) {
  const attach = useResultSync(usePlayer(), offset);

  return (
    <div data-part="result-layer" className="absolute inset-0">
      <Video key={file} src={mediaUrl(file)} attach={attach} />
    </div>
  );
}
