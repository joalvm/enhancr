type Walk = (index: number, count: number) => number;

/** The entries of a list that can be taken: the ones shown that are not disabled. */
export const CHOOSABLE = '[data-option]:not(:disabled)';

const WALKS: Record<string, Walk> = {
  Home: () => 0,
  End: (_, count) => count - 1,
  ArrowDown: (index, count) => Math.min(count - 1, index + 1),
  ArrowUp: (index) => Math.max(0, index - 1),
};

/** Where a walking key lands in a list of `count` entries, from the one at `index`; null for any other key. */
export function walked(key: string, index: number, count: number): number | null {
  const walk = WALKS[key];

  if (walk === undefined || count === 0) {
    return null;
  }

  return walk(index, count);
}

/**
 * The first entry after `from` whose label starts with what was typed, going
 * round the list once — so typing one letter again and again visits every entry
 * that starts with it. Null when none does, or when nothing was typed.
 */
export function matched(labels: readonly string[], typed: string, from: number): number | null {
  if (typed === '' || labels.length === 0) {
    return null;
  }

  const needle = typed.toLowerCase();

  for (let turn = 1; turn <= labels.length; turn += 1) {
    const at = (((from + turn) % labels.length) + labels.length) % labels.length;
    const label = labels[at];

    if (label?.toLowerCase().startsWith(needle)) {
      return at;
    }
  }

  return null;
}
