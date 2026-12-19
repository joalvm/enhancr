import { OPTION_ORDER } from '@contracts';
import { OptionRow } from './OptionRow';

/** The eight options, always in the order the video goes through them. */
export function OptionsList() {
  return OPTION_ORDER.map((kind) => <OptionRow key={kind} kind={kind} />);
}
