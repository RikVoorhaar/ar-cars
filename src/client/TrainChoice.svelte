<script lang="ts">
  import { MOST_WAGONS, type CarRecord } from '../shared/api.ts';
  import { isEngine, wagonsOf } from '../shared/trains.ts';
  import VehiclePicture from './VehiclePicture.svelte';

  interface Props {
    /** The new one. */
    wagon: CarRecord;
    cars: CarRecord[];
    /** An engine, or null for the rail yard. */
    onpick: (engine: string | null) => void;
    /** It stays where it is. */
    onclose: () => void;
  }
  let { wagon, cars, onpick, onclose }: Props = $props();
  /** The newest ones first, and those that are parked at the end: they come back when chosen. */
  const trains = $derived(
    cars
      .filter(isEngine)
      .reverse()
      .sort((a, b) => Number(a.parked) - Number(b.parked))
      .map((engine) => ({
        engine,
        wagons: wagonsOf(cars, engine.id).filter((w) => w.id !== wagon.id),
      })),
  );
</script>

<div class="menu trains" role="dialog" aria-label="Choose a train">
  <header>
    <h1>Which train?</h1>
    <button class="round" onclick={onclose} aria-label="Close">✕</button>
  </header>
  <div class="new-wagon"><VehiclePicture car={wagon} /></div>
  {#each trains as { engine, wagons } (engine.id)}
    {const full = $derived(wagons.length >= MOST_WAGONS)}
    <button class="train" disabled={full} onclick={() => onpick(engine.id)}>
      <span class="tile"><VehiclePicture car={engine} /></span>
      {#each wagons as w (w.id)}
        <span class="tile"><VehiclePicture car={w} /></span>
      {/each}
      {#if !full}<span class="tile"><i class="slot">+</i></span>{/if}
    </button>
  {/each}
  <button class="train yard" onclick={() => onpick(null)} aria-label="Rail yard">
    <svg class="yard-sign" viewBox="0 0 230 60" aria-hidden="true">
      <path d="M8 46H222M20 46v8M50 46v8M80 46v8M110 46v8M140 46v8M170 46v8M200 46v8" />
      <path class="stop" d="M196 44V14M214 44V14M184 20h42" />
    </svg>
  </button>
</div>
