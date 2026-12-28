<script lang="ts">
  import { previewOf, toStory } from './lib/story.ts'

  let { text }: { text: string } = $props()

  const story = $derived(toStory(text))
  const preview = $derived(previewOf(story.paragraphs))
  let open = $state(false)
  const id = $props.id()
</script>

<div class="story">
  <div id="{id}-text">
    {#if preview !== null && !open}
      <p>{preview}</p>
    {:else}
      {#each story.paragraphs as paragraph, index (index)}
        <p>{paragraph}</p>
      {/each}
    {/if}
  </div>
  {#if preview !== null}
    <button
      class="more"
      aria-expanded={open}
      aria-controls="{id}-text"
      onclick={() => (open = !open)}
    >
      {open ? 'Show less' : 'Read more'}
    </button>
  {/if}
  {#if story.source !== null}
    <p class="source">{story.source}</p>
  {/if}
</div>

<style>
  .story {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  p {
    margin: 0 0 var(--space-2);
    max-width: 68ch;
    line-height: 1.55;
    color: var(--ink);
    white-space: pre-line;
  }

  .more {
    align-self: flex-start;
    font-weight: 600;
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .source {
    font-size: 0.8125rem;
    color: var(--ink-muted);
    overflow-wrap: anywhere;
  }
</style>
