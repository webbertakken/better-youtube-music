<script lang="ts">
  import Cog from '@lucide/svelte/icons/cog'
  import MicVocal from '@lucide/svelte/icons/mic-vocal'
  import Search from '@lucide/svelte/icons/search'
  import X from '@lucide/svelte/icons/x'

  type Props = {
    /** What the search field holds. */
    query: string
    /** Typing or focusing asks for the results; Escape closes them, keeping the query. */
    onOpenResults: () => void
    onCloseResults: () => void
    /** Whether Settings stands in the Contents column. */
    settingsOpen: boolean
    onSettings: () => void
    /** Whether the song's words show; null while nothing plays (the toggle is disabled). */
    lyricsShown: boolean | null
    onLyrics: () => void
    /** What the close button closes ("Close Oceanborn", "Close lyrics"); null shows none. */
    closeLabel: string | null
    onClose: () => void
  }

  let {
    query = $bindable(),
    onOpenResults,
    onCloseResults,
    settingsOpen,
    onSettings,
    lyricsShown,
    onLyrics,
    closeLabel,
    onClose,
  }: Props = $props()

  let cog = $state<HTMLButtonElement>()
  let wasOpen = false
  /** Closing Settings hands focus back to the cog that opened it. */
  $effect(() => {
    if (wasOpen && !settingsOpen) cog?.focus()
    wasOpen = settingsOpen
  })
</script>

<!-- The Contents column's header line: search everything, Lyrics, Settings, and closing what is open. -->
<header class="bar">
  <label class="search">
    <Search size={18} aria-hidden="true" />
    <span class="visually-hidden">Search your library, pins, the queue and YouTube Music</span>
    <input
      type="search"
      bind:value={query}
      placeholder="Search everything"
      autocomplete="off"
      onfocus={onOpenResults}
      oninput={onOpenResults}
      onkeydown={(event) => event.key === 'Escape' && onCloseResults()}
    />
  </label>
  <button
    class="lyrics"
    aria-pressed={lyricsShown === true}
    disabled={lyricsShown === null}
    onclick={onLyrics}
  >
    <MicVocal size={18} aria-hidden="true" />
    Lyrics
  </button>
  <button
    class="round cog"
    aria-label="Settings"
    aria-expanded={settingsOpen}
    bind:this={cog}
    onclick={onSettings}
  >
    <Cog size={20} aria-hidden="true" />
  </button>
  <!-- The close button's place is kept while there is nothing to close: nothing in the line shifts. -->
  {#if closeLabel !== null}
    <button class="round" aria-label={closeLabel} onclick={onClose}>
      <X size={20} aria-hidden="true" />
    </button>
  {:else}
    <span class="close-place" aria-hidden="true"></span>
  {/if}
</header>

<style>
  /* As tall as Browse's header line, so every column's header ends on one line. */
  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--header-row);
    padding: var(--space-5) var(--space-5) var(--space-3);
    box-sizing: content-box;
  }

  .search {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    height: 44px;
    padding: 0 var(--space-4);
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

  .lyrics {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 40px;
    padding: 0 var(--space-4);
    border-radius: 20px;
    border: 1px solid var(--line);
    font-weight: 600;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  .lyrics:not(:disabled):hover,
  .lyrics[aria-pressed='true'] {
    color: var(--ink);
    background: var(--surface-raised);
  }

  .lyrics[aria-pressed='true'] {
    border-color: var(--accent);
  }

  .lyrics:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .round {
    flex: none;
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

  /* As wide as the close button it stands in for. */
  .close-place {
    flex: none;
    width: 40px;
    height: 40px;
  }

  .round:hover,
  .cog[aria-expanded='true'] {
    color: var(--ink);
    background: var(--surface-raised);
  }

  @media (prefers-reduced-motion: reduce) {
    .lyrics,
    .round {
      transition: none;
    }
  }
</style>
