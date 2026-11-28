<script lang="ts">
  import type { Collection } from '@better-youtube-music/contracts'
  import CollectionRow from './CollectionRow.svelte'
  import { NO_PINS_TEXT } from './lib/library-view.ts'

  type Props = {
    pins: readonly Collection[]
    /** The browse id of the collection open in Contents. */
    selected: string | null
    onSelect: (collection: Collection) => void
  }

  let { pins, selected, onSelect }: Props = $props()
</script>

{#if pins.length === 0}
  <p class="note" role="status">{`${NO_PINS_TEXT}`}</p>
{:else}
  <ul aria-label="Pinned">
    {#each pins as collection (collection.browseId)}
      <CollectionRow {collection} selected={collection.browseId === selected} {onSelect} />
    {/each}
  </ul>
{/if}

<style>
  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
    color: var(--ink-muted);
  }

  ul {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }
</style>
