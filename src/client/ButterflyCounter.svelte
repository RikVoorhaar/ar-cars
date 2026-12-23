<script lang="ts">
  import { BUTTERFLY_COLORS, COLLECTION } from './town/butterflies.ts';

  interface Props {
    /** Colors of the ones found so far, as indices into BUTTERFLY_COLORS. */
    found: number[];
    onhint: () => void;
  }
  let { found, onhint }: Props = $props();
</script>

<button
  class={['butterflies', { full: found.length >= COLLECTION }]}
  onclick={onhint}
  aria-label="{found.length} of {COLLECTION} butterflies found. Tap for a hint"
>
  {#each { length: COLLECTION }, i}
    <svg viewBox="0 0 32 28" class={{ found: i < found.length }} aria-hidden="true">
      <g fill={BUTTERFLY_COLORS[found[i] ?? -1] ?? '#ffffff'}>
        <ellipse cx="8.5" cy="9" rx="7.5" ry="6" transform="rotate(28 8.5 9)" />
        <ellipse cx="23.5" cy="9" rx="7.5" ry="6" transform="rotate(-28 23.5 9)" />
        <ellipse cx="10" cy="19.5" rx="5.5" ry="4.8" transform="rotate(-28 10 19.5)" />
        <ellipse cx="22" cy="19.5" rx="5.5" ry="4.8" transform="rotate(28 22 19.5)" />
      </g>
      <rect x="14.6" y="6" width="2.8" height="17" rx="1.4" fill="#3a2b4d" />
    </svg>
  {/each}
</button>
