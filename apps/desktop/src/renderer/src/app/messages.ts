import { chain } from './messages/chain';
import { queue } from './messages/queue';
import { shell } from './messages/shell';
import { viewer } from './messages/viewer';

/**
 * Every string the interface shows, in one place, in the words of someone who
 * has never restored a video: what a thing does to the picture, never what it
 * is called in the code. Components never carry text of their own — a second
 * language is a second table, not a sweep of JSX. The tables live next to the
 * part of the screen that speaks them; this is the one object every screen reads.
 */
export const msg = { ...viewer, ...chain, ...queue, ...shell } as const;
