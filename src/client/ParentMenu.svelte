<script lang="ts">
  import type { CarRecord } from '../shared/api.ts';
  import { VEHICLES } from '../shared/vehicles/index.ts';
  import { deleteCar, setParked } from './api.ts';
  import { isMuted, setMuted } from './audio.ts';

  interface Props {
    cars: CarRecord[];
    open: boolean;
    hidden: boolean;
  }
  let { cars, open = $bindable(), hidden }: Props = $props();

  const HOLD_MS = 1200;
  let holding = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let muted = $state(isMuted());
  let confirming = $state<string | null>(null);
  let failed = $state(false);

  function press() {
    holding = true;
    timer = setTimeout(() => {
      holding = false;
      confirming = null;
      failed = false;
      open = true;
    }, HOLD_MS);
  }
  function release() {
    holding = false;
    clearTimeout(timer);
  }
  function toggleMute() {
    muted = !muted;
    setMuted(muted);
  }
  async function attempt(action: Promise<void>) {
    try {
      await action;
      failed = false;
    } catch (e) {
      console.error(e);
      failed = true;
    }
  }
  function remove(id: string) {
    if (confirming !== id) {
      confirming = id;
      return;
    }
    confirming = null;
    void attempt(deleteCar(id));
  }
</script>

{#if open}
  <div class="menu" role="dialog" aria-label="Parent menu">
    <header>
      <h1>For parents</h1>
      <button class="round" onclick={() => (open = false)} aria-label="Close">✕</button>
    </header>
    <section class="actions">
      <button onclick={toggleMute}>{muted ? '🔇 Sound is off' : '🔊 Sound is on'}</button>
      {#each VEHICLES as v (v.id)}
        <a href="/print/{v.id}.pdf" target="_blank" rel="noopener">🖨️ Print: {v.id}</a>
      {/each}
    </section>
    {#if failed}<p class="failed">That didn't work. Check the connection and try again.</p>{/if}
    <h2>Cars ({cars.length})</h2>
    <ul class="cars">
      {#each [...cars].reverse() as car (car.id)}
        <li class={{ parked: car.parked }}>
          <img src={car.drawingUrl} alt={car.vehicleType} loading="lazy" />
          <div>
            <button onclick={() => attempt(setParked(car.id, !car.parked))}>
              {car.parked ? 'Drive' : 'Park'}
            </button>
            <button class="danger" onclick={() => remove(car.id)}>
              {confirming === car.id ? 'Really delete?' : 'Delete'}
            </button>
          </div>
        </li>
      {:else}
        <li class="empty">No cars yet. Print a page, color it and scan it.</li>
      {/each}
    </ul>
  </div>
{:else if !hidden}
  <button
    class={['round gear', { holding }]}
    onpointerdown={press}
    onpointerup={release}
    onpointerleave={release}
    onpointercancel={release}
    oncontextmenu={(e) => e.preventDefault()}
    aria-label="Hold to open the parent menu"
  >
    ⚙︎
  </button>
{/if}
