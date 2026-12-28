<script lang="ts">
  import type {
    ArtistPage,
    ArtistPlaylists,
    Collection,
    CollectionContents,
    Command,
    Library,
    Song,
    SongAbout,
  } from '@better-youtube-music/contracts'
  import ArtistView from './ArtistView.svelte'
  import CollectionView from './CollectionView.svelte'
  import NowPlaying from './NowPlaying.svelte'
  import {
    type ApiResult,
    fetchArtist,
    fetchArtistPlaylists,
    fetchCollection,
    fetchNowPlaying,
  } from './lib/bridge-api.ts'

  type Props = {
    /** The collection picked in the library list; null until one is. */
    selected: Collection | null
    pinned: boolean
    /** What the library holds: an artist's page lists what is theirs in it (Mine). */
    library: Library
    pins: readonly Collection[]
    /** What Pear plays now: told about while nothing is picked. */
    song: Song | null
    /** Where the song is and whether it plays: the lyrics sing along. */
    positionSeconds?: number
    isPlaying?: boolean
    onCommand: (command: Command) => void
    /** Opens what an artist's page lists (an album, a related artist) as the pick. */
    onSelect: (collection: Collection) => void
    /** Playing now shows the song's words in place of its info. */
    showLyrics?: boolean
    load?: (browseId: string) => Promise<ApiResult<CollectionContents>>
    loadArtist?: (browseId: string) => Promise<ApiResult<ArtistPage>>
    loadPlaylists?: (browseId: string) => Promise<ApiResult<ArtistPlaylists>>
    loadNowPlaying?: (videoId: string) => Promise<ApiResult<SongAbout>>
  }

  let {
    selected,
    pinned,
    library,
    pins,
    song,
    positionSeconds = 0,
    isPlaying = false,
    onCommand,
    onSelect,
    showLyrics = false,
    load = fetchCollection,
    loadArtist = fetchArtist,
    loadPlaylists = fetchArtistPlaylists,
    loadNowPlaying = fetchNowPlaying,
  }: Props = $props()
</script>

<section class="collection" aria-labelledby="collection-heading">
  {#if selected === null}
    <NowPlaying
      {song}
      {positionSeconds}
      {isPlaying}
      {onCommand}
      {showLyrics}
      load={loadNowPlaying}
    />
  {:else if selected.kind === 'artist'}
    {#key selected.browseId}
      <ArtistView
        {selected}
        {library}
        {pins}
        {onCommand}
        {onSelect}
        load={loadArtist}
        loadCollection={load}
        {loadPlaylists}
      />
    {/key}
  {:else}
    <CollectionView {selected} {pinned} {onCommand} {load} />
  {/if}
</section>

<style>
  .collection {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }
</style>
