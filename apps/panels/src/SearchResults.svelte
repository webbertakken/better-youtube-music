<script lang="ts">
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import ListEnd from '@lucide/svelte/icons/list-end'
  import type {
    Collection,
    Command,
    Library,
    Queue,
    SearchResults,
  } from '@better-youtube-music/contracts'
  import Byline from './Byline.svelte'
  import CollectionRow from './CollectionRow.svelte'
  import type { ApiResult } from './lib/bridge-api.ts'
  import {
    type SortOrder,
    filterCollections,
    matchesQuery,
    sortCollections,
  } from './lib/library-view.ts'
  import { upcomingItems } from './lib/queue-view.ts'
  import { hiddenIdsHere } from './lib/hidden-context.ts'

  type Props = {
    query: string
    order: SortOrder
    library: Library
    pins: readonly Collection[]
    queue: Queue
    selected: string | null
    onSelect: (collection: Collection) => void
    onCommand: (command: Command) => void
    search: (query: string) => Promise<ApiResult<SearchResults>>
  }

  let { query, order, library, pins, queue, selected, onSelect, onCommand, search }: Props =
    $props()

  /** Typing settles before YouTube Music is asked; one or two letters find too much to be useful. */
  const SEARCH_DELAY_MS = 300
  const MIN_SEARCH_LENGTH = 2

  const term = $derived(query.trim())
  const saved = $derived([
    {
      label: 'Playlists',
      items: sortCollections(filterCollections(library.playlists, term), order),
    },
    { label: 'Artists', items: sortCollections(filterCollections(library.artists, term), order) },
    { label: 'Albums', items: sortCollections(filterCollections(library.albums, term), order) },
    { label: 'Pinned', items: filterCollections(pins, term) },
  ])
  const queued = $derived(
    upcomingItems(queue).filter((item) => matchesQuery(`${item.title} ${item.artist}`, term)),
  )
  const nothingSaved = $derived(
    queued.length === 0 && saved.every((group) => group.items.length === 0),
  )

  let found = $state<{ term: string; result: ApiResult<SearchResults> } | null>(null)

  /** Each settled term asks YouTube Music once; an answer for an earlier term is dropped. */
  $effect(() => {
    const asked = term
    if (asked.length < MIN_SEARCH_LENGTH) return
    let current = true
    const timer = setTimeout(() => {
      void search(asked).then((result) => {
        if (current) found = { term: asked, result }
        return undefined
      })
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  })

  const hiddenIds = hiddenIdsHere()
  /** YouTube Music's answer without what is hidden from music (panels.md: Hide). */
  const answer = $derived.by(() => {
    const result = found?.term === term ? found.result : null
    if (!result?.ok) return result
    const ids = hiddenIds()
    return {
      ok: true as const,
      value: {
        collections: result.value.collections.filter((each) => !ids.playlists.has(each.browseId)),
        tracks: result.value.tracks.filter((each) => !ids.videos.has(each.videoId)),
      },
    }
  })
</script>

<div class="results">
  {#if nothingSaved}
    <p class="note">{`Nothing saved matches “${term}”.`}</p>
  {/if}

  {#each saved as group (group.label)}
    {#if group.items.length > 0}
      <section aria-label={group.label}>
        <h3><span>{group.label}</span><span class="numeric">{group.items.length}</span></h3>
        <ul>
          {#each group.items as collection (collection.browseId)}
            <CollectionRow {collection} selected={collection.browseId === selected} {onSelect} />
          {/each}
        </ul>
      </section>
    {/if}
  {/each}

  {#if queued.length > 0}
    <section aria-label="Playing">
      <h3><span>Playing</span><span class="numeric">{queued.length}</span></h3>
      <ul>
        {#each queued as item (`${item.index}:${item.videoId}`)}
          <li class="press-row song">
            <button
              class="press"
              aria-label={`Play ${item.title} by ${item.artist}`}
              onclick={() => onCommand({ type: 'play-queue-item', index: item.index })}
            ></button>
            <span class="thumb">
              {#if item.thumbnailUrl !== null}
                <img src={item.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {/if}
            </span>
            <span class="text">
              <span class="title">{`${item.title}`}</span>
              <span class="subtitle"><Byline text={item.artist} links={item.links} /></span>
            </span>
            <span class="duration numeric">{`${item.durationText}`}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section aria-label="YouTube Music">
    <h3>YouTube Music</h3>
    {#if term.length < MIN_SEARCH_LENGTH}
      <p class="note">Type one more letter to search YouTube Music.</p>
    {:else if answer === null}
      <p class="note" role="status">Searching YouTube Music…</p>
    {:else if !answer.ok}
      <p class="note failure" role="status">{answer.error}</p>
    {:else if answer.value.collections.length === 0 && answer.value.tracks.length === 0}
      <p class="note" role="status">{`YouTube Music found nothing for “${term}”.`}</p>
    {:else}
      <ul>
        {#each answer.value.collections as collection (collection.browseId)}
          <CollectionRow {collection} selected={collection.browseId === selected} {onSelect} />
        {/each}
        {#each answer.value.tracks as track (track.videoId)}
          <li class="press-row song with-action">
            <button
              class="press"
              aria-label={`Play ${track.title} by ${track.artist}`}
              onclick={() => onCommand({ type: 'play-song', videoId: track.videoId })}
            ></button>
            <span class="thumb">
              {#if track.thumbnailUrl !== null}
                <img src={track.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {/if}
            </span>
            <span class="text">
              <span class="title">{`${track.title}`}</span>
              <span class="subtitle">
                <Byline
                  text={track.kind === 'video' ? `Video • ${track.artist}` : track.artist}
                  links={track.links}
                />
              </span>
            </span>
            <span class="duration numeric">{track.durationText ?? ''}</span>
            <button
              class="next"
              aria-label={`Play ${track.title} next`}
              onclick={() =>
                onCommand({ type: 'enqueue', videoId: track.videoId, position: 'next' })
              }
            >
              <ListEnd size={18} aria-hidden="true" />
            </button>
            <button
              class="next hide"
              aria-label={`Hide ${track.title}`}
              onclick={() =>
                onCommand({
                  type: 'hide-item',
                  kind: 'video',
                  id: track.videoId,
                  title: track.title,
                })
              }
            >
              <EyeOff size={18} aria-hidden="true" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  /* The groups flow across the layer, a column every 20 rem; a heading stays with its first rows. */
  .results {
    columns: 20rem;
    column-gap: var(--space-5);
    padding: var(--space-2) var(--space-5) var(--space-5);
  }

  section {
    break-inside: avoid-column;
    margin-bottom: var(--space-4);
  }

  h3 {
    break-after: avoid;
  }

  h3 {
    display: flex;
    gap: var(--space-2);
    margin: var(--space-3) var(--space-2) var(--space-2);
    font-size: 0.875rem;
    font-weight: 650;
    color: var(--ink-muted);
  }

  h3 .numeric {
    font-weight: 500;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .note {
    margin: 0;
    padding: var(--space-2);
    color: var(--ink-muted);
  }

  .failure {
    color: var(--danger);
  }

  li {
    position: relative;
  }

  .song {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    border-radius: var(--radius);
    transition: background-color 160ms var(--ease-out);
  }

  .with-action {
    padding-right: 88px;
  }

  .song:hover {
    background: var(--surface);
  }

  .thumb {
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
    flex: 1;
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

  .subtitle,
  .duration {
    font-size: 0.875rem;
    color: var(--ink-muted);
  }

  .next {
    position: absolute;
    top: 50%;
    right: var(--space-2);
    translate: 0 -50%;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    color: var(--ink-muted);
    opacity: 0;
    transition: opacity 160ms var(--ease-out);
  }

  .hide {
    right: calc(var(--space-2) + 40px);
  }

  li:hover .next,
  li:focus-within .next {
    opacity: 1;
  }

  .next:hover {
    color: var(--ink);
    background: var(--line);
  }
</style>
