<script lang="ts">
  import type { Collection } from '@better-youtube-music/contracts'
  import CollectionArt from './CollectionArt.svelte'

  type Props = { collection: Collection; selected: boolean; onSelect: (collection: Collection) => void }

  let { collection, selected, onSelect }: Props = $props()
</script>

<li>
  <button class:selected aria-current={selected ? 'true' : undefined} onclick={() => onSelect(collection)}>
    <span class="art"><CollectionArt {collection} /></span>
    <span class="text">
      <span class="title">{collection.title}</span>
      <span class="subtitle">{collection.subtitle}</span>
    </span>
  </button>
</li>

<style>
  button {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    width: 100%;
    padding: var(--space-2);
    border-radius: var(--radius);
    text-align: left;
    transition: background-color 160ms var(--ease-out);
  }

  button:hover {
    background: var(--surface);
  }

  button.selected {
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
