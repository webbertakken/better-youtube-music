<script lang="ts">
  import type { Snippet } from 'svelte'

  type Props = {
    /** The column's heading: "Pinned" or "Playing". */
    title: string
    count: number
    /** What the count is, for a screen reader: "3 pinned". */
    countLabel: string
    children: Snippet
  }

  let { title, count, countLabel, children }: Props = $props()

  const id = $derived(`${title.toLowerCase()}-heading`)
</script>

<!-- A wide Panel's own column for what Browse otherwise holds behind its switch. -->
<section class="side" aria-labelledby={id}>
  <header>
    <h2 {id}>{`${title}`}</h2>
    {#if count > 0}
      <span class="count numeric" aria-label={countLabel}>{`${count}`}</span>
    {/if}
  </header>
  {@render children()}
</section>

<style>
  .side {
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
    padding: var(--space-5) var(--space-5) var(--space-3);
    box-sizing: content-box;
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 650;
  }

  .count {
    color: var(--ink-muted);
  }
</style>
