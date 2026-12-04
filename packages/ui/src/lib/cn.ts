import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      h: [
        {
          h: [
            'control',
            'control-sm',
            'control-lg',
            'titlebar',
            'toolbar',
            'viewhead',
            'panelhead',
            'transport',
            'queuebar',
          ],
        },
      ],
      w: [{ w: ['inspector'] }],
      'font-size': [{ text: ['3xs', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'] }],
    },
  },
});

/** Merges conditional class names while resolving semantic Tailwind utility conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
