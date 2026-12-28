<script lang="ts">
  import AudioLines from '@lucide/svelte/icons/audio-lines'
  import X from '@lucide/svelte/icons/x'
  import InfinityIcon from '@lucide/svelte/icons/infinity'
  import type { Command, Queue } from '@better-youtube-music/contracts'
  import Byline from './Byline.svelte'
  import Toggle from './Toggle.svelte'
  import { upcomingItems } from './lib/queue-view.ts'

  let { queue, onCommand }: { queue: Queue; onCommand: (command: Command) => void } = $props()

  let list = $state<HTMLOListElement>()
  const upcoming = $derived(upcomingItems(queue))
  const currentIndex = $derived(queue.items.find((item) => item.isCurrent)?.index ?? null)

  $effect(() => {
    if (currentIndex === null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list
      ?.querySelector(`[data-index="${currentIndex}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  })
</script>

{#if upcoming.length === 0 && queue.autoplay.length === 0}
  <p class="empty">The queue is empty. Play something to fill it.</p>
{/if}
{#if upcoming.length > 0 || queue.autoplay.length > 0 || queue.autoplayEnabled !== null}
  <div class="scroller">
    <ol bind:this={list}>
      {#each upcoming as item (`${item.index}:${item.videoId}`)}
        <li
          data-index={item.index}
          class={['press-row', { current: item.isCurrent }]}
          aria-current={item.isCurrent ? 'true' : undefined}
        >
          <button
            class="press"
            onclick={() => onCommand({ type: 'play-queue-item', index: item.index })}
            aria-label={`Play ${item.title} by ${item.artist}`}
          ></button>
          <span class="thumb">
            {#if item.thumbnailUrl !== null}
              <img src={item.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
            {/if}
            {#if item.isCurrent}
              <span class="playing"><AudioLines size={20} aria-hidden="true" /></span>
            {/if}
          </span>
          <span class="text">
            <span class="title">{`${item.title}`}</span>
            <span class="artist"><Byline text={item.artist} links={item.links} /></span>
          </span>
          <span class="duration numeric">{`${item.durationText}`}</span>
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
    {#if queue.autoplayEnabled !== null}
      <!-- YouTube Music's own Auto-play: off, its rows step aside. -->
      <div class="autoplay-switch">
        <Toggle
          label="Autoplay"
          description={
            queue.autoplayEnabled
              ? 'Similar songs play once the queue ends.'
              : 'Off: playback stops when the queue ends.'
          }
          checked={queue.autoplayEnabled}
          onToggle={(enabled) => onCommand({ type: 'set-autoplay', enabled })}
        />
      </div>
    {:else if queue.autoplay.length > 0}
      <h3 class="autoplay-heading"><InfinityIcon size={16} aria-hidden="true" /> Autoplay</h3>
    {/if}
    {#if queue.autoplayEnabled !== false && queue.autoplay.length > 0}
      <ol class="autoplay" aria-label="Autoplay">
        {#each queue.autoplay as item (item.videoId)}
          <li>
            <span class="row">
              <span class="thumb">
                {#if item.thumbnailUrl !== null}
                  <img src={item.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
                {/if}
              </span>
              <span class="text">
                <span class="title">{`${item.title}`}</span>
                <span class="artist"><Byline text={item.artist} links={item.links} /></span>
              </span>
              <span class="duration numeric">{`${item.durationText}`}</span>
            </span>
          </li>
        {/each}
      </ol>
    {/if}
  </div>
{/if}

<style>
  .empty {
    color: var(--ink-muted);
  }

  .empty {
    margin: 0;
    padding: var(--space-3) var(--space-5);
  }

  .scroller {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 var(--space-3) var(--space-5);
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .autoplay-heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: var(--space-5) var(--space-2) var(--space-2);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ink-muted);
  }

  .autoplay-switch {
    margin: var(--space-5) var(--space-2) var(--space-2);
  }

  .autoplay li:hover {
    background: none;
  }

  .autoplay .row {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 80px 1fr auto;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    padding-right: 44px;
    opacity: 0.8;
  }

  li {
    position: relative;
    display: grid;
    grid-template-columns: 80px 1fr auto;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    padding-right: 44px;
    border-radius: var(--radius);
    transition: background-color 160ms var(--ease-out);
  }

  .autoplay li {
    display: flex;
    padding: 0;
  }

  li:hover,
  li:focus-within {
    background: var(--surface);
  }

  li.current {
    background: var(--surface-raised);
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
    inset-block: 0;
    right: var(--space-2);
    margin-block: auto;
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
