<script lang="ts">
  import ArrowDownAZ from '@lucide/svelte/icons/arrow-down-a-z'
  import ArrowDownZA from '@lucide/svelte/icons/arrow-down-z-a'
  import Search from '@lucide/svelte/icons/search'
  import type { Collection, CollectionKind, Library } from '@music-wall/contracts'
  import CollectionArt from './CollectionArt.svelte'
  import { type SortOrder, filterCollections, sortCollections } from './lib/library-view.ts'

  type Props = {
    library: Library
    /** The browse id of the collection open in the next column. */
    selected: string | null
    onSelect: (collection: Collection) => void
  }

  let { library, selected, onSelect }: Props = $props()

  const SHELVES = {
    playlist: { label: 'Playlists', plural: 'playlists', list: 'playlists' },
    artist: { label: 'Artists', plural: 'artists', list: 'artists' },
    album: { label: 'Albums', plural: 'albums', list: 'albums' },
  } as const satisfies Record<CollectionKind, { label: string; plural: string; list: keyof Library }>
  const KINDS: readonly CollectionKind[] = ['playlist', 'artist', 'album']

  const STATUS_TEXT = {
    loading: 'Loading your library…',
    'signed-out': 'Sign in to YouTube Music in Pear to see your library.',
    unavailable: 'Your library is out of reach. Quit Pear, then press the Wall key.',
  } as const

  let kind = $state<CollectionKind>('playlist')
  let order = $state<SortOrder>('a-z')
  let query = $state('')

  const shelf = $derived(SHELVES[kind])
  const items = $derived(library[shelf.list])
  const shown = $derived(sortCollections(filterCollections(items, query), order))

  const note = $derived(
    library.status !== 'ready' && items.length === 0
      ? STATUS_TEXT[library.status]
      : items.length === 0
        ? `You have no ${shelf.plural} saved yet.`
        : shown.length === 0
          ? `No ${shelf.plural} match “${query.trim()}”.`
          : null,
  )
</script>

<section class="library" aria-labelledby="library-heading">
  <h2 id="library-heading" class="visually-hidden">Library</h2>

  <header>
    <div class="switch" role="group" aria-label="Show in the library">
      {#each KINDS as each (each)}
        <button aria-pressed={kind === each} onclick={() => (kind = each)}>{SHELVES[each].label}</button>
      {/each}
    </div>
    {#if items.length > 0}
      <span class="count numeric" aria-label={`${items.length} ${shelf.plural}`}>{items.length}</span>
    {/if}
  </header>

  <div class="tools">
    <label class="search">
      <Search size={18} aria-hidden="true" />
      <span class="visually-hidden">{`Search your ${shelf.plural}`}</span>
      <input
        type="search"
        bind:value={query}
        placeholder={`Search ${shelf.plural}`}
        autocomplete="off"
        onkeydown={(event) => event.key === 'Escape' && (query = '')}
      />
    </label>
    <label class="sort">
      {#if order === 'a-z'}
        <ArrowDownAZ size={18} aria-hidden="true" />
      {:else}
        <ArrowDownZA size={18} aria-hidden="true" />
      {/if}
      <span class="visually-hidden">Sort</span>
      <select bind:value={order}>
        <option value="a-z">A to Z</option>
        <option value="z-a">Z to A</option>
      </select>
    </label>
  </div>

  {#if note !== null}
    <p class="note" role="status">{note}</p>
  {:else}
    <ul aria-label={shelf.label}>
      {#each shown as collection (collection.browseId)}
        <li>
          <button
            class:selected={collection.browseId === selected}
            aria-current={collection.browseId === selected ? 'true' : undefined}
            onclick={() => onSelect(collection)}
          >
            <span class="art"><CollectionArt {collection} /></span>
            <span class="text">
              <span class="title">{collection.title}</span>
              <span class="subtitle">{collection.subtitle}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .library {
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
    padding: var(--space-5) var(--space-5) var(--space-3);
  }

  .switch {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: 22px;
    background: var(--surface);
    border: 1px solid var(--line);
  }

  .switch button {
    padding: var(--space-2) var(--space-4);
    border-radius: 18px;
    font-weight: 550;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  .switch button:hover {
    color: var(--ink);
  }

  .switch button[aria-pressed='true'] {
    background: var(--surface-raised);
    color: var(--ink);
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.35);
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
    gap: var(--space-2);
    margin: 0 var(--space-3) var(--space-3);
  }

  .search,
  .sort {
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
    flex: 1;
    min-width: 0;
    gap: var(--space-3);
    padding: 0 var(--space-4);
  }

  .sort {
    position: relative;
    padding-left: var(--space-4);
  }

  .search:focus-within,
  .sort:focus-within {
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

  li button {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    width: 100%;
    padding: var(--space-2);
    border-radius: var(--radius);
    text-align: left;
    transition: background-color 160ms var(--ease-out);
  }

  li button:hover {
    background: var(--surface);
  }

  li button.selected {
    background: var(--surface-raised);
  }

  .selected .title {
    color: var(--accent);
  }

  .art {
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 6px;
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .title,
  .subtitle {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .title {
    font-weight: 550;
  }

  .subtitle {
    font-size: 0.875rem;
    color: var(--ink-muted);
  }
</style>
