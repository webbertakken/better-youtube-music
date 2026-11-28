<script lang="ts">
  import ListMusic from '@lucide/svelte/icons/list-music'
  import PinOff from '@lucide/svelte/icons/pin-off'
  import type { Command, Playlist } from '@music-wall/contracts'

  let { pins, onCommand }: { pins: readonly Playlist[]; onCommand: (command: Command) => void } = $props()
</script>

<section class="column" aria-labelledby="pinned-heading">
  <header>
    <h2 id="pinned-heading">Pinned</h2>
  </header>

  {#if pins.length === 0}
    <p class="note">Pin a playlist with its pin button to keep it here.</p>
  {:else}
    <ul>
      {#each pins as playlist (playlist.playlistId)}
        <li>
          <button
            class="tile"
            onclick={() => onCommand({ type: 'play-playlist', playlistId: playlist.playlistId })}
            aria-label={`Play ${playlist.title}`}
          >
            <span class="art">
              {#if playlist.thumbnailUrl !== null}
                <img src={playlist.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {:else}
                <ListMusic size={40} aria-hidden="true" />
              {/if}
            </span>
            <span class="title">{playlist.title}</span>
          </button>
          <button
            class="unpin"
            aria-label={`Unpin ${playlist.title}`}
            onclick={() => onCommand({ type: 'unpin-playlist', playlistId: playlist.playlistId })}
          >
            <PinOff size={16} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .column {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  header {
    padding: var(--space-5) var(--space-5) var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
    color: var(--ink-muted);
  }

  ul {
    flex: 1;
    overflow-y: auto;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    align-content: start;
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-2) var(--space-5) var(--space-5);
    list-style: none;
  }

  li {
    position: relative;
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 100%;
    text-align: left;
  }

  .art {
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface-raised);
    color: var(--ink-muted);
    box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
    transition: transform 200ms var(--ease-out);
  }

  .tile:hover .art {
    transform: translateY(-2px);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .title {
    font-weight: 550;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .unpin {
    position: absolute;
    top: var(--space-2);
    right: var(--space-2);
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgb(14 13 12 / 0.75);
    color: var(--ink);
    opacity: 0;
    transition: opacity 160ms var(--ease-out);
  }

  li:hover .unpin,
  li:focus-within .unpin {
    opacity: 1;
  }
</style>
