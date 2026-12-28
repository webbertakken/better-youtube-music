<script lang="ts" generics="T extends string">
  type Props = {
    /** Names the group for assistive technology. */
    label: string
    options: readonly T[]
    labels: Readonly<Record<T, string>>
    /** The chosen option; null when none is (Browse while searching). */
    value: T | null
    onPick: (value: T) => void
    disabled?: (value: T) => boolean
  }

  let { label, options, labels, value, onPick, disabled = () => false }: Props = $props()
</script>

<div class="segmented" role="group" aria-label={label}>
  {#each options as option (option)}
    <button
      aria-pressed={value === option}
      disabled={disabled(option)}
      onclick={() => onPick(option)}
    >
      {`${labels[option]}`}
    </button>
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: 22px;
    background: var(--surface);
    border: 1px solid var(--line);
    width: max-content;
    max-width: 100%;
  }

  button {
    padding: var(--space-2) var(--space-3);
    border-radius: 18px;
    font-weight: 550;
    white-space: nowrap;
    color: var(--ink-muted);
    transition:
      background-color 160ms var(--ease-out),
      color 160ms var(--ease-out);
  }

  button:not(:disabled):hover {
    color: var(--ink);
  }

  button[aria-pressed='true'] {
    background: var(--surface-raised);
    color: var(--ink);
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.35);
  }
</style>
