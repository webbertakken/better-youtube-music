<script lang="ts">
  import ArrowDownAZ from '@lucide/svelte/icons/arrow-down-a-z'
  import ArrowDownZA from '@lucide/svelte/icons/arrow-down-z-a'
  import Clock from '@lucide/svelte/icons/clock'
  import Search from '@lucide/svelte/icons/search'
  import Cog from '@lucide/svelte/icons/settings'
  import type { Collection, Command, Library, Queue, SearchResults as Found } from '@better-youtube-music/contracts'
  import CollectionRow from './CollectionRow.svelte'
  import Segmented from './Segmented.svelte'
  import SearchResults from './SearchResults.svelte'
  import PlayingList from './PlayingList.svelte'
  import { type ApiResult, searchYouTubeMusic } from './lib/bridge-api.ts'
  import ArrowDownWideNarrow from '@lucide/svelte/icons/arrow-down-wide-narrow'
  import {
    MAX_SONG_MINIMUM,
    NO_PINS_TEXT,
    type SortOrder,
    atLeastSongs,
    songMinimum,
    sortCollections,
  } from './lib/library-view.ts'
  import { upcomingItems } from './lib/queue-view.ts'

  type Props = {
    library: Library
    pins: readonly Collection[]
    queue: Queue
    /** The browse id of the collection open in the next column. */
    selected: string | null
    onSelect: (collection: Collection) => void
    onCommand: (command: Command) => void
    search?: (query: string) => Promise<ApiResult<Found>>
    /** Whether Settings stands in the next column. */
    settingsOpen: boolean
    onSettings: () => void
    /** What the search field holds; bound, so the Cinema Panel never hides while it holds text. */
    query?: string
    /** Pinned and Playing stand as their own columns: the switch holds the library alone. */
    separate?: boolean
  }

  let {
    library,
    pins,
    queue,
    selected,
    onSelect,
    onCommand,
    search = searchYouTubeMusic,
    settingsOpen,
    onSettings,
    query = $bindable(''),
    separate = false,
  }: Props = $props()

  let cog = $state<HTMLButtonElement>()
  let wasOpen = false
  /** Closing Settings hands focus back to the cog that opened it. */
  $effect(() => {
    if (wasOpen && !settingsOpen) cog?.focus()
    wasOpen = settingsOpen
  })

  type View = 'playlist' | 'artist' | 'album' | 'pinned' | 'playing'

  const ALL_VIEWS: readonly View[] = ['playlist', 'artist', 'album', 'pinned', 'playing']
  const LIBRARY_VIEWS: readonly View[] = ['playlist', 'artist', 'album']
  const LABELS: Readonly<Record<View, string>> = {
    playlist: 'Playlists',
    artist: 'Artists',
    album: 'Albums',
    pinned: 'Pinned',
    'playing': 'Playing',
  }

  const SHELVES = {
    playlist: { plural: 'playlists', list: 'playlists' },
    artist: { plural: 'artists', list: 'artists' },
    album: { plural: 'albums', list: 'albums' },
  } as const

  const STATUS_TEXT = {
    loading: 'Loading your library…',
    'signed-out': 'Sign in to YouTube Music in Pear to see your library.',
    unavailable: 'Your library is out of reach. Quit Pear, then press the Wall key.',
  } as const

  let picked = $state<View>('playlist')
  const views = $derived(separate ? LIBRARY_VIEWS : ALL_VIEWS)
  /** A view that moved into its own column leaves Browse on Playlists. */
  const view = $derived(views.includes(picked) ? picked : 'playlist')
  let order = $state<SortOrder>('a-z')
  /** Artists: hide those with fewer songs than this. */
  let minimum = $state<number | null>(1)

  const searching = $derived(query.trim() !== '')
  const shelf = $derived(view === 'pinned' || view === 'playing' ? null : SHELVES[view])
  const items = $derived(shelf === null ? pins : library[shelf.list])
  /** Albums carry no count: their view offers no Most songs, and sorts A to Z while it is chosen. */
  const countsSongs = $derived(searching || view === 'artist' || view === 'playlist')
  const sorted = $derived<SortOrder>(order === 'songs' && !countsSongs ? 'a-z' : order)
  const least = $derived(songMinimum(minimum))
  const kept = $derived(view === 'artist' ? atLeastSongs(items, least) : items)
  const filtered = $derived(kept.length < items.length)
  const shown = $derived(shelf === null ? items : sortCollections(kept, sorted))
  const count = $derived(view === 'playing' ? upcomingItems(queue).length : kept.length)
  const countText = $derived(filtered ? `${count} of ${items.length}` : `${count}`)
  const countLabel = $derived(
    view === 'playing' ? `${count} songs playing` : `${countText} ${shelf?.plural ?? 'pinned'}`,
  )

  const note = $derived(
    shelf === null
      ? items.length === 0
        ? NO_PINS_TEXT
        : null
      : library.status !== 'ready' && items.length === 0
        ? STATUS_TEXT[library.status]
        : items.length === 0
          ? `You have no ${shelf.plural} saved yet.`
          : kept.length === 0
            ? `No artist has ${least} songs or more.`
            : null,
  )

  /** Picking a view leaves a search: the view is what the operator asked to see. */
  const show = (next: View): void => {
    picked = next
    query = ''
  }
</script>

<section class="browse" aria-labelledby="browse-heading">
  <h2 id="browse-heading" class="visually-hidden">Browse</h2>

  <header>
    <Segmented label="Show" options={views} labels={LABELS} value={searching ? null : view} onPick={show} />
    <div class="aside">
      {#if !searching && count > 0}
        <span class="count numeric" aria-label={countLabel}>{countText}</span>
      {/if}
      <button
        class="cog"
        aria-label="Settings"
        aria-expanded={settingsOpen}
        bind:this={cog}
        onclick={onSettings}
      >
        <Cog size={20} aria-hidden="true" />
      </button>
    </div>
  </header>

  <div class="tools">
    <label class="search">
      <Search size={18} aria-hidden="true" />
      <span class="visually-hidden">Search your library, pins, the queue and YouTube Music</span>
      <input
        type="search"
        bind:value={query}
        placeholder="Search everything"
        autocomplete="off"
        onkeydown={(event) => event.key === 'Escape' && (query = '')}
      />
    </label>
    {#if searching || shelf !== null}
      <label class="sort">
        {#if sorted === 'a-z'}
          <ArrowDownAZ size={18} aria-hidden="true" />
        {:else if sorted === 'z-a'}
          <ArrowDownZA size={18} aria-hidden="true" />
        {:else if sorted === 'songs'}
          <ArrowDownWideNarrow size={18} aria-hidden="true" />
        {:else}
          <Clock size={18} aria-hidden="true" />
        {/if}
        <span class="visually-hidden">Sort</span>
        <select bind:value={() => sorted, (next: SortOrder) => (order = next)}>
          <option value="a-z">A to Z</option>
          <option value="z-a">Z to A</option>
          <option value="recent">Recently saved</option>
          {#if countsSongs}
            <option value="songs">Most songs</option>
          {/if}
        </select>
      </label>
    {/if}
    {#if view === 'artist' && !searching}
      <label class="least">
        <span>At least</span>
        <input
          type="number"
          min="1"
          max={MAX_SONG_MINIMUM}
          inputmode="numeric"
          aria-label="At least this many songs"
          bind:value={minimum}
        />
        <span>songs</span>
      </label>
    {/if}
  </div>

  {#if searching}
    <SearchResults {query} order={sorted} {library} {pins} {queue} {selected} {onSelect} {onCommand} {search} />
  {:else if view === 'playing'}
    <PlayingList {queue} {onCommand} />
  {:else if note !== null}
    <p class="note" role="status">{note}</p>
  {:else}
    <ul aria-label={LABELS[view]}>
      {#each shown as collection (collection.browseId)}
        <CollectionRow {collection} selected={collection.browseId === selected} {onSelect} />
      {/each}
    </ul>
  {/if}
</section>

<style>
  .browse {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: var(--header-row);
    padding: var(--space-5) var(--space-5) var(--space-3) var(--space-3);
    box-sizing: content-box;
  }

  .aside {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .cog {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  .cog:hover,
  .cog[aria-expanded='true'] {
    color: var(--ink);
    background: var(--surface-raised);
  }

  .count,
  .note {
    color: var(--ink-muted);
  }

  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0 var(--space-3) var(--space-3);
  }

  .search,
  .sort,
  .least {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 44px;
    border-radius: 22px;
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--ink-muted);
  }

  .search {
    flex: 1 1 12rem;
    min-width: 0;
    gap: var(--space-3);
    padding: 0 var(--space-4);
  }

  .sort {
    padding-left: var(--space-4);
  }

  .least {
    padding: 0 var(--space-4);
    white-space: nowrap;
  }

  .least input {
    flex: none;
    width: 4ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .search:focus-within,
  .sort:focus-within,
  .least:focus-within {
    border-color: var(--accent);
  }

  input,
  select {
    font: inherit;
    color: var(--ink);
    background: none;
    border: 0;
    outline: none;
  }

  input {
    flex: 1;
    min-width: 0;
  }

  input::placeholder {
    color: var(--ink-muted);
  }

  input::-webkit-search-cancel-button {
    appearance: none;
  }

  select {
    height: 100%;
    padding: 0 var(--space-4) 0 0;
    cursor: pointer;
  }

  option {
    background: var(--surface-raised);
    color: var(--ink);
  }

  ul {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }
</style>
