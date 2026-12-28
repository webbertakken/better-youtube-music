<script lang="ts">
  import type { NameLink } from '@better-youtube-music/contracts'
  import { segmentsOf } from './lib/name-segments.ts'
  import { type OpenName, openNameHere } from './lib/open-name.ts'

  /** A line of text whose artist and album names open in Contents (panels.md: Names). */
  let { text, links }: { text: string; links: readonly NameLink[] } = $props()

  const open = openNameHere()
  /** Without an opener the names stay plain words, so a name button always has one. */
  const segments = $derived(segmentsOf(text, open === undefined ? [] : links))
  const press = (name: string, browseId: string): void =>
    (open as OpenName)({ text: name, browseId })
</script>

{#each segments as segment, index (index)}
  {#if segment.browseId === null}
    {`${segment.text}`}
  {:else}
    <button
      class="name"
      aria-label={`Open ${segment.text}`}
      onclick={() => press(segment.text, segment.browseId as string)}
    >
      {`${segment.text}`}
    </button>
  {/if}
{/each}

<style>
  /* Stands over its row's press, reading as the words around it until pointed at. */
  .name {
    position: relative;
    z-index: 1;
    pointer-events: auto;
    display: inline-block;
    max-width: 100%;
    vertical-align: bottom;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    border-radius: 4px;
    text-decoration: underline;
    text-decoration-color: transparent;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    transition:
      color 160ms var(--ease-out),
      text-decoration-color 160ms var(--ease-out);
  }

  .name:hover,
  .name:focus-visible {
    color: var(--ink);
    text-decoration-color: currentColor;
  }
</style>
