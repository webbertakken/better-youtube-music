<script lang="ts">
  import MicVocal from '@lucide/svelte/icons/mic-vocal'
  import X from '@lucide/svelte/icons/x'
  import type { Command, Lyrics, Song, SongAbout } from '@better-youtube-music/contracts'
  import LyricsView from './LyricsView.svelte'
  import Story from './Story.svelte'
  import { type ApiResult, fetchLyrics, fetchNowPlaying } from './lib/bridge-api.ts'

  type Props = {
    /** What Pear plays now; null when nothing is. */
    song: Song | null
    /** Where the song is and whether it plays: the lyrics sing along. */
    positionSeconds?: number
    isPlaying?: boolean
    onCommand: (command: Command) => void
    load?: (videoId: string) => Promise<ApiResult<SongAbout>>
    loadLyrics?: (videoId: string) => Promise<ApiResult<Lyrics | null>>
  }

  let {
    song,
    positionSeconds = 0,
    isPlaying = false,
    onCommand,
    load = fetchNowPlaying,
    loadLyrics = fetchLyrics,
  }: Props = $props()

  /** Lyrics or info; lyrics stay shown as songs change. */
  let showLyrics = $state(false)

  let loaded = $state<{ videoId: string; result: ApiResult<SongAbout> } | null>(null)
  const videoId = $derived(song?.videoId ?? null)

  /** Each song is read once it plays; an answer for an earlier song is dropped. */
  $effect(() => {
    if (videoId === null) return
    const asked = videoId
    let current = true
    void load(asked).then((result) => {
      if (current) loaded = { videoId: asked, result }
      return undefined
    })
    return () => {
      current = false
    }
  })

  const result = $derived(loaded !== null && loaded.videoId === videoId ? loaded.result : null)
  const about = $derived(result?.ok ? result.value : null)

  const artworkUrl = $derived(about?.artworkUrl ?? song?.artworkUrl ?? null)
  const albumLine = $derived(
    about === null
      ? null
      : about.album === null
        ? about.year
        : [about.album.kind, about.album.title, about.year].filter((part) => part !== null && part !== '').join(' · '),
  )
  const videoLine = $derived(
    about?.kind === 'video' ? ['Video', about.stats].filter((part) => part !== null).join(' · ') : null,
  )
  const songStory = $derived(about?.story ?? null)
  /** The album's story stands in only when the song has none of its own. */
  const albumStory = $derived(songStory === null ? (about?.album?.description ?? null) : null)
  const artistStory = $derived(about?.artist?.description ?? null)
</script>

<h2 id="collection-heading" class="visually-hidden">Playing now</h2>
{#if song === null}
  <p class="note idle" role="status">Nothing is playing. Play something to read about it here.</p>
{:else}
  <div class="now">
    {#if showLyrics}
      <button class="toggle" aria-label="Close lyrics" onclick={() => (showLyrics = false)}>
        <X size={20} aria-hidden="true" />
      </button>
    {:else}
      <button class="toggle lyrics-button" onclick={() => (showLyrics = true)}>
        <MicVocal size={18} aria-hidden="true" />
        Lyrics
      </button>
    {/if}
    <div class="hero">
      <span class="cover">
        {#if artworkUrl !== null}
          <img src={artworkUrl} alt="" referrerpolicy="no-referrer" />
        {/if}
      </span>
      <div class="about">
        <h3 class="title">{`${about?.title ?? song.title}`}</h3>
        <p class="artists">{`${about?.artists ?? song.artist}`}</p>
        {#if albumLine !== null && albumLine !== ''}
          <p class="meta numeric">{albumLine}</p>
        {/if}
        {#if videoLine !== null}
          <p class="meta numeric">{videoLine}</p>
        {/if}
      </div>
    </div>

    {#if showLyrics}
      <LyricsView videoId={song.videoId} load={loadLyrics} {positionSeconds} {isPlaying} {onCommand} />
    {:else if result === null}
      <p class="note" role="status">{`Reading about ${song.title}…`}</p>
    {:else if !result.ok}
      <p class="note failure" role="status">{result.error}</p>
    {:else if songStory === null && albumStory === null && artistStory === null}
      <p class="note" role="status">YouTube Music tells nothing more about this song.</p>
    {/if}

    {#if !showLyrics && songStory !== null}
      <section aria-labelledby="song-story">
        <h4 id="song-story">About the song</h4>
        <Story text={songStory} />
      </section>
    {/if}
    {#if !showLyrics && albumStory !== null}
      <section aria-labelledby="album-story">
        <h4 id="album-story">About the album</h4>
        <Story text={albumStory} />
      </section>
    {/if}
    {#if !showLyrics && about?.artist && artistStory !== null}
      <section aria-labelledby="artist-story">
        <h4 id="artist-story">{`About ${about.artist.name}`}</h4>
        {#if about.artist.thumbnailUrl !== null}
          <img class="banner" src={about.artist.thumbnailUrl} alt="" referrerpolicy="no-referrer" />
        {/if}
        {#if about.artist.audience !== null}
          <p class="meta numeric">{about.artist.audience}</p>
        {/if}
        <Story text={artistStory} />
      </section>
    {/if}
  </div>
{/if}

<style>
  .now {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-5);
  }

  .toggle {
    position: absolute;
    top: var(--space-4);
    right: var(--space-4);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-width: 40px;
    height: 40px;
    border-radius: 20px;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  .lyrics-button {
    padding: 0 var(--space-4);
    font-weight: 600;
    border: 1px solid var(--line);
  }

  .toggle:hover {
    color: var(--ink);
    background: var(--surface-raised);
  }

  .hero {
    /* Room on the right for the Lyrics toggle. */
    padding-right: 112px;
    display: flex;
    gap: var(--space-5);
    align-items: flex-end;
    margin-bottom: var(--space-5);
  }

  .cover {
    flex: none;
    width: 168px;
    height: 168px;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface-raised);
    box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
  }

  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .about {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .title {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.2;
    text-wrap: balance;
  }

  .artists {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 550;
  }

  .meta {
    margin: 0;
    color: var(--ink-muted);
  }

  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-5) 0 var(--space-2);
    border-top: 1px solid var(--line);
  }

  h4 {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 650;
  }

  .banner {
    width: 100%;
    aspect-ratio: 12 / 5;
    object-fit: cover;
    border-radius: var(--radius);
  }

  .note {
    margin: 0;
    padding: var(--space-3) 0;
    color: var(--ink-muted);
  }

  .idle {
    padding: var(--space-5);
  }

  .failure {
    color: var(--danger);
  }
</style>
