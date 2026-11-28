<script lang="ts">
  import type { Lyrics } from '@better-youtube-music/contracts'
  import type { ApiResult } from './lib/bridge-api.ts'

  type Props = {
    videoId: string
    load: (videoId: string) => Promise<ApiResult<Lyrics | null>>
  }

  let { videoId, load }: Props = $props()

  let loaded = $state<{ videoId: string; result: ApiResult<Lyrics | null> } | null>(null)

  /** The current song's words; an answer for an earlier song is dropped. */
  $effect(() => {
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
</script>

<section class="lyrics" aria-labelledby="lyrics-heading">
  <h4 id="lyrics-heading">Lyrics</h4>
  {#if result === null}
    <p class="note" role="status">Finding the lyrics…</p>
  {:else if !result.ok}
    <p class="note failure" role="status">{result.error}</p>
  {:else if result.value === null}
    <p class="note" role="status">No lyrics found for this song.</p>
  {:else}
    <p class="words">{result.value.text}</p>
    <p class="source">{result.value.source}</p>
  {/if}
</section>

<style>
  .lyrics {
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

  .words {
    margin: 0;
    font-size: 1.0625rem;
    line-height: 1.7;
    white-space: pre-line;
  }

  .source,
  .note {
    margin: 0;
    color: var(--ink-muted);
  }

  .source {
    font-size: 0.8125rem;
  }

  .failure {
    color: var(--danger);
  }
</style>
