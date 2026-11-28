<script lang="ts">
  import type { Song, SongAbout } from '@better-youtube-music/contracts'
  import Story from './Story.svelte'
  import { type ApiResult, fetchNowPlaying } from './lib/bridge-api.ts'

  type Props = {
    /** What Pear plays now; null when nothing is. */
    song: Song | null
    load?: (videoId: string) => Promise<ApiResult<SongAbout>>
  }

  let { song, load = fetchNowPlaying }: Props = $props()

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
  const albumStory = $derived(about?.album?.description ?? null)
  const artistStory = $derived(about?.artist?.description ?? null)
</script>

<h2 id="collection-heading" class="visually-hidden">Playing now</h2>
{#if song === null}
  <p class="note idle" role="status">Nothing is playing. Play something to read about it here.</p>
{:else}
  <div class="now">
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

    {#if result === null}
      <p class="note" role="status">{`Reading about ${song.title}…`}</p>
    {:else if !result.ok}
      <p class="note failure" role="status">{result.error}</p>
    {:else if albumStory === null && artistStory === null}
      <p class="note" role="status">YouTube Music tells nothing more about this song.</p>
    {/if}

    {#if about !== null && albumStory !== null}
      <section aria-labelledby="album-story">
        <h4 id="album-story">About the album</h4>
        <Story text={albumStory} />
      </section>
    {/if}
    {#if about?.artist && artistStory !== null}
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
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-5);
  }

  .hero {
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
