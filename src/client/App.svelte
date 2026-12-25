<script lang="ts">
  import { onMount } from 'svelte';
  import type { CarRecord } from '../shared/api.ts';
  import {
    changeClimate,
    climateAt,
    firstClimate,
    type ClimateChange,
    type ClimateState,
  } from '../shared/climate.ts';
  import { isEngine, isWagon, wagonsOf } from '../shared/trains.ts';
  import { vehicleById, type VehicleDef } from '../shared/vehicles/index.ts';
  import CritterCounter from './CritterCounter.svelte';
  import DrawView from './DrawView.svelte';
  import FleetView from './FleetView.svelte';
  import { getConfig, redrawCar, setClimate, setParked, setWagons, uploadCar } from './api.ts';
  import { keepAudio, playCelebration, playVehicleSound, unlockAudio } from './audio.ts';
  import { Garage, loadPicture } from './garage.ts';
  import { connectLive } from './live.ts';
  import { getPlay, PlayTracker } from './play.ts';
  import ParentMenu from './ParentMenu.svelte';
  import ScanView from './ScanView.svelte';
  import type { ScanResult } from './scan/types.ts';
  import TrainChoice from './TrainChoice.svelte';
  import TimePanel from './TimePanel.svelte';
  import { CELEBRATION, COLLECTION } from './town/critters.ts';
  import { createTown } from './town/createTown.ts';
  import type { Town } from './town/types.ts';
  import VehicleView from './VehicleView.svelte';

  let canvas: HTMLCanvasElement;
  let town: Town | undefined;
  let garage: Garage | undefined;
  let play: PlayTracker | undefined;

  let cars = $state<CarRecord[]>([]);
  let found = $state<number[]>([]);
  let online = $state(true);
  let scanning = $state(false);
  let menuOpen = $state(false);
  let choosing = $state(false);
  let fleetOpen = $state(false);
  /** A new wagon, for which somebody has to choose a train. */
  let coupling = $state.raw<CarRecord | null>(null);
  let drawing = $state.raw<{
    def: VehicleDef;
    draft: string;
    load?: () => Promise<ImageData>;
    finish: (image: ImageData, cancel: AbortSignal) => Promise<void>;
  } | null>(null);
  /** `offset` is how far the server's clock is ahead of ours. */
  let clock = $state.raw<{ state: ClimateState; offset: number; known?: boolean }>({
    state: firstClimate(Date.now()),
    offset: 0,
  });
  let now = $state(Date.now());
  let debugScans = $state(false);
  let uploading = $state(false);
  /** A scan that could not be uploaded yet. Tapping the button tries again. */
  let pending = $state.raw<ScanResult | null>(null);

  onMount(() => {
    const t = createTown(canvas, {
      onCarTap(id) {
        const def = vehicleById(garage?.vehicleType(id) ?? '');
        if (def) playVehicleSound(def.sound, id);
      },
      onCritter(kind) {
        // The next one after a full collection starts a new one.
        found = found.length >= COLLECTION ? [kind] : [...found, kind];
        if (found.length === COLLECTION) {
          playCelebration();
          t.celebrate(CELEBRATION);
          setTimeout(() => {
            if (found.length >= COLLECTION) found = [];
          }, CELEBRATION * 1000);
        }
      },
    });
    const g = new Garage(t, (list) => (cars = list));
    town = t;
    garage = g;
    const disconnect = connectLive(
      (m) => {
        if (m.type === 'hello' || m.type === 'climate')
          clock = { state: m.climate, offset: m.now - Date.now(), known: true };
        if (m.type !== 'climate') g.handle(m);
      },
      (value) => (online = value),
    );
    getConfig().then(
      (c) => (debugScans = c.debugScans),
      () => {},
    );
    const stopAudio = keepAudio();
    const tracker = (play = new PlayTracker(serverTime));
    return () => {
      tracker.dispose();
      stopAudio();
      disconnect();
      t.dispose();
    };
  });

  /** The clock of the server, which all devices follow. */
  const serverTime = () => Date.now() + clock.offset;
  const climate = $derived(climateAt(clock.state, now + clock.offset));

  /** Something covers the town. */
  const busy = $derived(scanning || menuOpen || choosing || fleetOpen || drawing !== null);
  $effect(() => play?.pause(menuOpen && drawing === null));
  $effect(() => town?.setPaused(busy || coupling !== null));
  $effect(() => {
    const { state, offset, known } = clock;
    // The first one is there at once, without fading in, so it has to be the real one.
    if (known) town?.setClimate(state, offset);
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  function changeTime(change: ClimateChange): Promise<void> {
    // At once here; the other devices hear it from the server.
    clock = { ...clock, state: changeClimate(clock.state, change, serverTime()) };
    return setClimate(change).then((state) => {
      clock = { ...clock, state };
    });
  }

  function onVehicleButton() {
    unlockAudio();
    if (pending) void upload(pending);
    else choosing = true;
  }

  async function upload(scan: ScanResult) {
    if (uploading) return;
    uploading = true;
    pending = scan;
    try {
      const car = await uploadCar(scan);
      pending = null;
      launch(car);
    } catch (e) {
      console.error('Upload failed', e);
    } finally {
      uploading = false;
    }
  }

  function launch(car: CarRecord) {
    garage?.add(car);
    if (isWagon(car) && cars.some(isEngine)) coupling = car;
  }

  /** Shows it at once, and takes it back when the server did not get it. */
  async function arrange(engine: string, wagons: string[]) {
    const before = cars;
    const moved = cars.flatMap((car): CarRecord[] => {
      const place = wagons.indexOf(car.id);
      if (place >= 0) return [{ ...car, train: engine, place, parked: false }];
      if (car.id === engine) return car.parked ? [{ ...car, parked: false }] : [];
      return car.train === engine && !car.parked ? [{ ...car, train: null }] : [];
    });
    garage?.handle({ type: 'cars-updated', cars: moved });
    try {
      garage?.handle({ type: 'cars-updated', cars: await setWagons(engine, wagons) });
    } catch (e) {
      const ids = new Set(moved.map((car) => car.id));
      garage?.handle({ type: 'cars-updated', cars: before.filter((car) => ids.has(car.id)) });
      throw e;
    }
  }
  function couple(engine: string | null) {
    if (!coupling) return;
    const { id } = coupling;
    coupling = null;
    const now = cars.find((car) => car.id === id)?.train ?? null;
    if (engine !== now) {
      const next = engine ?? now!;
      const others = wagonsOf(cars, next)
        .map((w) => w.id)
        .filter((w) => w !== id);
      arrange(next, engine ? [...others, id] : others).catch((e: unknown) =>
        console.error('Could not couple the wagon', e),
      );
    }
    town?.visit(id);
  }

  function onScanned(scan: ScanResult) {
    scanning = false;
    void upload(scan);
  }
  function scan() {
    choosing = false;
    scanning = true;
  }

  function drawNew(def: VehicleDef) {
    drawing = {
      def,
      draft: def.id,
      async finish(image, cancel) {
        const car = await uploadCar({ vehicle: def, drawing: image }, true, cancel);
        choosing = false;
        launch(car);
      },
    };
  }
  /** Changes a car that is in town already, scanned or drawn. */
  function edit(car: CarRecord) {
    const def = vehicleById(car.vehicleType);
    if (!def) return;
    drawing = {
      def,
      draft: car.drawingUrl,
      load: () => loadPicture(car),
      async finish(image, cancel) {
        const changed = await redrawCar(car.id, image, cancel);
        garage?.handle({ type: 'car-updated', car: changed });
        menuOpen = false;
        town?.visit(car.id);
      },
    };
  }
</script>

<canvas bind:this={canvas} class="town"></canvas>

{#if !online}
  <div class="offline" role="status" aria-label="Reconnecting">😴</div>
{/if}

{#if !busy && !coupling}
  <button
    class={['vehicle-button', { busy: uploading, retry: pending && !uploading }]}
    onclick={onVehicleButton}
    disabled={uploading}
    aria-label={pending ? 'Send the drawing again' : 'Draw, print or scan a vehicle'}
  >
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {#if pending && !uploading}
        <path d="M50 32a18 18 0 1 1-6-13.4M46 8v12H34" />
      {:else}
        <path d="M6 44V32l8-3 7-12h20l9 12 8 3v12h-6M40 44H26M14 44H6M21 29h28M33 18v11" />
        <circle cx="20" cy="45" r="6" />
        <circle cx="46" cy="45" r="6" />
      {/if}
    </svg>
  </button>
  {#if cars.some((car) => isEngine(car) || isWagon(car))}
    <button class="fleet-button" onclick={() => (fleetOpen = true)} aria-label="Trains">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M6 14h20M9 14v28h46V26H26V14M42 26V13h8v13M13 21h8v8h-8zM55 42l5 8" />
        <circle cx="19" cy="46" r="6" />
        <circle cx="42" cy="46" r="6" />
      </svg>
    </button>
  {/if}
  <CritterCounter {found} onhint={() => town?.showCritter()} />
  <TimePanel
    {climate}
    onpick={(change) =>
      void changeTime(change).catch((e: unknown) => console.error('Could not change the time', e))}
  />
{/if}

{#if scanning}
  <ScanView {debugScans} onresult={onScanned} onclose={() => (scanning = false)} />
{/if}

{#if choosing}
  <VehicleView
    covered={drawing !== null}
    ondraw={drawNew}
    onscan={scan}
    onclose={() => (choosing = false)}
  />
{/if}

{#if fleetOpen}
  <FleetView
    {cars}
    onarrange={arrange}
    ondrive={(id) => setParked(id, false)}
    onclose={() => (fleetOpen = false)}
  />
{/if}

{#if coupling && !busy}
  <TrainChoice wagon={coupling} {cars} onpick={couple} onclose={() => couple(coupling!.train)} />
{/if}

<ParentMenu
  {cars}
  {climate}
  bind:open={menuOpen}
  hidden={scanning || choosing || fleetOpen || coupling !== null || drawing !== null}
  onedit={edit}
  onclimate={changeTime}
  onplaytime={async (from, to) => {
    await play?.flush();
    return getPlay(from, to);
  }}
/>

{#if drawing}
  {const { def, draft, load, finish } = $derived(drawing)}
  <DrawView {def} {draft} {load} onfinish={finish} onclose={() => (drawing = null)} />
{/if}
