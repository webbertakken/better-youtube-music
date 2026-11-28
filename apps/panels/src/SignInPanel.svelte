<script lang="ts">
  import LogIn from '@lucide/svelte/icons/log-in'
  import type { Command } from '@music-wall/contracts'
  import { screenAreaOf } from './lib/screen-area.ts'

  let { onCommand }: { onCommand: (command: Command) => void } = $props()

  /** Once pressed, the rest happens in Pear's window; this panel fills in by itself after. */
  let started = $state(false)
  let panel = $state<HTMLElement>()

  /** Google's sign-in opens in Pear's window, which then stands right here, over this panel. */
  const signIn = (): void => {
    started = true
    const area = screenAreaOf(panel, window)
    onCommand(area === null ? { type: 'sign-in' } : { type: 'sign-in', area })
  }
</script>

<section class="sign-in" aria-labelledby="sign-in-heading" bind:this={panel}>
  <div class="body">
    <h2 id="sign-in-heading">Sign in to YouTube Music</h2>
    <p>Your pinned lists and playlists appear here once Pear is signed in to your Google account.</p>
    <button class="primary" onclick={signIn}>
      <LogIn size={20} aria-hidden="true" />
      Sign in
    </button>
    {#if started}
      <p class="next" role="status">
        Finish signing in in the window that opened here. It returns to the video once you are in.
      </p>
    {/if}
  </div>
</section>

<style>
  .sign-in {
    display: grid;
    place-items: center;
    height: 100%;
    padding: var(--space-6);
  }

  .body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
    max-width: 52ch;
  }

  h2 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }

  p {
    margin: 0;
    color: var(--ink-muted);
    line-height: 1.5;
  }

  .primary {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-2);
    padding: var(--space-3) var(--space-5);
    border-radius: 24px;
    background: var(--accent);
    color: var(--accent-ink);
    font-weight: 650;
    box-shadow: 0 8px 22px color-mix(in oklab, var(--accent) 30%, transparent);
    transition: transform 160ms var(--ease-out);
  }

  .primary:active {
    transform: scale(0.97);
  }

  .next {
    color: var(--ink);
  }
</style>
