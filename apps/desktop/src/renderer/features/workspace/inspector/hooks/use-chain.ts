import { useContext } from 'react';
import { ChainContext, type ChainContextValue } from '../chain-context';

/** The chain one step belongs to: what it receives and what it has to hand on. */
export function useChain(): ChainContextValue {
  const chain = useContext(ChainContext);

  if (chain === null) {
    throw new Error('This part only renders inside the chain');
  }

  return chain;
}
