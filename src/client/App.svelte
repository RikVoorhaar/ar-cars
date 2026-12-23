<script lang="ts">
  import { onMount } from 'svelte';
  import type { CarRecord } from '../shared/api.ts';
  import { vehicleById } from '../shared/vehicles/index.ts';
  import ButterflyCounter from './ButterflyCounter.svelte';
  import { getConfig, uploadCar } from './api.ts';
  import { playCelebration, playVehicleSound, unlockAudio } from './audio.ts';
  import { Garage } from './garage.ts';
  import { connectLive } from './live.ts';
  import ParentMenu from './ParentMenu.svelte';
  import PrintView from './PrintView.svelte';
  import ScanView from './ScanView.svelte';
  import type { ScanResult } from './scan/types.ts';
  import { CELEBRATION, COLLECTION } from './town/butterflies.ts';
  import { createTown } from './town/createTown.ts';
  import type { Town } from './town/types.ts';

  let canvas: HTMLCanvasElement;
  let town: Town | undefined;
  let garage: Garage | undefined;

  let cars = $state<CarRecord[]>([]);
  let butterflies = $state<number[]>([]);
  let online = $state(true);
  let scanning = $state(false);
  let menuOpen = $state(false);
  let printing = $state(false);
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
      onButterfly(color) {
        // The next one after a full collection starts a new one.
        butterflies = butterflies.length >= COLLECTION ? [color] : [...butterflies, color];
        if (butterflies.length === COLLECTION) {
          playCelebration();
          t.celebrate(CELEBRATION);
          setTimeout(() => {
            if (butterflies.length >= COLLECTION) butterflies = [];
          }, CELEBRATION * 1000);
        }
      },
    });
    const g = new Garage(t, (list) => (cars = list));
    town = t;
    garage = g;
    const disconnect = connectLive(
      (m) => g.handle(m),
      (value) => (online = value),
    );
    getConfig().then(
      (c) => (debugScans = c.debugScans),
      () => {},
    );
    window.addEventListener('pointerdown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      disconnect();
      t.dispose();
    };
  });

  $effect(() => {
    const paused = scanning || menuOpen || printing;
    town?.setPaused(paused);
  });

  function onScanButton() {
    unlockAudio();
    if (pending) void upload(pending);
    else scanning = true;
  }

  async function upload(scan: ScanResult) {
    if (uploading) return;
    uploading = true;
    pending = scan;
    try {
      const car = await uploadCar(scan);
      pending = null;
      garage?.add(car);
    } catch (e) {
      console.error('Upload failed', e);
    } finally {
      uploading = false;
    }
  }

  function onScanned(scan: ScanResult) {
    scanning = false;
    void upload(scan);
  }
</script>

<canvas bind:this={canvas} class="town"></canvas>

{#if !online}
  <div class="offline" role="status" aria-label="Reconnecting">😴</div>
{/if}

{#if !scanning && !menuOpen && !printing}
  <ButterflyCounter found={butterflies} onhint={() => town?.showButterfly()} />
  <button class="print-button" onclick={() => (printing = true)} aria-label="Print a coloring page">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M18 24V8h28v16M18 46H8V24h48v22H46M18 38h28v18H18z" />
    </svg>
  </button>
  <button
    class={['scan-button', { busy: uploading, retry: pending && !uploading }]}
    onclick={onScanButton}
    disabled={uploading}
    aria-label={pending ? 'Send the drawing again' : 'Scan a drawing'}
  >
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {#if pending && !uploading}
        <path d="M50 32a18 18 0 1 1-6-13.4M46 8v12H34" />
      {:else}
        <path
          d="M8 22a5 5 0 0 1 5-5h8l5-7h12l5 7h8a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z"
        />
        <circle cx="32" cy="34" r="11" />
      {/if}
    </svg>
  </button>
{/if}

{#if scanning}
  <ScanView {debugScans} onresult={onScanned} onclose={() => (scanning = false)} />
{/if}

{#if printing}
  <PrintView onclose={() => (printing = false)} />
{/if}

<ParentMenu {cars} bind:open={menuOpen} hidden={scanning || printing} />
