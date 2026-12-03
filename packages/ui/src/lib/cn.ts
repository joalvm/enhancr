import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      h: [{ h: ['control', 'control-sm', 'titlebar', 'queuebar'] }],
      w: [{ w: ['inspector'] }],
      'font-size': [{ text: ['2xs', 'xs', 'sm', 'md', 'lg'] }],
    },
  },
});

/** Merges conditional class names while resolving semantic Tailwind utility conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
