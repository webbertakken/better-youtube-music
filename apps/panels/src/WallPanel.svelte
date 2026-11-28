<script lang="ts">
  import type {
    Collection,
    CollectionContents,
    Command,
    Library,
    Player,
    Queue,
    Screen,
    SearchResults,
    Settings,
  } from '@better-youtube-music/contracts'
  import BrowseColumn from './BrowseColumn.svelte'
  import CollectionColumn from './CollectionColumn.svelte'
  import SettingsColumn from './SettingsColumn.svelte'
  import SignInPanel from './SignInPanel.svelte'
  import { type ApiResult, fetchCollection, searchYouTubeMusic } from './lib/bridge-api.ts'

  type Props = {
    player: Player
    queue: Queue
    library: Library
    pins: readonly Collection[]
    settings: Settings | null
    screens: readonly Screen[]
    onCommand: (command: Command) => void
    loadCollection?: (browseId: string) => Promise<ApiResult<CollectionContents>>
    search?: (query: string) => Promise<ApiResult<SearchResults>>
    /** What Browse's search field holds. */
    searchText?: string
  }

  let {
    player,
    queue,
    library,
    pins,
    settings,
    screens,
    onCommand,
    loadCollection = fetchCollection,
    search = searchYouTubeMusic,
    searchText = $bindable(''),
  }: Props = $props()

  let selected = $state<Collection | null>(null)
  let settingsOpen = $state(false)
  const selectedId = $derived(selected?.browseId ?? null)
  const pinned = $derived(selectedId !== null && pins.some((each) => each.browseId === selectedId))
</script>

<div class="columns" class:settings-open={settingsOpen}>
  {#if library.status === 'signed-out'}
    <div class="wide"><SignInPanel {onCommand} /></div>
  {:else}
    <BrowseColumn
      {library}
      {pins}
      {queue}
      selected={selectedId}
      onSelect={(collection) => (selected = collection)}
      {onCommand}
      {search}
      {settingsOpen}
      onSettings={() => (settingsOpen = !settingsOpen)}
      bind:query={searchText}
    />
    {#if settingsOpen}
      <SettingsColumn {settings} {screens} {onCommand} onDone={() => (settingsOpen = false)} />
    {:else}
      <CollectionColumn
        {selected}
        {pinned}
        song={player.song}
        {onCommand}
        onClose={() => (selected = null)}
        load={loadCollection}
      />
    {/if}
  {/if}
</div>

<style>
  /* The panel stands under the video, in the wall's bottom-left quarter: browse on the left, what is picked beside it. */
  .columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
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

  @media (max-width: 900px) {
    .columns {
      grid-template-columns: minmax(0, 1fr);
    }

    .wide {
      grid-column: span 1;
    }

    .columns > :global(.collection) {
      display: none;
    }

    /* One column: Settings stands in place of Browse. */
    .settings-open > :global(.browse) {
      display: none;
    }

    .settings-open > :global(.settings) {
      border-left: 0;
    }
  }
</style>
