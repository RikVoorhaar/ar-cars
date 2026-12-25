<script lang="ts">
  import type { CarRecord } from '../shared/api.ts';
  import { vehicleById } from '../shared/vehicles/index.ts';
  import type { ClimateChange, ClimateState } from '../shared/climate.ts';
  import { deleteCar, restoreCar, setParked } from './api.ts';
  import PlayTime from './PlayTime.svelte';
  import type { PlayHistory } from '../shared/play.ts';
  import { isOutdated } from './update.ts';
  import { isMuted, setMuted } from './audio.ts';

  interface Props {
    cars: CarRecord[];
    open: boolean;
    hidden: boolean;
    climate: ClimateState;
    onedit: (car: CarRecord) => void;
    onclimate: (change: ClimateChange) => Promise<void>;
    onplaytime: (from: number, to: number) => Promise<PlayHistory>;
  }
  let {
    cars,
    open = $bindable(),
    hidden,
    climate,
    onedit,
    onclimate,
    onplaytime,
  }: Props = $props();

  const HOLD_MS = 900;
  const HINT_MS = 2500;
  let holding = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Shown after a short tap, because nothing else tells that this takes a long press. */
  let hint = $state(false);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  let muted = $state(isMuted());
  let confirming = $state<string | null>(null);
  let failed = $state(false);
  /** Whether there is a newer version of the app; null as long as that is not known. */
  let outdated = $state<boolean | null>(null);
  $effect(() => {
    if (!open) return;
    outdated = null;
    isOutdated().then(
      (answer) => (outdated = answer),
      (e: unknown) => console.error('Could not look for a new version', e),
    );
  });

  function press(event: PointerEvent & { currentTarget: HTMLElement }) {
    // A finger that slides a little still counts as holding.
    event.currentTarget.setPointerCapture(event.pointerId);
    clearTimeout(timer);
    holding = true;
    hint = false;
    timer = setTimeout(() => {
      holding = false;
      confirming = null;
      failed = false;
      open = true;
    }, HOLD_MS);
  }
  function release() {
    if (!holding) return;
    holding = false;
    clearTimeout(timer);
    hint = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (hint = false), HINT_MS);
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
      <div class={['update', { ready: outdated }]}>
        <button onclick={() => location.reload()}>Update now</button>
        <span role="status">
          {outdated === null
            ? 'Starts the app again'
            : outdated
              ? 'A new version is ready'
              : 'This is the newest version'}
        </span>
      </div>
      <label>
        <input
          type="checkbox"
          checked={climate.autoDay}
          onchange={(e) => attempt(onclimate({ autoDay: e.currentTarget.checked }))}
        />
        Day and night change by themselves
      </label>
      <label>
        <input
          type="checkbox"
          checked={climate.autoSeason}
          onchange={(e) => attempt(onclimate({ autoSeason: e.currentTarget.checked }))}
        />
        Seasons change by themselves
      </label>
    </section>
    {#if failed}<p class="failed">That didn't work. Check the connection and try again.</p>{/if}
    <PlayTime load={onplaytime} />
    <h2>Cars ({cars.length})</h2>
    <ul class="cars">
      {#each [...cars].reverse() as car (car.id)}
        <li class={{ parked: car.parked }}>
          <img src={car.drawingUrl} alt={vehicleById(car.vehicleType)?.name} loading="lazy" />
          <div>
            <button onclick={() => onedit(car)}>Edit</button>
            <button onclick={() => attempt(setParked(car.id, !car.parked))}>
              {car.parked ? 'Drive' : 'Park'}
            </button>
            {#if car.versions > 1}
              <button onclick={() => attempt(restoreCar(car.id))}>Previous version</button>
            {/if}
            <button class="danger" onclick={() => remove(car.id)}>
              {confirming === car.id ? 'Really delete?' : 'Delete'}
            </button>
          </div>
        </li>
      {:else}
        <li class="empty">No cars yet. Draw one, or print a page, color it and scan it.</li>
      {/each}
    </ul>
  </div>
{:else if !hidden}
  <button
    class={['round gear', { holding }]}
    onpointerdown={press}
    onpointerup={release}
    onlostpointercapture={release}
    onpointercancel={release}
    oncontextmenu={(e) => e.preventDefault()}
    aria-label="Hold to open the parent menu"
  >
    ⚙︎
  </button>
  {#if hint}<p class="gear-hint" role="status">Press and hold</p>{/if}
{/if}
