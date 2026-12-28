<script lang="ts">
  import type { PearStatus } from '@better-youtube-music/contracts'
  import type { BridgeLink } from './lib/wall-connection.svelte.ts'

  let { link, pear }: { link: BridgeLink; pear: PearStatus } = $props()

  const message = $derived(
    link === 'connecting'
      ? 'Connecting to Better YouTube Music…'
      : link === 'closed'
        ? 'Better YouTube Music is not running.'
        : pear === 'offline'
          ? 'YouTube Music (Pear) is not running.'
          : null,
  )
</script>

{#if message !== null}
  <div class="banner" role="status">
    <span>{message}</span>
    {#if link !== 'connecting'}
      <span class="fix">
        Start it with <code>better-youtube-music restore</code> or the Wall key.
      </span>
    {/if}
  </div>
{/if}

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-3);
    align-items: baseline;
    padding: var(--space-3) var(--space-5);
    background: var(--surface-raised);
    border-bottom: 1px solid var(--line);
  }

  .fix {
    color: var(--ink-muted);
  }

  code {
    font-family: ui-monospace, monospace;
    color: var(--ink);
  }
</style>
