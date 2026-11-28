<script lang="ts">
  import type { Command, Library, Playlist, Queue } from '@music-wall/contracts'
  import PinnedColumn from './PinnedColumn.svelte'
  import PlaylistsColumn from './PlaylistsColumn.svelte'
  import UpNextColumn from './UpNextColumn.svelte'

  type Props = {
    queue: Queue
    library: Library
    pins: readonly Playlist[]
    onCommand: (command: Command) => void
  }

  let { queue, library, pins, onCommand }: Props = $props()
</script>

<div class="columns">
  <PlaylistsColumn {library} {pins} {onCommand} />
  <PinnedColumn {pins} {onCommand} />
  <UpNextColumn {queue} {onCommand} />
</div>

<style>
  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 1.15fr);
    height: 100%;
  }

  .columns > :global(*) {
    border-left: 1px solid var(--line);
  }

  .columns > :global(:first-child) {
    border-left: 0;
  }

  @media (max-width: 1100px) {
    .columns {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    .columns > :global(:nth-child(2)) {
      display: none;
    }
  }
</style>
