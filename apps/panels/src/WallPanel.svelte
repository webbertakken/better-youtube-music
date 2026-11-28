<script lang="ts">
  import type { Collection, CollectionContents, Command, Library, Queue } from '@music-wall/contracts'
  import CollectionColumn from './CollectionColumn.svelte'
  import LibraryColumn from './LibraryColumn.svelte'
  import PinnedColumn from './PinnedColumn.svelte'
  import SignInPanel from './SignInPanel.svelte'
  import UpNextColumn from './UpNextColumn.svelte'
  import { type ApiResult, fetchCollection } from './lib/bridge-api.ts'

  type Props = {
    queue: Queue
    library: Library
    pins: readonly Collection[]
    onCommand: (command: Command) => void
    loadCollection?: (browseId: string) => Promise<ApiResult<CollectionContents>>
  }

  let { queue, library, pins, onCommand, loadCollection = fetchCollection }: Props = $props()

  let selected = $state<Collection | null>(null)
  const selectedId = $derived(selected?.browseId ?? null)
  const pinned = $derived(selectedId !== null && pins.some((each) => each.browseId === selectedId))
</script>

<div class="columns">
  {#if library.status === 'signed-out'}
    <div class="wide"><SignInPanel {onCommand} /></div>
  {:else}
    <LibraryColumn {library} selected={selectedId} onSelect={(collection) => (selected = collection)} />
    <CollectionColumn {selected} {pinned} {onCommand} load={loadCollection} />
    <PinnedColumn {pins} {onCommand} />
  {/if}
  <UpNextColumn {queue} {onCommand} />
</div>

<style>
  /* The library keeps the left half; the right half may sit under another window, so it holds what can wait. */
  .columns {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    /* One row, exactly the panel high: each column scrolls inside it. */
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
  }

  .wide {
    grid-column: span 3;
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
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .wide {
      grid-column: span 1;
    }

    .columns > :global(.collection),
    .columns > :global(.pinned) {
      display: none;
    }
  }
</style>
