import type { Queue, QueueItem } from '@better-youtube-music/contracts'

/** What plays now and next: the queue from the current song on; what has played drops off. */
export const upcomingItems = (queue: Queue): readonly QueueItem[] =>
  queue.items.slice(
    Math.max(
      0,
      queue.items.findIndex((item) => item.isCurrent),
    ),
  )
