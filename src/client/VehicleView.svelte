<script lang="ts">
  import { onMount } from 'svelte';
  import { VEHICLES, type VehicleDef } from '../shared/vehicles/index.ts';
  import { draftKeys } from './draw/drafts.ts';

  interface Props {
    ondraw: (def: VehicleDef) => void;
    onscan: () => void;
    /** Whether a drawing is open on top of this. */
    covered: boolean;
    onclose: () => void;
  }
  let { covered, ondraw, onscan, onclose }: Props = $props();

  /** Trains on top: they are the favorite. */
  const pages = [
    ...VEHICLES.filter((v) => v.rail),
    ...VEHICLES.filter((v) => v.boat),
    ...VEHICLES.filter((v) => !v.rail && !v.boat),
  ];
  let chosen = $state.raw<VehicleDef | null>(null);
  /** Vehicles with a drawing that is not finished yet. */
  let unfinished = $state<string[]>([]);

  /** Fetched up front: Safari only opens the share sheet directly from a tap, not after a download. */
  const files = new Map<string, File>();

  $effect(() => {
    if (covered) return;
    // A drawing that was just closed is still being stored.
    const timer = setTimeout(() => void draftKeys().then((keys) => (unfinished = keys)), 60);
    return () => clearTimeout(timer);
  });
  onMount(() => {
    if (!navigator.canShare) return;
    for (const { id } of VEHICLES) {
      fetch(`/print/${id}.pdf`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`${r.status}`);
          const file = new File([await r.blob()], `${id}.pdf`, { type: 'application/pdf' });
          if (navigator.canShare({ files: [file] })) files.set(id, file);
        })
        .catch((e) => console.error('Could not prepare the page', id, e));
    }
  });

  /** The share sheet has Print in it. Without one, the link just opens the PDF. */
  function print(event: MouseEvent, id: string) {
    const file = files.get(id);
    if (!file) return;
    event.preventDefault();
    navigator.share({ files: [file] }).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.error('Sharing failed', e);
      files.delete(id); // The next tap opens the PDF instead.
    });
  }
</script>

{#snippet pencil()}
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M12 52l4-15L43 10l11 11-27 27zM36 17l11 11" />
  </svg>
{/snippet}
{#snippet camera()}
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M8 22a5 5 0 0 1 5-5h8l5-7h12l5 7h8a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" />
    <circle cx="32" cy="34" r="11" />
  </svg>
{/snippet}

<div class="menu" role="dialog" aria-label="Choose a vehicle">
  <header>
    <h1>Which one?</h1>
    <div class="header-buttons">
      <button class="scan-now" onclick={onscan}>{@render camera()}Scan</button>
      <button class="round" onclick={onclose} aria-label="Close">✕</button>
    </div>
  </header>
  <div class="pages">
    {#each pages as v (v.id)}
      <button onclick={() => (chosen = v)} aria-label={v.name}>
        <img src="/print/{v.id}.svg" alt="" loading="lazy" />
        <span>{v.name}</span>
        {#if unfinished.includes(v.id)}
          <i class="unfinished" aria-label="Not finished yet">{@render pencil()}</i>
        {/if}
      </button>
    {/each}
  </div>
</div>

{#if chosen}
  {const v = $derived(chosen)}
  <div class="choice" role="dialog" aria-label={v.name}>
    <button class="backdrop" onclick={() => (chosen = null)} aria-label="Back"></button>
    <div class="card">
      <img src="/print/{v.id}.svg" alt={v.name} />
      <div class="ways">
        <button class="way-draw" onclick={() => ondraw(v)}>{@render pencil()}Draw</button>
        <a
          class="way-print"
          href="/print/{v.id}.pdf"
          target="_blank"
          rel="noopener"
          onclick={(e) => print(e, v.id)}
        >
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M18 24V8h28v16M18 46H8V24h48v22H46M18 38h28v18H18z" />
          </svg>Print
        </a>
        <button class="way-scan" onclick={onscan}>{@render camera()}Scan</button>
      </div>
    </div>
  </div>
{/if}
