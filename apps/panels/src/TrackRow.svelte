<script lang="ts">
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import type { Track } from '@better-youtube-music/contracts'
  import Byline from './Byline.svelte'

  type Props = {
    track: Track
    /** Shown in place of the artwork when the track has none (an album's rows). */
    position: number
    onPlay: () => void
    /** Hides it from music (panels.md: Hide from music). */
    onHide: () => void
  }

  let { track, position, onPlay, onHide }: Props = $props()
</script>

<li class="press-row">
  <button class="press" aria-label={`Play ${track.title} by ${track.subtitle}`} onclick={onPlay}></button>
  {#if track.thumbnailUrl !== null}
    <span class="thumb">
      <img src={track.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
    </span>
  {:else}
    <span class="thumb position numeric" aria-hidden="true">{`${position}`}</span>
  {/if}
  <span class="text">
    <span class="title">{`${track.title}`}</span>
    <span class="subtitle"><Byline text={track.subtitle} links={track.links} /></span>
  </span>
  <span class="duration numeric">{`${track.durationText}`}</span>
  <button class="hide" aria-label={`Hide ${track.title} from music`} onclick={onHide}>
    <EyeOff size={18} aria-hidden="true" />
  </button>
</li>

<style>
  li {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    padding: var(--space-2);
    padding-right: 44px;
    border-radius: var(--radius);
    transition: background-color 160ms var(--ease-out);
  }

  li:hover {
    background: var(--surface);
  }

  .thumb {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface-raised);
  }

  .position {
    display: grid;
    place-items: center;
    background: none;
    color: var(--ink-muted);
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

  .duration {
    flex: none;
  }



  /* As the queue's remove button: shown on hover or focus. */
  .hide {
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

  li:hover .hide,
  li:focus-within .hide {
    opacity: 1;
  }

  .hide:hover {
    color: var(--ink);
    background: var(--line);
  }
</style>
