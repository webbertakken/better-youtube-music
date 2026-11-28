<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin'
  import Search from '@lucide/svelte/icons/search'
  import type { Command, Library, Playlist } from '@music-wall/contracts'
  import { filterPlaylists } from './lib/filter.ts'

  type Props = { library: Library; pins: readonly Playlist[]; onCommand: (command: Command) => void }

  let { library, pins, onCommand }: Props = $props()

  let query = $state('')
  const shown = $derived(filterPlaylists(library.playlists, query))
  const pinned = $derived(new Set(pins.map((each) => each.playlistId)))
  const countText = $derived(`${library.playlists.length}`)

  const STATUS_TEXT = {
    loading: 'Loading your playlists…',
    'signed-out': 'Sign in to YouTube Music in Pear to see your playlists.',
    unavailable: 'Your playlists are out of reach. Quit Pear, then press the Wall key.',
  } as const

  const note = $derived(
    library.status !== 'ready' && library.playlists.length === 0
      ? STATUS_TEXT[library.status]
      : library.playlists.length === 0
        ? 'Your library has no playlists yet.'
        : shown.length === 0
          ? `No playlists match “${query.trim()}”.`
          : null,
  )
</script>

<section class="column" aria-labelledby="playlists-heading">
  <header>
    <h2 id="playlists-heading">Playlists</h2>
    {#if library.playlists.length > 0}
      <span class="count numeric">{countText}</span>
    {/if}
  </header>

  <label class="search">
    <Search size={18} aria-hidden="true" />
    <span class="visually-hidden">Search your playlists</span>
    <input
      type="search"
      bind:value={query}
      placeholder="Search playlists"
      autocomplete="off"
      onkeydown={(event) => event.key === 'Escape' && (query = '')}
    />
  </label>

  {#if note !== null}
    <p class="note" role="status">{note}</p>
  {:else}
    <ul>
      {#each shown as playlist (playlist.playlistId)}
        <li>
          <button
            class="play"
            onclick={() => onCommand({ type: 'play-playlist', playlistId: playlist.playlistId })}
            aria-label={`Play ${playlist.title}`}
          >
            <span class="art">
              {#if playlist.thumbnailUrl !== null}
                <img src={playlist.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {/if}
            </span>
            <span class="text">
              <span class="title">{playlist.title}</span>
              <span class="subtitle">{playlist.subtitle}</span>
            </span>
          </button>
          <button
            class="pin"
            class:on={pinned.has(playlist.playlistId)}
            aria-pressed={pinned.has(playlist.playlistId)}
            aria-label={`Pin ${playlist.title}`}
            onclick={() =>
              onCommand({
                type: pinned.has(playlist.playlistId) ? 'unpin-playlist' : 'pin-playlist',
                playlistId: playlist.playlistId,
              })}
          >
            <Pin size={18} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .column {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: var(--space-5) var(--space-5) var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .count,
  .note {
    color: var(--ink-muted);
  }

  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
  }

  .search {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin: 0 var(--space-3) var(--space-3);
    padding: 0 var(--space-4);
    height: 44px;
    border-radius: 22px;
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--ink-muted);
  }

  .search:focus-within {
    border-color: var(--accent);
  }

  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: var(--ink);
    background: none;
    border: 0;
    outline: none;
  }

  input::placeholder {
    color: var(--ink-muted);
  }

  input::-webkit-search-cancel-button {
    appearance: none;
  }

  ul {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }

  li {
    position: relative;
    display: flex;
    align-items: center;
    border-radius: var(--radius);
    transition: background-color 160ms var(--ease-out);
  }

  li:hover,
  li:focus-within {
    background: var(--surface);
  }

  .play {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    padding-right: 48px;
    text-align: left;
  }

  .art {
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface-raised);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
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

  .pin {
    position: absolute;
    right: var(--space-2);
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    color: var(--ink-muted);
    opacity: 0;
    transition: opacity 160ms var(--ease-out);
  }

  .pin.on {
    color: var(--accent);
    opacity: 1;
  }

  li:hover .pin,
  li:focus-within .pin {
    opacity: 1;
  }

  .pin:hover {
    background: var(--line);
  }
</style>
