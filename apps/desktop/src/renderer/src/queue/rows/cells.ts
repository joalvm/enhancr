/** Column widths the header and every row share, so the table lines up without a grid. */
export const CELL_NAME = 'min-w-0 flex-1';
export const CELL_TIME = 'w-24 shrink-0';
export const CELL_STATUS = 'w-28 shrink-0';
export const CELL_PROGRESS = 'w-40 shrink-0';
export const CELL_RATE = 'w-20 shrink-0';
export const CELL_ETA = 'w-16 shrink-0';
export const CELL_ACTIONS = 'flex w-20 shrink-0 justify-end';

/** One line of the table: the same padding and rhythm for the header and the rows. */
export const ROW = 'flex items-center gap-3 px-3';

/** Every cell knows its job by id and reads the rest from the queue. */
export type CellProps = {
  id: string;
};
