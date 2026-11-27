<script lang="ts">
  import ListEnd from '@lucide/svelte/icons/list-end'
  import ListPlus from '@lucide/svelte/icons/list-plus'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import Search from '@lucide/svelte/icons/search'
  import X from '@lucide/svelte/icons/x'
  import type { Command, SearchResult } from '@music-wall/contracts'
  import type { search as searchBridge } from './lib/bridge-api.ts'

  type Props = { search: typeof searchBridge; onCommand: (command: Command) => void }

  let { search, onCommand }: Props = $props()

  type View =
    | { kind: 'idle' }
    | { kind: 'searching'; query: string }
    | { kind: 'results'; query: string; results: SearchResult[] }
    | { kind: 'failed'; error: string }

  let query = $state('')
  let view = $state<View>({ kind: 'idle' })
  let input = $state<HTMLInputElement>()

  const submit = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    const asked = query.trim()
    if (asked === '') return
    view = { kind: 'searching', query: asked }
    const result = await search(asked)
    view = result.ok ? { kind: 'results', query: asked, results: result.value } : { kind: 'failed', error: result.error }
  }

  const close = (): void => {
    view = { kind: 'idle' }
    query = ''
    input?.focus()
  }

  const enqueue = (result: SearchResult, position: 'next' | 'end'): void => {
    onCommand({ type: 'enqueue', videoId: result.videoId, position })
  }

  const KIND_LABEL = { song: 'Song', video: 'Video' } as const
  const formatted = (result: SearchResult): string =>
    [result.artist, KIND_LABEL[result.kind], result.durationText].filter((part) => part !== null && part !== '').join(' · ')
</script>

<div class="search" class:open={view.kind !== 'idle'}>
  <form role="search" onsubmit={submit}>
    <label class="field">
      <Search size={20} aria-hidden="true" />
      <span class="visually-hidden">Search YouTube Music</span>
      <input
        bind:this={input}
        bind:value={query}
        type="search"
        placeholder="Search songs and videos"
        autocomplete="off"
        onkeydown={(event) => event.key === 'Escape' && close()}
      />
    </label>
    {#if view.kind !== 'idle'}
      <button type="button" class="close" aria-label="Close search" onclick={close}>
        <X size={20} aria-hidden="true" />
      </button>
    {/if}
  </form>

  {#if view.kind === 'searching'}
    <p class="note" role="status"><LoaderCircle class="spin" size={18} aria-hidden="true" /> <span>{`Searching for “${view.query}”…`}</span></p>
  {:else if view.kind === 'failed'}
    <p class="note error" role="alert">{view.error}</p>
  {:else if view.kind === 'results' && view.results.length === 0}
    <p class="note" role="status">{`No songs or videos found for “${view.query}”.`}</p>
  {:else if view.kind === 'results'}
    <ul class="results" aria-label={`Results for ${view.query}`}>
      {#each view.results as result (result.videoId)}
        <li>
          <span class="thumb">
            {#if result.thumbnailUrl !== null}
              <img src={result.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
            {/if}
          </span>
          <span class="text">
            <span class="title">{result.title}</span>
            <span class="meta">{formatted(result)}</span>
          </span>
          <button class="action" onclick={() => enqueue(result, 'next')} aria-label={`Play ${result.title} next`}>
            <ListPlus size={18} aria-hidden="true" /> Play next
          </button>
          <button class="action" onclick={() => enqueue(result, 'end')} aria-label={`Add ${result.title} to the queue`}>
            <ListEnd size={18} aria-hidden="true" /> Add
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    position: relative;
    z-index: 2;
  }

  form {
    display: flex;
    gap: var(--space-2);
  }

  .field {
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: 0 var(--space-4);
    height: 48px;
    border-radius: 24px;
    background: var(--surface);
    color: var(--ink-muted);
    border: 1px solid var(--line);
  }

  .field:focus-within {
    border-color: var(--accent);
  }

  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    font-size: 1rem;
    color: var(--ink);
    background: none;
    border: 0;
    outline: none;
  }

  input::-webkit-search-cancel-button {
    appearance: none;
  }

  input::placeholder {
    color: var(--ink-muted);
  }

  .close {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--surface);
  }

  .note,
  .results {
    position: absolute;
    top: calc(100% + var(--space-2));
    inset-inline: 0;
    margin: 0;
    background: var(--surface-raised);
    border-radius: var(--radius);
    box-shadow: 0 18px 40px rgb(0 0 0 / 0.55);
  }

  .note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-4);
    color: var(--ink-muted);
  }

  .note.error {
    color: var(--danger);
  }

  .results {
    max-height: 520px;
    overflow-y: auto;
    padding: var(--space-2);
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 64px 1fr auto auto;
    gap: var(--space-3);
    align-items: center;
    padding: var(--space-2);
    border-radius: 8px;
  }

  li:hover,
  li:focus-within {
    background: var(--line);
  }

  .thumb {
    width: 64px;
    aspect-ratio: 16 / 9;
    border-radius: 4px;
    overflow: hidden;
    background: var(--surface);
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
  .meta {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .title {
    font-weight: 550;
  }

  .meta {
    font-size: 0.875rem;
    color: var(--ink-muted);
  }

  .action {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-2) var(--space-3);
    border-radius: 16px;
    font-size: 0.875rem;
    color: var(--ink);
    background: var(--surface);
  }

  .action:hover {
    background: var(--accent);
    color: var(--accent-ink);
  }

  :global(.spin) {
    animation: spin 900ms linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
</style>
