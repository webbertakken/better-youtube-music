<script lang="ts">
  import type { Command, LyricLine, Lyrics } from '@better-youtube-music/contracts'
  import type { ApiResult } from './lib/bridge-api.ts'
  import {
    type PlaybackAnchor,
    followedLine,
    lineStateAt,
    playbackAt,
    wordFill,
    wordsOf,
  } from './lib/karaoke.ts'

  type Props = {
    videoId: string
    load: (videoId: string) => Promise<ApiResult<Lyrics | null>>
    /** Where the video was at the bridge's last read, and whether it plays. */
    positionSeconds: number
    isPlaying: boolean
    onCommand: (command: Command) => void
  }

  let { videoId, load, positionSeconds, isPlaying, onCommand }: Props = $props()

  /** Scrolling by hand stops the following this long. */
  const HAND_SCROLL_MS = 5_000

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
  const lines = $derived<readonly LyricLine[] | null>(
    result?.ok === true ? (result.value?.lines ?? null) : null,
  )

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  /** The panel's own clock: anchored at each read of the bridge, run on every frame while playing. */
  let anchor = $state<PlaybackAnchor>({ positionMs: 0, isPlaying: false, atMs: 0 })
  let clockMs = $state(0)
  $effect(() => {
    anchor = { positionMs: positionSeconds * 1000, isPlaying, atMs: performance.now() }
  })
  $effect(() => {
    if (lines === null) return
    const from = anchor
    let frame = 0
    const tick = (): void => {
      clockMs = playbackAt(from, performance.now())
      if (from.isPlaying) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  })

  let list = $state<HTMLOListElement>()
  let heldUntil = 0
  const followed = $derived(lines === null ? -1 : followedLine(lines, clockMs))
  $effect(() => {
    if (followed === -1 || performance.now() < heldUntil) return
    list
      ?.querySelector(`[data-index="${followed}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  })
  const holdFollowing = (): void => {
    heldUntil = performance.now() + HAND_SCROLL_MS
  }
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
    {#if lines === null}
      <p class="words">{result.value.text}</p>
    {:else}
      <ol class="karaoke" bind:this={list} onwheel={holdFollowing} ontouchmove={holdFollowing}>
        {#each lines as line, index (index)}
          {const state = $derived(lineStateAt(line, clockMs))}
          <li>
            <button
              class={`line ${state}`}
              data-index={index}
              aria-current={state === 'current' ? 'true' : undefined}
              aria-label={`Play from “${line.text}”`}
              onclick={() => onCommand({ type: 'seek', seconds: line.startMs / 1000 })}
            >
              {#if state === 'current' && !reduced}
                {#each wordsOf(line) as word, at (at)}
                  <span
                    class="word"
                    style={`--fill: ${Math.round(wordFill(word, clockMs) * 1000) / 10}%`}
                  >
                    {`${word.text}`}
                  </span>
                {/each}
              {:else}
                {`${line.text}`}
              {/if}
            </button>
          </li>
        {/each}
      </ol>
    {/if}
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

  /* Room below the last line, so it too can stand in the middle. */
  .karaoke {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0 calc(-1 * var(--space-3));
    padding: 0 0 30vh;
    list-style: none;
  }

  /* Large text (24 px, bold): every state keeps at least 3:1 on the ground. */
  .line {
    display: block;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius);
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.01em;
    text-align: left;
    text-wrap: pretty;
    color: var(--ink-muted);
    transition:
      color 240ms var(--ease-out),
      opacity 240ms var(--ease-out),
      background-color 160ms var(--ease-out);
  }

  .line:hover {
    background: var(--surface-raised);
  }

  .past {
    opacity: 0.55;
  }

  .current {
    color: var(--accent);
  }

  /* The sung part of each word in magenta, the rest in ink, with a soft leading edge. */
  .word {
    background: linear-gradient(
      90deg,
      var(--accent) calc(var(--fill) - 6%),
      var(--ink) calc(var(--fill) + 6%)
    );
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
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

  @media (prefers-reduced-motion: reduce) {
    .line {
      transition: none;
    }
  }
</style>
