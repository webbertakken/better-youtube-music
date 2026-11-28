<script lang="ts">
  import type { Command } from '@better-youtube-music/contracts'
  import Home from './Home.svelte'
  import StatusBanner from './StatusBanner.svelte'
  import WallPanel from './WallPanel.svelte'
  import { type ApiResult, sendCommand } from './lib/bridge-api.ts'
  import { panelOf, titleOf } from './lib/routes.ts'
  import { commandForKey, isTextField } from './lib/shortcuts.ts'
  import type { WallConnection } from './lib/wall-connection.svelte.ts'

  type Props = {
    connection: WallConnection
    send?: (command: Command) => Promise<ApiResult<null>>
  }

  let { connection, send = sendCommand }: Props = $props()

  let hash = $state(window.location.hash)
  let failure = $state<string | null>(null)
  const panel = $derived(panelOf(hash))

  $effect(() => {
    document.title = titleOf(panel)
  })

  const run = async (command: Command): Promise<void> => {
    const result = await send(command)
    failure = result.ok ? null : result.error
  }

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.repeat || panel === 'home') return
    const command = commandForKey(
      {
        key: event.key,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        inTextField: isTextField(document.activeElement),
      },
      connection.player,
    )
    if (command === null) return
    event.preventDefault()
    void run(command)
  }
</script>

<svelte:window onhashchange={() => (hash = window.location.hash)} onkeydown={onKeydown} />

<div class="shell">
  <StatusBanner link={connection.link} pear={connection.pear} />
  <main class="panel">
    {#if panel === 'queue'}
      <WallPanel
        player={connection.player}
        queue={connection.queue}
        library={connection.library}
        pins={connection.pins}
        settings={connection.settings}
        screens={connection.screens}
        onCommand={run}
      />
    {:else}
      <Home />
    {/if}
  </main>
  {#if failure !== null}
    <p class="failure" role="alert">{failure}</p>
  {/if}
</div>

<style>
  .shell {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .panel {
    flex: 1;
    min-height: 0;
  }

  .failure {
    position: absolute;
    inset-inline: var(--space-4);
    bottom: var(--space-4);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    background: var(--surface-raised);
    color: var(--danger);
    border-radius: var(--radius);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
  }
</style>
