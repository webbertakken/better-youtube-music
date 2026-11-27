import type { BridgeMessage, PearStatus, Player, Queue } from '@music-wall/contracts'
import { IDLE_PLAYER } from '@music-wall/contracts'

export type Listener = (message: BridgeMessage) => void

/** What every panel sees: Pear's status, the player and the queue. Tells listeners only of real changes. */
export type WallState = {
  readonly snapshot: () => BridgeMessage[]
  readonly subscribe: (listener: Listener) => () => void
  readonly player: () => Player
  readonly setPear: (pear: PearStatus) => void
  readonly setPlayer: (player: Player) => void
  readonly setQueue: (queue: Queue) => void
}

export const createWallState = (): WallState => {
  let pear: PearStatus = 'offline'
  let player: Player = IDLE_PLAYER
  let queue: Queue = { items: [] }
  let queueText = JSON.stringify(queue)
  const listeners = new Set<Listener>()

  const emit = (message: BridgeMessage): void => listeners.forEach((listener) => listener(message))

  return {
    snapshot: () => [
      { type: 'pear', pear },
      { type: 'player', player },
      { type: 'queue', queue },
    ],
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    player: () => player,
    setPear: (next) => {
      if (next === pear) return
      pear = next
      emit({ type: 'pear', pear })
    },
    setPlayer: (next) => {
      if (JSON.stringify(next) === JSON.stringify(player)) return
      player = next
      emit({ type: 'player', player })
    },
    setQueue: (next) => {
      const nextText = JSON.stringify(next)
      if (nextText === queueText) return
      queue = next
      queueText = nextText
      emit({ type: 'queue', queue })
    },
  }
}
