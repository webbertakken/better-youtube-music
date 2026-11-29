<script lang="ts">
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import Pin from '@lucide/svelte/icons/pin'
  import Play from '@lucide/svelte/icons/play'
  import Radio from '@lucide/svelte/icons/radio'
  import Byline from './Byline.svelte'
  import CollectionArt from './CollectionArt.svelte'
  import type { CollectionHeader } from './lib/collection-header.ts'

  type Props = {
    header: CollectionHeader
    /** YouTube Music's summary ("42 tracks • 2 hours"); null leaves it out. */
    summary: string | null
    onPlay: () => void
    /** Starts YouTube Music's mix of it; null when it offers none. */
    onMix?: (() => void) | null
    /** The pin toggle; null when it cannot be pinned (an artist's page). */
    pin: { readonly pinned: boolean; readonly onToggle: () => void } | null
    /** Hides it from music; null when it cannot be hidden (an album, an artist). */
    hide?: { readonly hidden: boolean; readonly onToggle: () => void } | null
  }

  let { header, summary, onPlay, onMix = null, pin, hide = null }: Props = $props()
</script>

<header>
  <span class="art" class:round={header.kind === 'artist'}><CollectionArt collection={header} size={40} /></span>
  <div class="about">
    <h2 id="collection-heading">{`${header.title}`}</h2>
    <p class="subtitle"><Byline text={header.subtitle} links={header.links} /></p>
    {#if summary !== null}
      <p class="count numeric">{`${summary}`}</p>
    {/if}
    <div class="actions">
      <button class="primary" aria-label={`Play ${header.title}`} onclick={onPlay}>
        <Play size={18} aria-hidden="true" />
        Play
      </button>
      {#if onMix !== null}
        <button class="pin" aria-label={`Mix of ${header.title}`} onclick={onMix}>
          <Radio size={18} aria-hidden="true" />
          Mix
        </button>
      {/if}
      {#if pin !== null}
        <button
          class="pin"
          class:on={pin.pinned}
          aria-pressed={pin.pinned}
          aria-label={`Pin ${header.title}`}
          onclick={pin.onToggle}
        >
          <Pin size={18} aria-hidden="true" />
          {`${pin.pinned ? 'Pinned' : 'Pin'}`}
        </button>
      {/if}
      {#if hide !== null}
        <button
          class="pin"
          class:on={hide.hidden}
          aria-pressed={hide.hidden}
          aria-label={`Hide ${header.title}`}
          onclick={hide.onToggle}
        >
          <EyeOff size={18} aria-hidden="true" />
          {`${hide.hidden ? 'Hidden' : 'Hide'}`}
        </button>
      {/if}
    </div>
  </div>
</header>

<style>
  header {
    position: relative;
    display: flex;
    gap: var(--space-5);
    align-items: flex-end;
    padding: var(--space-5) var(--space-5) var(--space-4);
  }

  .art {
    flex: none;
    width: 128px;
    height: 128px;
    border-radius: var(--radius);
    box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
  }

  .art.round {
    border-radius: 50%;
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
  .count {
    color: var(--ink-muted);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* A narrow column (four columns) wraps them rather than cut one off. */
  .actions {
    display: flex;
    flex-wrap: wrap;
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
</style>
