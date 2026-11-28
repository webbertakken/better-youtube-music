<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin'
  import Play from '@lucide/svelte/icons/play'
  import X from '@lucide/svelte/icons/x'
  import type {
    Collection,
    CollectionContents,
    Command,
    Song,
    SongAbout,
  } from '@better-youtube-music/contracts'
  import CollectionArt from './CollectionArt.svelte'
  import NowPlaying from './NowPlaying.svelte'
  import { type ApiResult, fetchCollection, fetchNowPlaying } from './lib/bridge-api.ts'

  type Props = {
    /** The collection picked in the library list; null until one is. */
    selected: Collection | null
    pinned: boolean
    /** What Pear plays now: told about while nothing is picked. */
    song: Song | null
    /** Where the song is and whether it plays: the lyrics sing along. */
    positionSeconds?: number
    isPlaying?: boolean
    onCommand: (command: Command) => void
    /** Closes the picked collection, so what plays now shows again. */
    onClose: () => void
    load?: (browseId: string) => Promise<ApiResult<CollectionContents>>
    loadNowPlaying?: (videoId: string) => Promise<ApiResult<SongAbout>>
  }

  let {
    selected,
    pinned,
    song,
    positionSeconds = 0,
    isPlaying = false,
    onCommand,
    onClose,
    load = fetchCollection,
    loadNowPlaying = fetchNowPlaying,
  }: Props = $props()

  let loaded = $state<{ browseId: string; result: ApiResult<CollectionContents> } | null>(null)

  /** Each pick reads its contents; an answer for an earlier pick is dropped. */
  $effect(() => {
    if (selected === null) return
    const { browseId } = selected
    let current = true
    void load(browseId).then((result) => {
      if (current) loaded = { browseId, result }
      return undefined
    })
    return () => {
      current = false
    }
  })

  const result = $derived(
    selected !== null && loaded?.browseId === selected.browseId ? loaded.result : null,
  )
</script>

<section class="collection" aria-labelledby="collection-heading">
  {#if selected === null}
    <NowPlaying {song} {positionSeconds} {isPlaying} {onCommand} load={loadNowPlaying} />
  {:else}
    <header>
      <button class="close" aria-label={`Close ${selected.title}`} onclick={onClose}>
        <X size={20} aria-hidden="true" />
      </button>
      <span class="art"><CollectionArt collection={selected} size={40} /></span>
      <div class="about">
        <h2 id="collection-heading">{selected.title}</h2>
        <p class="subtitle">{selected.subtitle}</p>
        {#if result?.ok && !selected.subtitle.includes(result.value.summary)}
          <p class="count numeric">{result.value.summary}</p>
        {/if}
        <div class="actions">
          <button
            class="primary"
            aria-label={`Play ${selected.title}`}
            onclick={() => onCommand({ type: 'play-collection', browseId: selected.browseId })}
          >
            <Play size={18} aria-hidden="true" />
            Play
          </button>
          <button
            class="pin"
            class:on={pinned}
            aria-pressed={pinned}
            aria-label={`Pin ${selected.title}`}
            onclick={() =>
              onCommand({
                type: pinned ? 'unpin-collection' : 'pin-collection',
                browseId: selected.browseId,
              })}
          >
            <Pin size={18} aria-hidden="true" />
            {pinned ? 'Pinned' : 'Pin'}
          </button>
        </div>
      </div>
    </header>

    {#if result === null}
      <p class="note" role="status">{`Opening ${selected.title}…`}</p>
    {:else if !result.ok}
      <p class="note failure" role="status">{result.error}</p>
    {:else if result.value.tracks.length === 0}
      <p class="note" role="status">{`Nothing in ${selected.title} can be played.`}</p>
    {:else}
      <ol aria-label={`Songs in ${selected.title}`}>
        {#each result.value.tracks as track, position (`${position}:${track.videoId}`)}
          <li>
            <button
              aria-label={`Play ${track.title} by ${track.subtitle}`}
              onclick={() =>
                onCommand({ type: 'play-track', browseId: selected.browseId, videoId: track.videoId })}
            >
              {#if track.thumbnailUrl !== null}
                <span class="thumb">
                  <img src={track.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
                </span>
              {:else}
                <span class="thumb position numeric" aria-hidden="true">{position + 1}</span>
              {/if}
              <span class="text">
                <span class="title">{track.title}</span>
                <span class="subtitle">{track.subtitle}</span>
              </span>
              <span class="duration numeric">{track.durationText}</span>
            </button>
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
</section>

<style>
  .collection {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }


  .close {
    position: absolute;
    top: var(--space-4);
    right: var(--space-4);
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  .close:hover {
    color: var(--ink);
    background: var(--surface-raised);
  }

  header {
    position: relative;
    display: flex;
    gap: var(--space-5);
    align-items: flex-end;
    /* Room on the right for the close button. */
    padding: var(--space-5) calc(var(--space-5) + 40px) var(--space-4) var(--space-5);
  }

  .art {
    flex: none;
    width: 128px;
    height: 128px;
    border-radius: var(--radius);
    box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
  }

  .about {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  h2 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
    letter-spacing: -0.01em;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  p {
    margin: 0;
  }

  .subtitle,
  .count,
  .note,
  .duration {
    color: var(--ink-muted);
  }

  .about .subtitle,
  .count {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .note {
    padding: var(--space-3) var(--space-5);
  }

  /* Level with the first line of the columns beside it. */

  .failure {
    color: var(--danger);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .primary,
  .pin {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: 40px;
    padding: 0 var(--space-4);
    border-radius: 20px;
    font-weight: 650;
    transition:
      transform 160ms var(--ease-out),
      background-color 160ms var(--ease-out);
  }

  .primary {
    background: var(--accent);
    color: var(--accent-ink);
    box-shadow: 0 6px 18px color-mix(in oklab, var(--accent) 28%, transparent);
  }

  .pin {
    border: 1px solid var(--line);
    color: var(--ink);
  }

  .pin:hover {
    background: var(--surface);
  }

  .pin.on {
    color: var(--accent);
    border-color: color-mix(in oklab, var(--accent) 45%, var(--line));
  }

  .primary:active,
  .pin:active {
    transform: scale(0.97);
  }

  ol {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }

  li button {
    display: flex;
    gap: var(--space-4);
    align-items: center;
    width: 100%;
    padding: var(--space-2);
    border-radius: var(--radius);
    text-align: left;
    transition: background-color 160ms var(--ease-out);
  }

  li button:hover {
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

  .text .title,
  .text .subtitle {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .text .title {
    font-weight: 550;
  }

  .text .subtitle {
    font-size: 0.875rem;
  }

  .duration {
    flex: none;
    font-size: 0.875rem;
  }
</style>
