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
  import PinnedList from './PinnedList.svelte'
  import PlayingList from './PlayingList.svelte'
  import SideColumn from './SideColumn.svelte'
  import { separatesColumns } from './lib/columns.ts'
  import { upcomingItems } from './lib/queue-view.ts'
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

  /** The Panel fills its window, so the window's width is the Panel's. */
  let width = $state(window.innerWidth)
  const separate = $derived(separatesColumns(settings, width))
  const upcoming = $derived(upcomingItems(queue).length)
</script>

<svelte:window bind:innerWidth={width} />

<div class="columns" class:settings-open={settingsOpen} class:separate>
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
      {separate}
    />
    {#if settingsOpen}
      <SettingsColumn {settings} {screens} {onCommand} onDone={() => (settingsOpen = false)} />
    {:else}
      <CollectionColumn
        {selected}
        {pinned}
        song={player.song}
        positionSeconds={player.positionSeconds}
        isPlaying={player.isPlaying}
        {onCommand}
        onClose={() => (selected = null)}
        load={loadCollection}
      />
    {/if}
    {#if separate}
      <SideColumn title="Pinned" count={pins.length} countLabel={`${pins.length} pinned`}>
        <PinnedList {pins} selected={selectedId} onSelect={(collection) => (selected = collection)} />
      </SideColumn>
      <SideColumn title="Playing" count={upcoming} countLabel={`${upcoming} songs playing`}>
        <PlayingList {queue} {onCommand} />
      </SideColumn>
    {/if}
  {/if}
</div>

<style>
  /* Browse on the left, what is picked beside it; Pinned and Playing join them on a wide Panel. */
  .columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    /* One row, exactly the panel high: each column scrolls inside it. */
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
  }

  /* Wide (2200 px and more): Browse, Contents, then Pinned and Playing, four equal columns. */
  .separate {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .wide {
    grid-column: 1 / -1;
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
