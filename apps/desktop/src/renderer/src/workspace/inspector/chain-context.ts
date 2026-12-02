import type { ModelInfo } from '@contracts';
import { createContext } from 'react';
import type { Facts } from '../lib/stages';

export type ChainContextValue = {
  /** What the video is going in, then what each step hands to the next. */
  facts: readonly Facts[];
  catalog: readonly ModelInfo[] | null;
};

export const ChainContext = createContext<ChainContextValue | null>(null);
