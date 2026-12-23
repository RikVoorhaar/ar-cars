<script lang="ts">
  import { onMount } from 'svelte';
  import { VEHICLES } from '../shared/vehicles/index.ts';

  let { onclose }: { onclose: () => void } = $props();

  /** Trains on top: they are the favorite. */
  const pages = [
    ...VEHICLES.filter((v) => v.rail),
    ...VEHICLES.filter((v) => v.boat),
    ...VEHICLES.filter((v) => !v.rail && !v.boat),
  ];

  /** Fetched up front: Safari only opens the share sheet directly from a tap, not after a download. */
  const files = new Map<string, File>();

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

<div class="menu" role="dialog" aria-label="Print a coloring page">
  <header>
    <h1>Print a page to color</h1>
    <button class="round" onclick={onclose} aria-label="Close">✕</button>
  </header>
  <p class="hint">Tap a page, then choose Print.</p>
  <div class="pages">
    {#each pages as v (v.id)}
      <a
        href="/print/{v.id}.pdf"
        target="_blank"
        rel="noopener"
        aria-label="Print: {v.name}"
        onclick={(e) => print(e, v.id)}
      >
        <img src="/print/{v.id}.svg" alt="" loading="lazy" />
        <span>{v.name}</span>
      </a>
    {/each}
  </div>
</div>
