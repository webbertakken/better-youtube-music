<script lang="ts">
  type Props = {
    label: string
    description: string
    checked: boolean
    onToggle: (checked: boolean) => void
  }

  let { label, description, checked, onToggle }: Props = $props()
  const id = $props.id()
</script>

<div class="toggle">
  <div class="words">
    <span id="{id}-label" class="label">{label}</span>
    <span id="{id}-description" class="description">{description}</span>
  </div>
  <button
    role="switch"
    aria-checked={checked}
    aria-labelledby="{id}-label"
    aria-describedby="{id}-description"
    onclick={() => onToggle(!checked)}
  >
    <span class="thumb"></span>
  </button>
</div>

<style>
  .toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .label {
    font-weight: 550;
  }

  .description {
    color: var(--ink-muted);
    font-size: 0.875rem;
    line-height: 1.4;
  }

  button {
    flex: none;
    position: relative;
    width: 48px;
    height: 28px;
    border-radius: 14px;
    background: var(--surface-raised);
    border: 1px solid var(--line);
    transition: background-color 160ms var(--ease-out);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--ink-muted);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.4);
    transition:
      transform 200ms var(--ease-out),
      background-color 160ms var(--ease-out);
  }

  button[aria-checked='true'] {
    background: var(--accent);
    border-color: var(--accent);
  }

  button[aria-checked='true'] .thumb {
    transform: translateX(20px);
    background: var(--accent-ink);
  }
</style>
