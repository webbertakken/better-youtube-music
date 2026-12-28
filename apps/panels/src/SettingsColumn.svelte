<script lang="ts">
  import {
    type Command,
    type Hidden,
    type HiddenKind,
    NOTHING_HIDDEN,
    type LayoutMode,
    type Placement,
    MULTI_SCREEN_MIN,
    type Screen,
    type ScreenRole,
    SEPARATE_COLUMNS_MIN_WIDTH,
    type Settings,
  } from '@better-youtube-music/contracts'
  import DeskMap from './DeskMap.svelte'
  import HalfScreenMap from './HalfScreenMap.svelte'
  import Segmented from './Segmented.svelte'
  import Toggle from './Toggle.svelte'
  import { canTurnOff, roleOf, screenLabel, withRole } from './lib/settings-view.ts'
  import { syncText } from './lib/hidden-view.ts'

  type Props = {
    /** Null until the bridge has said. */
    settings: Settings | null
    screens: readonly Screen[]
    /** What is hidden from music, and how it syncs. */
    hidden?: Hidden
    /** `manual`: the platform cannot place windows, so there are no layouts to pick. */
    placement?: Placement
    onCommand: (command: Command) => void
    onDone: () => void
  }

  let {
    settings,
    screens,
    hidden = NOTHING_HIDDEN,
    placement = 'automatic',
    onCommand,
    onDone,
  }: Props = $props()

  const KIND_LABELS: Readonly<Record<HiddenKind, string>> = {
    playlist: 'Playlist',
    video: 'Song or video',
  }
  const hiddenItems = $derived([
    ...hidden.playlists.map((item) => ({ ...item, kind: 'playlist' as const })),
    ...hidden.videos.map((item) => ({ ...item, kind: 'video' as const })),
  ])

  const MODES: readonly LayoutMode[] = ['half-screen', 'whole-screen', 'multi-screen']
  const MODE_LABELS: Readonly<Record<LayoutMode, string>> = {
    'half-screen': 'Half screen',
    'whole-screen': 'Whole screen',
    'multi-screen': 'Multi-screen',
  }
  const MODE_TEXT: Readonly<Record<LayoutMode, string>> = {
    'half-screen': 'The video and this panel share half of one screen; the other half stays free.',
    'whole-screen': 'The video fills one screen; this panel rises over it when called.',
    'multi-screen': 'Each screen takes one role.',
  }
  const ROLES: readonly ScreenRole[] = ['player', 'panel', 'off']
  const ROLE_LABELS: Readonly<Record<ScreenRole, string>> = {
    player: 'Player',
    panel: 'Panel',
    off: 'Off',
  }

  const multiScreenPossible = $derived(screens.length >= MULTI_SCREEN_MIN)

  let heading = $state<HTMLHeadingElement>()
  $effect(() => heading?.focus())

  const change = (next: Settings): void => onCommand({ type: 'set-settings', settings: next })
</script>

<section class="settings" aria-labelledby="settings-heading">
  <header>
    <h2 id="settings-heading" tabindex="-1" bind:this={heading}>Settings</h2>
    <button class="done" onclick={onDone}>Done</button>
  </header>

  {#if settings === null}
    <p class="note" role="status">Loading settings…</p>
  {:else}
    {const current = $derived(settings)}
    <div class="body">
      <section aria-labelledby="layout-heading">
        <h3 id="layout-heading">Layout</h3>
        {#if placement === 'manual'}
          <p class="hint">
            Windows are placed by hand on this platform: move the video and the panel where you
            like.
          </p>
        {:else}
          <Segmented
            label="Layout"
            options={MODES}
            labels={MODE_LABELS}
            value={current.mode}
            disabled={(mode) => mode === 'multi-screen' && !multiScreenPossible}
            onPick={(mode) => change({ ...current, mode })}
          />
          <p class="hint">
            {`${MODE_TEXT[current.mode]}`}
            {#if !multiScreenPossible}Multi-screen needs a second screen.{/if}
          </p>

          {#if current.mode === 'half-screen'}
            <div class="field stacked">
              <span>Where</span>
              <DeskMap {screens}>
                {#snippet screen(each)}
                  <HalfScreenMap
                    settings={current}
                    screen={each}
                    onPick={(half) => change({ ...current, halfScreen: half })}
                  />
                {/snippet}
              </DeskMap>
              <p class="hint">
                Pick a half near its edge on any screen; press the half in use to swap the video and
                the panel.
              </p>
            </div>
          {:else if current.mode === 'whole-screen'}
            <div class="field stacked">
              <span>Where</span>
              <DeskMap {screens}>
                {#snippet screen(each)}
                  {const inUse = $derived(current.wholeScreen.screen === each.name)}
                  <button
                    class="whole"
                    aria-label={`Whole of ${each.name}`}
                    aria-pressed={inUse}
                    onclick={() =>
                      change({
                        ...current,
                        wholeScreen: { ...current.wholeScreen, screen: each.name },
                      })
                    }
                  >
                    {#if inUse}Video{/if}
                  </button>
                {/snippet}
              </DeskMap>
            </div>
          {:else}
            <ul class="screens" aria-label="Screens">
              {#each screens as screen (screen.name)}
                <li class="field">
                  <span>{`${screenLabel(screen)}`}</span>
                  <Segmented
                    label={`Role of ${screen.name}`}
                    options={ROLES}
                    labels={ROLE_LABELS}
                    value={roleOf(current, screen.name)}
                    disabled={(role) => role === 'off' && !canTurnOff(current, screen.name)}
                    onPick={(role) => change(withRole(current, screen.name, role))}
                  />
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </section>

      <section aria-label="Columns">
        <Toggle
          label="Separate columns"
          description={`Pinned and Playing get columns of their own when this panel is ${SEPARATE_COLUMNS_MIN_WIDTH} px wide or more.`}
          checked={current.separateColumns}
          onToggle={(separateColumns) => change({ ...current, separateColumns })}
        />
      </section>

      <section aria-labelledby="hidden-heading">
        <h3 id="hidden-heading">Hidden</h3>
        <p class="hint" role="status">{`${syncText(hidden)}`}</p>
        {#if hiddenItems.length === 0}
          <p class="hint">
            Nothing is hidden. Hide a playlist from its header, or a song from its row.
          </p>
        {:else}
          <ul class="hidden-items" aria-label="Hidden">
            {#each hiddenItems as item (`${item.kind}:${item.id}`)}
              <li>
                <span class="hidden-text">
                  <span class="hidden-title">{`${item.title}`}</span>
                  <span class="hint">{`${KIND_LABELS[item.kind]}`}</span>
                </span>
                <button
                  class="show"
                  aria-label={`Show ${item.title} again`}
                  onclick={() => onCommand({ type: 'show-item', kind: item.kind, id: item.id })}
                >
                  Show again
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>
  {/if}
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-5) var(--space-5) var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 650;
  }

  h2:focus {
    outline: none;
  }

  .done {
    height: 40px;
    padding: 0 var(--space-4);
    border-radius: 20px;
    font-weight: 600;
    background: var(--accent);
    color: var(--accent-ink);
  }

  .body {
    flex: 1;
    overflow-y: auto;
    padding: 0 var(--space-5) var(--space-5);
  }

  .body > section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-5) 0;
    border-top: 1px solid var(--line);
  }

  .body > section:first-child {
    border-top: 0;
    padding-top: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }

  .hint,
  .note {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.875rem;
    line-height: 1.4;
  }

  .note {
    padding: var(--space-3) var(--space-5);
  }

  .field {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: 44px;
  }

  /* The map takes the column's width; its label stands above it. */
  .field.stacked {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
  }

  /* A whole screen on the desk: pressed, the video fills it. */
  .whole {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: 0.8125rem;
    font-weight: 600;
    transition: background-color 160ms var(--ease-out);
  }

  .whole:hover {
    background: color-mix(in oklab, var(--ink) 8%, transparent);
  }

  .whole[aria-pressed='true'] {
    background: color-mix(in oklab, var(--accent) 30%, var(--surface-raised));
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .field > span {
    font-weight: 550;
    font-variant-numeric: tabular-nums;
  }

  .hidden-items {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .hidden-items li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: 44px;
  }

  .hidden-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .hidden-title {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 550;
  }

  .show {
    flex: none;
    height: 36px;
    padding: 0 var(--space-4);
    border: 1px solid var(--line);
    border-radius: 18px;
    font-weight: 600;
    transition: background-color 160ms var(--ease-out);
  }

  .show:hover {
    background: var(--surface);
  }

  .screens {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
