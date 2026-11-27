<script lang="ts">
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import Repeat from '@lucide/svelte/icons/repeat'
  import Repeat1 from '@lucide/svelte/icons/repeat-1'
  import Shuffle from '@lucide/svelte/icons/shuffle'
  import SkipBack from '@lucide/svelte/icons/skip-back'
  import SkipForward from '@lucide/svelte/icons/skip-forward'
  import ThumbsDown from '@lucide/svelte/icons/thumbs-down'
  import ThumbsUp from '@lucide/svelte/icons/thumbs-up'
  import Volume2 from '@lucide/svelte/icons/volume-2'
  import VolumeX from '@lucide/svelte/icons/volume-x'
  import type { Command, Player, RepeatMode } from '@music-wall/contracts'
  import SearchBox from './SearchBox.svelte'
  import type { search as searchBridge } from './lib/bridge-api.ts'
  import { formatTime } from './lib/format.ts'

  type Props = {
    player: Player
    onCommand: (command: Command) => void
    search: typeof searchBridge
  }

  let { player, onCommand, search }: Props = $props()

  /** While the seek bar is dragged it shows the drag, not Pear's position. */
  let dragSeconds = $state<number | null>(null)
  const shownSeconds = $derived(dragSeconds ?? player.positionSeconds)
  const song = $derived(player.song)

  const REPEAT_LABEL: Record<RepeatMode, string> = { NONE: 'off', ALL: 'all', ONE: 'one' }

  const commitSeek = (event: Event): void => {
    const seconds = Number((event.currentTarget as HTMLInputElement).value)
    dragSeconds = null
    onCommand({ type: 'seek', seconds })
  }
</script>

<section class="controls" aria-label="Now playing">
  <SearchBox {search} {onCommand} />

  <div class="now">
    <div class="artwork">
      {#if song?.artworkUrl}
        <img src={song.artworkUrl} alt="" referrerpolicy="no-referrer" />
      {/if}
    </div>

    <div class="detail">
      <div class="song">
        <h1>{song?.title ?? 'Nothing playing'}</h1>
        <p>{song === null ? 'Pick a song in YouTube Music or search above.' : song.artist}</p>
      </div>

      <div class="seek">
        <input
          type="range"
          min="0"
          max={song?.durationSeconds ?? 0}
          step="1"
          value={shownSeconds}
          disabled={song === null}
          aria-label="Seek"
          aria-valuetext={`${formatTime(shownSeconds)} of ${formatTime(song?.durationSeconds ?? 0)}`}
          oninput={(event) => (dragSeconds = Number(event.currentTarget.value))}
          onchange={commitSeek}
        />
        <div class="times numeric">
          <span>{formatTime(shownSeconds)}</span>
          <span>{formatTime(song?.durationSeconds ?? 0)}</span>
        </div>
      </div>

      <div class="transport">
        <button class="icon" aria-label="Previous" onclick={() => onCommand({ type: 'previous' })}>
          <SkipBack size={28} aria-hidden="true" />
        </button>
        <button class="primary" aria-label={player.isPlaying ? 'Pause' : 'Play'} onclick={() => onCommand({ type: 'toggle-play' })}>
          {#if player.isPlaying}
            <Pause size={32} aria-hidden="true" />
          {:else}
            <Play size={32} aria-hidden="true" />
          {/if}
        </button>
        <button class="icon" aria-label="Next" onclick={() => onCommand({ type: 'next' })}>
          <SkipForward size={28} aria-hidden="true" />
        </button>
      </div>

      <div class="secondary">
        <button class="icon small" aria-label="Shuffle" aria-pressed={player.shuffle} onclick={() => onCommand({ type: 'shuffle' })}>
          <Shuffle size={20} aria-hidden="true" />
        </button>
        <button
          class="icon small"
          aria-label={`Repeat: ${REPEAT_LABEL[player.repeat]}`}
          aria-pressed={player.repeat !== 'NONE'}
          onclick={() => onCommand({ type: 'cycle-repeat' })}
        >
          {#if player.repeat === 'ONE'}
            <Repeat1 size={20} aria-hidden="true" />
          {:else}
            <Repeat size={20} aria-hidden="true" />
          {/if}
        </button>
        <button class="icon small" aria-label="Like" aria-pressed={player.likeState === 'LIKE'} onclick={() => onCommand({ type: 'like' })}>
          <ThumbsUp size={20} aria-hidden="true" />
        </button>
        <button
          class="icon small"
          aria-label="Dislike"
          aria-pressed={player.likeState === 'DISLIKE'}
          onclick={() => onCommand({ type: 'dislike' })}
        >
          <ThumbsDown size={20} aria-hidden="true" />
        </button>

        <div class="volume">
          <button class="icon small" aria-label={player.muted ? 'Unmute' : 'Mute'} onclick={() => onCommand({ type: 'toggle-mute' })}>
            {#if player.muted}
              <VolumeX size={20} aria-hidden="true" />
            {:else}
              <Volume2 size={20} aria-hidden="true" />
            {/if}
          </button>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={player.volume}
            aria-label="Volume"
            onchange={(event) => onCommand({ type: 'volume', volume: Number(event.currentTarget.value) })}
          />
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    height: 100%;
    padding: var(--space-5);
  }

  .now {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: var(--space-6);
    align-items: center;
  }

  .artwork {
    aspect-ratio: 16 / 9;
    border-radius: 14px;
    overflow: hidden;
    background: var(--surface);
    box-shadow: 0 18px 40px rgb(0 0 0 / 0.5);
  }

  .artwork img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    min-width: 0;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.5rem, 2.6vw, 2.25rem);
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.1;
    text-wrap: balance;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .song p {
    margin: var(--space-2) 0 0;
    font-size: 1.125rem;
    color: var(--ink-muted);
  }

  input[type='range'] {
    width: 100%;
    margin: 0;
  }

  .times {
    display: flex;
    justify-content: space-between;
    margin-top: var(--space-1);
    font-size: 0.875rem;
    color: var(--ink-muted);
  }

  .transport,
  .secondary {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    color: var(--ink);
    transition: background-color 160ms var(--ease-out);
  }

  .icon.small {
    width: 40px;
    height: 40px;
    color: var(--ink-muted);
  }

  .icon:hover:not(:disabled) {
    background: var(--surface-raised);
    color: var(--ink);
  }

  .icon[aria-pressed='true'] {
    color: var(--accent);
  }

  .primary {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-ink);
    box-shadow: 0 8px 22px color-mix(in oklab, var(--accent) 30%, transparent);
    transition: transform 160ms var(--ease-out);
  }

  .primary:active {
    transform: scale(0.96);
  }

  .volume {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-2);
    margin-left: auto;
    max-width: 220px;
  }
</style>
