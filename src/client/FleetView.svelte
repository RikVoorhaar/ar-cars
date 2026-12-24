<script lang="ts">
  import { MOST_WAGONS, type CarRecord } from '../shared/api.ts';
  import { isEngine, isWagon, trainsOf } from '../shared/trains.ts';
  import { vehicleById } from '../shared/vehicles/index.ts';
  import VehiclePicture from './VehiclePicture.svelte';

  interface Props {
    cars: CarRecord[];
    /** Rejects when it could not be stored. */
    onarrange: (engine: string, wagons: string[]) => Promise<void>;
    /** Brings an engine back that was parked. */
    ondrive: (id: string) => Promise<void>;
    onclose: () => void;
  }
  let { cars, onarrange, ondrive, onclose }: Props = $props();

  /** A finger that moved less than this meant to tap. */
  const TAP = 8;
  /** Near the top and the bottom the list scrolls along while dragging. */
  const EDGE = 70;
  const YARD = 'yard';

  interface Place {
    /** An engine, or YARD. */
    train: string;
    /** Before which of its wagons. */
    at: number;
  }

  const fleet = $derived(trainsOf(cars));
  const parked = $derived(cars.filter((c) => c.parked && (isEngine(c) || isWagon(c))));
  let list: HTMLElement;
  /** Tapped, and waiting for a tap on where it goes. */
  let picked = $state<string | null>(null);
  let drag = $state.raw<{ id: string; x: number; y: number; over: Place | null } | null>(null);
  let press: { id: string; pointer: number; x: number; y: number } | null = null;
  let failed = $state(false);
  let frame = 0;

  const wagonsOf = (train: string) =>
    (train === YARD
      ? fleet.yard
      : (fleet.trains.find((t) => t.engine.id === train)?.wagons ?? [])
    ).map((w) => w.id);
  const trainOf = (id: string) => fleet.trains.find((t) => t.wagons.some((w) => w.id === id));
  const carried = $derived(cars.find((c) => c.id === drag?.id));

  function fits(id: string, train: string): boolean {
    const others = wagonsOf(train).filter((w) => w !== id);
    return train === YARD || others.length < MOST_WAGONS;
  }

  /** What is under the finger. Trains drive to the right, so the front of a wagon is on its right. */
  function placeAt(id: string, x: number, y: number): Place | null {
    const element = document.elementFromPoint(x, y);
    const train = element?.closest<HTMLElement>('[data-train]')?.dataset.train;
    if (!train || !fits(id, train)) return null;
    const wagons = wagonsOf(train);
    const tile = element?.closest<HTMLElement>('[data-wagon]');
    if (!tile) return { train, at: wagons.length };
    const box = tile.getBoundingClientRect();
    const i = wagons.indexOf(tile.dataset.wagon!);
    return { train, at: x > box.left + box.width / 2 ? i : i + 1 };
  }

  function put(id: string, { train, at }: Place) {
    picked = null;
    if (!fits(id, train)) return;
    const from = trainOf(id);
    let job: Promise<void>;
    if (train === YARD) {
      if (!from) return;
      job = onarrange(
        from.engine.id,
        from.wagons.map((w) => w.id).filter((w) => w !== id),
      );
    } else {
      const now = wagonsOf(train);
      const next = [
        ...now.slice(0, at).filter((w) => w !== id),
        id,
        ...now.slice(at).filter((w) => w !== id),
      ];
      if (next.join() === now.join()) return;
      job = onarrange(train, next);
    }
    attempt(job);
  }
  function attempt(job: Promise<void>) {
    job.then(
      () => (failed = false),
      (e: unknown) => {
        console.error(e);
        failed = true;
      },
    );
  }
  function putPicked(train: string) {
    if (picked) put(picked, { train, at: wagonsOf(train).length });
  }

  function down(event: PointerEvent & { currentTarget: HTMLElement }, id: string) {
    if (press || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    press = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function move(event: PointerEvent) {
    if (press?.pointer !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!drag) {
      if (Math.hypot(x - press.x, y - press.y) < TAP) return;
      picked = null;
      frame = requestAnimationFrame(scroll);
    }
    drag = { id: press.id, x, y, over: placeAt(press.id, x, y) };
  }
  function up(event: PointerEvent, cancelled = false) {
    if (press?.pointer !== event.pointerId) return;
    const { id } = press;
    const { clientX: x, clientY: y } = event;
    const dropped = drag;
    press = drag = null;
    cancelAnimationFrame(frame);
    if (cancelled) return;
    if (dropped) {
      const over = placeAt(id, x, y);
      if (over) put(id, over);
    } else if (picked && picked !== id) {
      const over = placeAt(picked, x, y);
      if (over) put(picked, over);
    } else picked = picked ? null : id;
  }
  function scroll() {
    if (!drag) return;
    frame = requestAnimationFrame(scroll);
    const { id, x, y } = drag;
    const { top, bottom } = list.getBoundingClientRect();
    const by = y < top + EDGE ? -9 : y > bottom - EDGE ? 9 : 0;
    if (!by) return;
    list.scrollTop += by;
    drag = { id, x, y, over: placeAt(id, x, y) };
  }
  $effect(() => () => cancelAnimationFrame(frame));
  /** On which side of a wagon the one that is being dragged would go. */
  function side(train: string, i: number, count: number): 'before' | 'after' | undefined {
    if (drag?.over?.train !== train) return;
    if (drag.over.at === i) return 'before';
    if (i === count - 1 && drag.over.at === count) return 'after';
  }
</script>

{#snippet wagon(car: CarRecord, mark?: 'before' | 'after')}
  <button
    class={['tile wagon', mark, { picked: picked === car.id, carried: drag?.id === car.id }]}
    data-wagon={car.id}
    aria-pressed={picked === car.id}
    aria-label={vehicleById(car.vehicleType)?.name}
    onpointerdown={(e) => down(e, car.id)}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={(e) => up(e, true)}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <VehiclePicture {car} />
  </button>
{/snippet}

<div class="menu trains" role="dialog" aria-label="Trains" bind:this={list}>
  <header>
    <h1>Trains</h1>
    <button class="round" onclick={onclose} aria-label="Close">✕</button>
  </header>
  {#if failed}<p class="failed">That didn't work. Check the connection and try again.</p>{/if}
  {#each fleet.trains as { engine, wagons } (engine.id)}
    {const unit = $derived(vehicleById(engine.vehicleType)?.rail?.role === 'unit')}
    {const full = $derived(wagons.length >= MOST_WAGONS)}
    <div
      class={['train', { over: drag?.over?.train === engine.id }]}
      role="group"
      data-train={engine.id}
    >
      <span class="tile"><VehiclePicture car={engine} /></span>
      {#each wagons as w, i (w.id)}
        {@render wagon(w, side(engine.id, i, wagons.length))}
      {/each}
      {#if !full}
        <button
          class="tile"
          disabled={!picked}
          onclick={() => putPicked(engine.id)}
          aria-label="Put it here"
        >
          <i class={['slot', { ready: picked || drag }]}>+</i>
        </button>
      {/if}
      {#if unit}<span class="tile"><VehiclePicture car={engine} flipped /></span>{/if}
    </div>
  {:else}
    <p>
      {#if parked.some(isEngine)}
        All trains are put away. Tap one below to let it drive.
      {:else}
        No trains yet. Draw or scan a steam engine, a red train, a metro or a tram.
      {/if}
    </p>
  {/each}

  <h2>Rail yard</h2>
  <div class={['train yard', { over: drag?.over?.train === YARD }]} role="group" data-train={YARD}>
    {#each fleet.yard as w (w.id)}
      {@render wagon(w)}
    {/each}
    <button
      class="tile"
      disabled={!picked}
      onclick={() => putPicked(YARD)}
      aria-label="Put it here"
    >
      <i class={['slot', { ready: picked || drag }]}>+</i>
    </button>
  </div>

  {#if parked.length > 0}
    <h2>Put away</h2>
    <div class="train away">
      {#each parked as car (car.id)}
        {#if isWagon(car)}
          {@render wagon(car)}
        {:else}
          <button
            class="tile"
            onclick={() => attempt(ondrive(car.id))}
            aria-label="Let it drive: {vehicleById(car.vehicleType)?.name}"
          >
            <VehiclePicture {car} />
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

{#if drag && carried}
  <div class="ghost" style:left="{drag.x}px" style:top="{drag.y}px">
    <VehiclePicture car={carried} />
  </div>
{/if}
