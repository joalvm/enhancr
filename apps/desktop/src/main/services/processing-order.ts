import type {
  BlockWanted,
  Clip,
  MediaItem,
  ProcessingState,
  ProcessingTarget,
  Project,
} from '@contracts';
import { blockLayout, blocksBetween } from '@contracts';

/** What names a block wherever it is counted: its medium, and its place in it. */
export function blockKey(block: BlockWanted): string {
  return `${block.media}#${String(block.index)}`;
}

/** What the scheduler keeps count of a target by: its blocks, which of them are made, and which still wait. */
export type Tally = {
  /** The target's blocks, in its order; none while no target stands. */
  blocks: readonly BlockWanted[];
  /** The target's blocks that are made, by key; it grows as the rest end well. */
  made: Set<string>;
  /** The target's blocks not made yet, in its order. The one being made keeps its place until it ends. */
  queue: BlockWanted[];
};

/**
 * What is left of a target. `onDisk` answers for each of its blocks, in its order; `ended` names
 * the blocks that ended well while the disk was being asked, whose manifest may have landed after
 * it looked.
 */
export function remaining(
  target: ProcessingTarget,
  onDisk: readonly boolean[],
  ended: readonly string[],
): Pick<Tally, 'made' | 'queue'> {
  const made = new Set<string>();
  const queue: BlockWanted[] = [];

  for (const [at, block] of target.blocks.entries()) {
    const key = blockKey(block);

    if (onDisk[at] === true || ended.includes(key)) {
      made.add(key);
    } else if (!queue.some((waiting) => blockKey(waiting) === key)) {
      queue.push(block);
    }
  }

  return { made, queue };
}

/**
 * Where the making of a target stands, from what the scheduler knows. The block it holds is left
 * out of the waiting wherever it sits in the queue: it is not waiting, it is being made.
 */
export function standing(
  tally: Tally,
  held: { block: BlockWanted; progress: number } | null,
  failure: ProcessingState['failure'],
): ProcessingState {
  const holding = held === null ? null : blockKey(held.block);

  return {
    done: tally.blocks.filter((block) => tally.made.has(blockKey(block))).length,
    pending: tally.queue.filter((block) => blockKey(block) !== holding).length,
    active:
      held === null
        ? null
        : { block: { media: held.block.media, index: held.block.index }, progress: held.progress },
    failure,
  };
}

/** Every block the project's timeline shows, once each, in the order the timeline plays them. */
export function blocksOf(project: Project): BlockWanted[] {
  const media = new Map(project.media.map((item) => [item.id, item]));
  const shown = project.tracks[0].clips.flatMap((clip) => shownBy(clip, media.get(clip.mediaId)));

  return [...new Map(shown.map((block) => [blockKey(block), block])).values()];
}

/** The blocks a clip shows, first to last; none for a medium the project does not list. */
function shownBy(clip: Clip, item: MediaItem | undefined): BlockWanted[] {
  if (item === undefined) {
    return [];
  }

  const bounds = blockLayout(item.frameCount, item.fpsNum, item.fpsDen);

  return blocksBetween(bounds, clip.sourceStart, clip.sourceEnd).map((index) => ({
    media: item.id,
    source: item.path,
    frameCount: item.frameCount,
    fpsNum: item.fpsNum,
    fpsDen: item.fpsDen,
    index,
  }));
}
