<script lang="ts">
  import { type BrowseView, startsPlaying } from './lib/browse-view.ts'
  import {
    type ArtistPage,
    type Collection,
    type CollectionContents,
    type Command,
    type Hidden,
    type Library,
    NOTHING_HIDDEN,
    type Player,
    type Queue,
    type Screen,
    type SearchResults,
    type Settings,
    type Placement,
  } from '@better-youtube-music/contracts'
  import BrowseColumn from './BrowseColumn.svelte'
  import ContentsBar from './ContentsBar.svelte'
  import SearchResultsList from './SearchResults.svelte'
  import type { SortOrder } from './lib/library-view.ts'
  import PinnedList from './PinnedList.svelte'
  import PlayingList from './PlayingList.svelte'
  import SideColumn from './SideColumn.svelte'
  import { separatesColumns } from './lib/columns.ts'
  import { upcomingItems } from './lib/queue-view.ts'
  import CollectionColumn from './CollectionColumn.svelte'
  import SettingsColumn from './SettingsColumn.svelte'
  import SignInPanel from './SignInPanel.svelte'
  import {
    type ApiResult,
    fetchArtist,
    fetchCollection,
    searchYouTubeMusic,
  } from './lib/bridge-api.ts'
  import { toPick } from './lib/name-segments.ts'
  import { provideOpenName } from './lib/open-name.ts'
  import { provideHiddenIds } from './lib/hidden-context.ts'
  import { hiddenIdsOf, visibleLibrary } from './lib/hidden-view.ts'

  type Props = {
    player: Player
    queue: Queue
    library: Library
    pins: readonly Collection[]
    settings: Settings | null
    screens: readonly Screen[]
    /** What is hidden from music, and how it syncs. */
    hidden?: Hidden
    /** `manual`: windows are placed by hand, so Settings offers no layouts. */
    placement?: Placement
    onCommand: (command: Command) => void
    loadCollection?: (browseId: string) => Promise<ApiResult<CollectionContents>>
    loadArtist?: (browseId: string) => Promise<ApiResult<ArtistPage>>
    search?: (query: string) => Promise<ApiResult<SearchResults>>
    /** Whether the search results stand over the columns: the Cinema Panel never hides then. */
    searchShown?: boolean
  }

  let {
    player,
    queue,
    library: wholeLibrary,
    pins: allPins,
    settings,
    screens,
    hidden = NOTHING_HIDDEN,
    placement = 'automatic',
    onCommand,
    loadCollection = fetchCollection,
    loadArtist = fetchArtist,
    search = searchYouTubeMusic,
    searchShown = $bindable(false),
  }: Props = $props()

  /** What is hidden from music leaves every list (panels.md: Hide). */
  const hiddenIds = $derived(hiddenIdsOf(hidden))
  provideHiddenIds(() => hiddenIds)
  const library = $derived(visibleLibrary(wholeLibrary, hiddenIds))
  const pins = $derived(allPins.filter((each) => !hiddenIds.playlists.has(each.browseId)))

  let selected = $state<Collection | null>(null)
  let browseView = $state<BrowseView>('playlist')
  let settingsOpen = $state(false)
  const selectedId = $derived(selected?.browseId ?? null)
  const pinned = $derived(selectedId !== null && pins.some((each) => each.browseId === selectedId))

  /** The Panel fills its window, so the window's width is the Panel's. */
  let width = $state(window.innerWidth)
  const separate = $derived(separatesColumns(settings, width))
  const upcoming = $derived(upcomingItems(queue).length)

  /** The search: its text, whether its results are open, and the order Browse sorts by. */
  let query = $state('')
  let resultsOpen = $state(false)
  let order = $state<SortOrder>('a-z')
  const searching = $derived(query.trim() !== '')
  const showingResults = $derived(searching && resultsOpen)
  $effect(() => {
    searchShown = showingResults
  })

  /** Picking from the results closes them; the query stays, and the field opens them again. */
  const pick = (collection: Collection): void => {
    selected = collection
    settingsOpen = false
    resultsOpen = false
  }
  /** A name anywhere in the Panel opens its artist's page or album as the pick (panels.md: Names). */
  provideOpenName((link) => pick(toPick(link)))

  /**
   * Every command the columns send: starting to play closes the pick, so Contents shows Playing now, and turns
   * Browse to Playing, unless Playing has a column of its own (panels.md: Contents).
   */
  const send = (command: Command): void => {
    onCommand(command)
    if (!startsPlaying(command)) return
    selected = null
    if (!separate) browseView = 'playing'
  }

  /** "Play next" keeps the results open; playing a song is a pick. */
  const commandFromResults = (command: Command): void => {
    send(command)
    if (command.type !== 'enqueue' && command.type !== 'hide-item') resultsOpen = false
  }
  /** The song's words in place of its info; stays as songs change. */
  let lyricsShown = $state(false)
  /** Lyrics show in Playing now: pressed over a pick or Settings, they close for it. */
  const toggleLyrics = (): void => {
    lyricsShown = selected !== null || settingsOpen || !lyricsShown
    selected = null
    settingsOpen = false
  }
  /** The header line closes the pick, else the lyrics; with neither there is nothing to close. */
  const closeLabel = $derived(
    settingsOpen
      ? null
      : selected !== null
        ? `Close ${selected.title}`
        : lyricsShown
          ? 'Close lyrics'
          : null,
  )
  const close = (): void => {
    if (selected === null) lyricsShown = false
    selected = null
  }

  /** Picking a view in Browse leaves the search. */
  const leaveSearch = (): void => {
    query = ''
    resultsOpen = false
  }
</script>

<svelte:window bind:innerWidth={width} />

<div class={['columns', { 'settings-open': settingsOpen, separate }]}>
  {#if library.status === 'signed-out'}
    <div class="wide"><SignInPanel {onCommand} /></div>
  {:else}
    <BrowseColumn
      {library}
      {pins}
      {queue}
      selected={selectedId}
      onSelect={(collection) => (selected = collection)}
      onCommand={send}
      {searching}
      onView={leaveSearch}
      bind:order
      bind:view={browseView}
      {separate}
    />
    <div class="contents">
      <ContentsBar
        bind:query
        onOpenResults={() => (resultsOpen = true)}
        onCloseResults={() => (resultsOpen = false)}
        {settingsOpen}
        onSettings={() => (settingsOpen = !settingsOpen)}
        lyricsShown={
          player.song === null ? null : lyricsShown && selected === null && !settingsOpen
        }
        onLyrics={toggleLyrics}
        {closeLabel}
        onClose={close}
      />
      <div class="body">
        {#if settingsOpen}
          <SettingsColumn
            {settings}
            {screens}
            {hidden}
            {placement}
            {onCommand}
            onDone={() => (settingsOpen = false)}
          />
        {:else}
          <CollectionColumn
            {selected}
            {pinned}
            {library}
            {pins}
            song={player.song}
            positionSeconds={player.positionSeconds}
            isPlaying={player.isPlaying}
            onCommand={send}
            onSelect={pick}
            showLyrics={lyricsShown}
            load={loadCollection}
            {loadArtist}
          />
        {/if}
      </div>
    </div>
    {#if separate}
      <SideColumn title="Pinned" count={pins.length} countLabel={`${pins.length} pinned`}>
        <PinnedList
          {pins}
          selected={selectedId}
          onSelect={(collection) => (selected = collection)}
        />
      </SideColumn>
      <SideColumn title="Playing" count={upcoming} countLabel={`${upcoming} songs playing`}>
        <PlayingList {queue} onCommand={send} />
      </SideColumn>
    {/if}
    {#if showingResults}
      <div class="layer">
        <SearchResultsList
          {query}
          {order}
          {library}
          {pins}
          {queue}
          selected={selectedId}
          onSelect={pick}
          onCommand={commandFromResults}
          {search}
        />
      </div>
    {/if}
  {/if}
</div>

<style>
  /* Browse on the left, what is picked beside it; Pinned and Playing join them on a wide Panel. */
  .columns {
    position: relative;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    /* One row, exactly the panel high: each column scrolls inside it. */
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
    --header-line: calc(var(--space-5) + var(--header-row) + var(--space-3));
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

  /* The Contents column: its header line (search, cog), then what it shows. */
  .contents {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
  }

  .body {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
  }

  /* The search results stand over every column, below the header lines. */
  .columns > .layer {
    position: absolute;
    inset: var(--header-line) 0 0;
    z-index: 5;
    overflow-y: auto;
    border-left: 0;
    border-top: 1px solid var(--line);
    background: var(--ground);
    box-shadow: 0 -8px 24px rgb(0 0 0 / 0.35);
  }

  @media (max-width: 900px) {
    /* One column: the Contents header line stands above Browse; Settings stands in place of Browse. */
    .columns {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
    }

    .contents {
      order: -1;
      border-left: 0;
    }

    .contents > .body {
      display: none;
    }

    .settings-open {
      grid-template-rows: minmax(0, 1fr);
    }

    .settings-open > :global(.browse) {
      display: none;
    }

    .settings-open .contents > .body {
      display: grid;
    }
  }
</style>
