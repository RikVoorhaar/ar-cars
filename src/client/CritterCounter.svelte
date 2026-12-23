<script lang="ts">
  import CritterIcon from './CritterIcon.svelte';
  import { CRITTERS } from './town/critterLooks.ts';
  import { COLLECTION } from './town/critters.ts';

  interface Props {
    /** The ones found so far, as indices into CRITTERS. */
    found: number[];
    onhint: () => void;
  }
  let { found, onhint }: Props = $props();
</script>

<button
  class={['critters', { full: found.length >= COLLECTION }]}
  onclick={onhint}
  aria-label="{found.length} of {COLLECTION} animals found. Tap for a hint"
>
  {#each { length: COLLECTION }, i}
    <CritterIcon look={CRITTERS[found[i] ?? -1]} />
  {/each}
</button>
