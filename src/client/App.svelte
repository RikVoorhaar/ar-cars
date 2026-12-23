<script lang="ts">
  import { onMount } from 'svelte';
  import type { CarRecord } from '../shared/api.ts';
  import { vehicleById } from '../shared/vehicles/index.ts';
  import { getConfig, uploadCar } from './api.ts';
  import { playVehicleSound, unlockAudio } from './audio.ts';
  import { Garage } from './garage.ts';
  import { connectLive } from './live.ts';
  import ParentMenu from './ParentMenu.svelte';
  import ScanView from './ScanView.svelte';
  import type { ScanResult } from './scan/types.ts';
  import { createTown } from './town/createTown.ts';
  import type { Town } from './town/types.ts';

  let canvas: HTMLCanvasElement;
  let town: Town | undefined;
  let garage: Garage | undefined;

  let cars = $state<CarRecord[]>([]);
  let online = $state(true);
  let scanning = $state(false);
  let menuOpen = $state(false);
  let debugScans = $state(false);
  let uploading = $state(false);
  /** A scan that could not be uploaded yet. Tapping the button tries again. */
  let pending = $state.raw<ScanResult | null>(null);

  onMount(() => {
    const t = createTown(canvas, {
      onCarTap(id) {
        const def = vehicleById(garage?.cars.find((c) => c.id === id)?.vehicleType ?? '');
        if (def) playVehicleSound(def.sound, id);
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
    const paused = scanning || menuOpen;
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

{#if !scanning && !menuOpen}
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

<ParentMenu {cars} bind:open={menuOpen} hidden={scanning} />
