<script lang="ts">
  import { SEASONS, timeOf, type ClimateChange, type ClimateState } from '../shared/climate.ts';
  import SkyIcon from './SkyIcon.svelte';

  interface Props {
    /** What it is at this moment. */
    climate: ClimateState;
    onpick: (change: ClimateChange) => void;
  }
  let { climate, onpick }: Props = $props();

  let open = $state(false);
  let box: HTMLElement;
  const time = $derived(timeOf(climate.phase));

  function outside(event: PointerEvent) {
    if (open && !box.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdowncapture={outside} />

<div class="time" bind:this={box}>
  <button
    class={['time-button', time]}
    onclick={() => (open = !open)}
    aria-expanded={open}
    aria-label="Time of day and season"
  >
    <SkyIcon icon={time} />
    <span class="badge"><SkyIcon icon={climate.season} /></span>
  </button>
  {#if open}
    <div class="time-panel" role="group" aria-label="Choose the time of day and the season">
      {#each ['day', 'night'] as const as choice}
        <button
          class={['big', choice, { on: choice === time }]}
          onclick={() => onpick({ time: choice })}
          aria-label={choice}
          aria-pressed={choice === time}
        >
          <SkyIcon icon={choice} />
        </button>
      {/each}
      {#each SEASONS as season}
        <button
          class={[season, { on: season === climate.season }]}
          onclick={() => onpick({ season })}
          aria-label={season}
          aria-pressed={season === climate.season}
        >
          <SkyIcon icon={season} />
        </button>
      {/each}
    </div>
  {/if}
</div>
