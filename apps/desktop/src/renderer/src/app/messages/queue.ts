/** The words of the queue: its bar, its table, and what can still be done to a job. */

export const queue = {
  queue: {
    title: 'Queue',
    count: (count: number) => `${String(count)} job${count === 1 ? '' : 's'}`,
    idle: 'Idle',
    empty: 'The queue is empty',
    emptyHint: 'Add enhancements, then choose Add to queue',
    cancel: 'Cancel',
    retry: 'Retry',
    remove: 'Remove',
    reveal: 'Open folder',
    log: 'Log',
    hideLog: 'Hide log',
    logEmpty: 'Nothing logged yet',
    stage: { engine: 'Preparing', render: 'Processing', mux: 'Finishing' },
    status: {
      queued: 'Queued',
      running: 'Running',
      completed: 'Done',
      failed: 'Failed',
      cancelled: 'Cancelled',
    },
    frames: (frame: number, total: number) =>
      `${frame.toLocaleString()} / ${total.toLocaleString()} frames`,
    took: (time: string) => `in ${time}`,
    colName: 'Video',
    colTime: 'Added',
    colStatus: 'Status',
    colProgress: 'Progress',
    colRate: 'Speed',
    colEta: 'Left',
  },
} as const;
