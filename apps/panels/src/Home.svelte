<script lang="ts">
  /** Links to the panel, for opening it by hand. */
</script>

<nav class="home" aria-label="Panels">
  <h1>Better YouTube Music</h1>
  <a href="#/queue">Queue</a>
</nav>

<style>
  .home {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-6);
  }

  h1 {
    margin: 0 0 var(--space-2);
    font-size: 1.75rem;
    letter-spacing: -0.02em;
  }

  a {
    color: var(--accent);
    text-underline-offset: 4px;
  }
</style>
