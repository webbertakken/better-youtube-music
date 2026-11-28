<script lang="ts">
  import type { Command, Library, Playlist, Queue } from '@music-wall/contracts'
  import PinnedColumn from './PinnedColumn.svelte'
  import PlaylistsColumn from './PlaylistsColumn.svelte'
  import SignInPanel from './SignInPanel.svelte'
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
  {#if library.status === 'signed-out'}
    <div class="wide"><SignInPanel {onCommand} /></div>
  {:else}
    <PinnedColumn {pins} {onCommand} />
    <PlaylistsColumn {library} {pins} {onCommand} />
  {/if}
  <UpNextColumn {queue} {onCommand} />
</div>

<style>
  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1.15fr);
    /* One row, exactly the panel high: each column scrolls inside it. */
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
  }

  .wide {
    grid-column: span 2;
    min-height: 0;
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

    .wide {
      grid-column: span 1;
    }

    .columns > :global(:first-child:not(.wide)) {
      display: none;
    }

    .columns > :global(:nth-child(2)) {
      border-left: 0;
    }
  }
</style>
