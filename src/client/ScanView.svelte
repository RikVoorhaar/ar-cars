<script lang="ts">
  import { onMount } from 'svelte';
  import { uploadDebugScan } from './api.ts';
  import { playCapture } from './audio.ts';
  import { startScanner } from './scan/scanner.ts';
  import type { ScanProgress, ScanResult, Scanner } from './scan/types.ts';

  interface Props {
    debugScans: boolean;
    onresult: (r: ScanResult) => void;
    onclose: () => void;
  }
  let { debugScans, onresult, onclose }: Props = $props();

  let video: HTMLVideoElement;
  let scanner: Scanner | undefined;
  let progress = $state.raw<ScanProgress | null>(null);
  let size = $state({ width: 1, height: 1 });
  let error = $state<Error | null>(null);
  let sent = $state(false);

  onMount(() => {
    scanner = startScanner(video, {
      onProgress: (p) => (progress = p),
      onResult(result) {
        playCapture();
        onresult(result);
      },
      onError: (e) => {
        console.error('Scanner error', e);
        error = e;
      },
    });
    return () => scanner?.stop();
  });

  /** Debug mode only: keeps a photo that won't scan, so that it can become a test case. */
  async function reportProblem() {
    const photo = await scanner?.snapshot();
    if (!photo) return;
    await uploadDebugScan(photo, {
      seen: progress?.seen,
      steadiness: progress?.steadiness,
      userAgent: navigator.userAgent,
    });
    sent = true;
    setTimeout(() => (sent = false), 1500);
  }

  const resized = () => (size = { width: video.videoWidth || 1, height: video.videoHeight || 1 });
</script>

<div class="scan">
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} playsinline muted autoplay onresize={resized} onloadedmetadata={resized}
  ></video>
  <svg
    class="outlines"
    viewBox="0 0 {size.width} {size.height}"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    {#each progress?.outlines ?? [] as outline}
      <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} />
    {/each}
  </svg>

  {#if error}
    <div class="scan-error">
      <div class="big">📷</div>
      <p>
        The camera didn't start. Allow camera access for this site in Safari's settings, then try
        again.
      </p>
      <p class="small">{error.message}</p>
    </div>
  {:else}
    <div class="page-hint" style:--ready={progress?.steadiness ?? 0} aria-hidden="true">
      {#each [0, 1, 2, 3] as corner}
        <i class={['corner', `c${corner}`, { on: progress?.seen[corner] }]}></i>
      {/each}
    </div>
  {/if}

  <button class="round close" onclick={onclose} aria-label="Close the camera">✕</button>
  {#if debugScans && !error}
    <button class="round report" onclick={reportProblem} aria-label="Save this photo for debugging">
      {sent ? '✓' : '🐞'}
    </button>
  {/if}
</div>
