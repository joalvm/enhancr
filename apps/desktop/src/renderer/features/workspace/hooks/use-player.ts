import { useContext } from 'react';
import { type Player, PlayerContext } from './player-context';

/** The player of the video on stage. */
export function usePlayer(): Player {
  const player = useContext(PlayerContext);

  if (player === null) {
    throw new Error('This part only renders inside the viewer');
  }

  return player;
}
