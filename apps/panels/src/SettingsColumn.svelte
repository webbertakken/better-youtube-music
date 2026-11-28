<script lang="ts">
  import {
    type Command,
    type HalfScreenOrder,
    type HalfScreenSide,
    type LayoutMode,
    MULTI_SCREEN_MIN,
    type Screen,
    type ScreenRole,
    STREAM_SECRET_NAME,
    SEPARATE_COLUMNS_MIN_WIDTH,
    type Settings,
  } from '@better-youtube-music/contracts'
  import Segmented from './Segmented.svelte'
  import Toggle from './Toggle.svelte'
  import { canTurnOff, roleOf, screenLabel, withRole } from './lib/settings-view.ts'

  type Props = {
    /** Null until the bridge has said. */
    settings: Settings | null
    screens: readonly Screen[]
    onCommand: (command: Command) => void
    onDone: () => void
  }

  let { settings, screens, onCommand, onDone }: Props = $props()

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
  const SIDES: readonly HalfScreenSide[] = ['left', 'right', 'top', 'bottom']
  const SIDE_LABELS: Readonly<Record<HalfScreenSide, string>> = {
    left: 'Left',
    right: 'Right',
    top: 'Top',
    bottom: 'Bottom',
  }

  const ORDERS: readonly HalfScreenOrder[] = ['player-first', 'panel-first']
  /** Which comes first, said the way the side lays them out: above for Left and Right, left for Top and Bottom. */
  const orderLabels = (side: HalfScreenSide): Readonly<Record<HalfScreenOrder, string>> => {
    const place = side === 'left' || side === 'right' ? 'above' : 'left'
    return { 'player-first': `Video ${place}`, 'panel-first': `Panel ${place}` }
  }

  const ROLES: readonly ScreenRole[] = ['player', 'panel', 'stream', 'off']
  const ROLE_LABELS: Readonly<Record<ScreenRole, string>> = {
    player: 'Player',
    panel: 'Panel',
    stream: 'Stream',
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
    {@const current = settings}
    <div class="body">
      <section aria-labelledby="layout-heading">
        <h3 id="layout-heading">Layout</h3>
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
          <label class="field">
            <span>Screen</span>
            <select
              value={`${current.halfScreen.screen}`}
              onchange={(event) =>
                change({ ...current, halfScreen: { ...current.halfScreen, screen: event.currentTarget.value } })}
            >
              {#each screens as screen (screen.name)}
                <option value={`${screen.name}`}>{`${screenLabel(screen)}`}</option>
              {/each}
            </select>
          </label>
          <div class="field">
            <span>Side</span>
            <Segmented
              label="Side"
              options={SIDES}
              labels={SIDE_LABELS}
              value={current.halfScreen.side}
              onPick={(side) => change({ ...current, halfScreen: { ...current.halfScreen, side } })}
            />
          </div>
          <div class="field">
            <span>Order</span>
            <Segmented
              label="Order"
              options={ORDERS}
              labels={orderLabels(current.halfScreen.side)}
              value={current.halfScreen.order}
              onPick={(order) => change({ ...current, halfScreen: { ...current.halfScreen, order } })}
            />
          </div>
        {:else if current.mode === 'whole-screen'}
          <label class="field">
            <span>Screen</span>
            <select
              value={`${current.wholeScreen.screen}`}
              onchange={(event) =>
                change({ ...current, wholeScreen: { ...current.wholeScreen, screen: event.currentTarget.value } })}
            >
              {#each screens as screen (screen.name)}
                <option value={`${screen.name}`}>{`${screenLabel(screen)}`}</option>
              {/each}
            </select>
          </label>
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
      </section>

      <section aria-label="Stream">
        <Toggle
          label="Stream"
          description={`Live video beside the music, from ~/.secrets/${STREAM_SECRET_NAME}.`}
          checked={current.stream}
          onToggle={(stream) => change({ ...current, stream })}
        />
      </section>

      <section aria-label="Columns">
        <Toggle
          label="Separate columns"
          description={`Pinned and Playing get columns of their own when this panel is ${SEPARATE_COLUMNS_MIN_WIDTH} px wide or more.`}
          checked={current.separateColumns}
          onToggle={(separateColumns) => change({ ...current, separateColumns })}
        />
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

  .field > span {
    font-weight: 550;
    font-variant-numeric: tabular-nums;
  }

  select {
    height: 40px;
    padding: 0 var(--space-3);
    border-radius: 20px;
    font: inherit;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line);
    cursor: pointer;
  }

  select:focus-visible {
    border-color: var(--accent);
  }

  option {
    background: var(--surface-raised);
    color: var(--ink);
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
