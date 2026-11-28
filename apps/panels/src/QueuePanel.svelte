<script lang="ts">
  import AudioLines from '@lucide/svelte/icons/audio-lines'
  import X from '@lucide/svelte/icons/x'
  import type { Command, Queue } from '@music-wall/contracts'

  let { queue, onCommand }: { queue: Queue; onCommand: (command: Command) => void } = $props()

  let list = $state<HTMLOListElement>()
  /** What has played is behind us: the list starts at the current song. */
  const upcoming = $derived(queue.items.slice(Math.max(0, queue.items.findIndex((item) => item.isCurrent))))
  const countText = $derived(`${upcoming.length} ${upcoming.length === 1 ? 'song' : 'songs'}`)
  const currentIndex = $derived(queue.items.find((item) => item.isCurrent)?.index ?? null)

  $effect(() => {
    if (currentIndex === null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list
      ?.querySelector(`[data-index="${currentIndex}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  })
</script>

<section class="queue" aria-labelledby="queue-heading">
  <header>
    <h1 id="queue-heading">Up next</h1>
    <span class="count numeric">{countText}</span>
  </header>

  {#if upcoming.length === 0}
    <p class="empty">The queue is empty. Play something in YouTube Music to fill it.</p>
  {:else}
    <ol bind:this={list}>
      {#each upcoming as item (`${item.index}:${item.videoId}`)}
        <li data-index={item.index} class:current={item.isCurrent} aria-current={item.isCurrent ? 'true' : undefined}>
          <button
            class="play"
            onclick={() => onCommand({ type: 'play-queue-item', index: item.index })}
            aria-label={`Play ${item.title} by ${item.artist}`}
          >
            <span class="thumb">
              {#if item.thumbnailUrl !== null}
                <img src={item.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {/if}
              {#if item.isCurrent}
                <span class="playing"><AudioLines size={20} aria-hidden="true" /></span>
              {/if}
            </span>
            <span class="text">
              <span class="title">{item.title}</span>
              <span class="artist">{item.artist}</span>
            </span>
            <span class="duration numeric">{item.durationText}</span>
          </button>
          <button
            class="remove"
            onclick={() => onCommand({ type: 'remove-queue-item', index: item.index })}
            aria-label={`Remove ${item.title} from the queue`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  .queue {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: var(--space-5) var(--space-5) var(--space-3);
  }

  h1 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .count,
  .empty {
    color: var(--ink-muted);
  }

  .empty {
    margin: 0;
    padding: var(--space-3) var(--space-5);
  }

  ol {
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

  li.current {
    background: var(--surface-raised);
  }

  .play {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 80px 1fr auto;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    padding-right: 44px;
    text-align: left;
  }

  .thumb {
    position: relative;
    width: 80px;
    aspect-ratio: 16 / 9;
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface-raised);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .playing {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--accent);
    background: rgb(14 13 12 / 0.6);
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .title,
  .artist {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .title {
    font-weight: 550;
  }

  .current .title {
    color: var(--accent);
  }

  .artist,
  .duration {
    color: var(--ink-muted);
    font-size: 0.875rem;
  }

  .remove {
    position: absolute;
    right: var(--space-2);
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    color: var(--ink-muted);
    opacity: 0;
    transition: opacity 160ms var(--ease-out);
  }

  li:hover .remove,
  li:focus-within .remove {
    opacity: 1;
  }

  .remove:hover {
    color: var(--ink);
    background: var(--line);
  }
</style>
