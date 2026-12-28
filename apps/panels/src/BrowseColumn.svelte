<script lang="ts">
  import type { BrowseView } from './lib/browse-view.ts'
  import ArrowDownAZ from '@lucide/svelte/icons/arrow-down-a-z'
  import ArrowDownZA from '@lucide/svelte/icons/arrow-down-z-a'
  import Clock from '@lucide/svelte/icons/clock'
  import ListFilter from '@lucide/svelte/icons/list-filter'
  import type { Collection, Command, Library, Queue } from '@better-youtube-music/contracts'
  import CollectionRow from './CollectionRow.svelte'
  import Segmented from './Segmented.svelte'
  import PlayingList from './PlayingList.svelte'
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
    /** The search holds text: no view is marked as chosen, and the count steps aside. */
    searching?: boolean
    /** A view was picked: the search is left. */
    onView?: () => void
    /** The order of the library views and of the search results. */
    order?: SortOrder
    /** Pinned and Playing stand as their own columns: the switch holds the library alone. */
    separate?: boolean
    /** The view picked; starting to play turns it to Playing. */
    view?: BrowseView
  }

  let {
    library,
    pins,
    queue,
    selected,
    onSelect,
    onCommand,
    searching = false,
    onView = () => undefined,
    order = $bindable('a-z'),
    separate = false,
    view: picked = $bindable('playlist'),
  }: Props = $props()

  type View = BrowseView

  const ALL_VIEWS: readonly View[] = ['playlist', 'artist', 'album', 'pinned', 'playing']
  const LIBRARY_VIEWS: readonly View[] = ['playlist', 'artist', 'album']
  const LABELS: Readonly<Record<View, string>> = {
    playlist: 'Playlists',
    artist: 'Artists',
    album: 'Albums',
    pinned: 'Pinned',
    playing: 'Playing',
  }

  const SORT_LABELS: Readonly<Record<SortOrder, string>> = {
    'a-z': 'A to Z',
    'z-a': 'Z to A',
    recent: 'Recently saved',
    songs: 'Most songs',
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

  const views = $derived(separate ? LIBRARY_VIEWS : ALL_VIEWS)
  /** A view that moved into its own column leaves Browse on Playlists. */
  const view = $derived(views.includes(picked) ? picked : 'playlist')
  /** Artists: hide those with fewer songs than this. */
  let minimum = $state<number | null>(1)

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
    onView()
  }
</script>

<section class="browse" aria-labelledby="browse-heading">
  <h2 id="browse-heading" class="visually-hidden">Browse</h2>

  <header>
    <Segmented
      label="Show"
      options={views}
      labels={LABELS}
      value={searching ? null : view}
      onPick={show}
    />
    <div class="aside">
      {#if !searching && count > 0}
        <span class="count numeric" aria-label={countLabel}>{countText}</span>
      {/if}
      {#if view === 'artist' && !searching}
        <label class="least" title="At least this many songs">
          <ListFilter size={16} aria-hidden="true" />
          <input
            type="number"
            min="1"
            max={MAX_SONG_MINIMUM}
            inputmode="numeric"
            aria-label="At least this many songs"
            bind:value={minimum}
          />
        </label>
      {/if}
      {#if searching || shelf !== null}
        <label class="sort" title={`Sort: ${SORT_LABELS[sorted]}`}>
          {#if sorted === 'a-z'}
            <ArrowDownAZ size={18} aria-hidden="true" />
          {:else if sorted === 'z-a'}
            <ArrowDownZA size={18} aria-hidden="true" />
          {:else if sorted === 'songs'}
            <ArrowDownWideNarrow size={18} aria-hidden="true" />
          {:else}
            <Clock size={18} aria-hidden="true" />
          {/if}
          <select aria-label="Sort" bind:value={() => sorted, (next: SortOrder) => (order = next)}>
            <option value="a-z">A to Z</option>
            <option value="z-a">Z to A</option>
            <option value="recent">Recently saved</option>
            {#if countsSongs}
              <option value="songs">Most songs</option>
            {/if}
          </select>
        </label>
      {/if}
    </div>
  </header>

  {#if view === 'playing'}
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

  /* Count, filter and sort: compact, so the header stays one line. */
  .sort,
  .least {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 40px;
    border-radius: 20px;
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--ink-muted);
  }

  .sort {
    justify-content: center;
    width: 40px;
  }

  /* The native select lies over the icon: the icon shows, the select answers the pointer and keyboard. */
  .sort select {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .least {
    padding: 0 var(--space-2) 0 var(--space-3);
  }

  .least input {
    width: 3.5ch;
    font: inherit;
    font-variant-numeric: tabular-nums;
    text-align: center;
    color: var(--ink);
    background: none;
    border: 0;
    outline: none;
  }

  .sort:hover,
  .least:hover {
    color: var(--ink);
  }

  .sort:focus-within,
  .least:focus-within {
    border-color: var(--accent);
    color: var(--ink);
  }

  .aside {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .count,
  .note {
    color: var(--ink-muted);
  }

  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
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
