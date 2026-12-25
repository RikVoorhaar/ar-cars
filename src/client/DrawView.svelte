<script lang="ts">
  import { onMount } from 'svelte';
  import type { VehicleDef } from '../shared/vehicles/index.ts';
  import { playFanfare, playPop } from './audio.ts';
  import { dropDraft, loadDraft, saveDraft } from './draw/drafts.ts';
  import { Paper } from './draw/paper.ts';
  import { showVehicle } from './draw/preview.ts';
  import type { Color } from './draw/sheet.ts';
  import { renderSticker, STICKERS } from './draw/stickers.ts';

  interface Props {
    def: VehicleDef;
    /** Where an unfinished drawing is kept. */
    draft: string;
    /** The drawing that this starts with, if it is not a new one. */
    load?: () => Promise<ImageData>;
    /** Takes the finished drawing. The drawing stays open when this fails. */
    onfinish: (drawing: ImageData, cancel: AbortSignal) => Promise<void>;
    onclose: () => void;
  }
  let { def, draft, load, onfinish, onclose }: Props = $props();

  const COLORS = [
    '#f2404b',
    '#ff8a2a',
    '#ffd21f',
    '#3cb54a',
    '#5cc8f5',
    '#2f6fed',
    '#8b4fd6',
    '#ff7ab8',
    '#8a5632',
    '#f6c39a',
    '#ffffff',
    '#2b2b33',
  ];
  const STICKER_SIZE = 132;

  let canvas: HTMLCanvasElement;
  let paper: Paper | undefined;
  let kind = $state<'pen' | 'fill' | 'sticker' | 'eraser'>('fill');
  let color = $state(COLORS[0]!);
  // Raw, as a wrapped one is not equal to the one in the list.
  let sticker = $state.raw(STICKERS[0]!);
  let canUndo = $state(false);
  let ready = $state(false);
  /** Finished, and shown in 3D. */
  let result = $state.raw<ImageData | null>(null);
  /** Set while the drawing is on its way. */
  let sending = $state.raw<AbortController | null>(null);
  let failed = $state(false);
  let changed = false;
  let saving: ReturnType<typeof setTimeout> | undefined;

  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Color;
  const images = new Map<string, ImageData>();
  function imageOf(id: string): ImageData {
    let image = images.get(id);
    if (!image) {
      image = renderSticker(
        STICKERS.find((s) => s.id === id)!,
        STICKER_SIZE,
      );
      images.set(id, image);
    }
    return image;
  }

  $effect(() => {
    const tool =
      kind === 'sticker'
        ? ({ kind, image: imageOf(sticker.id) } as const)
        : kind === 'eraser'
          ? ({ kind } as const)
          : ({ kind, color: rgb(color) } as const);
    if (paper) paper.tool = tool;
  });

  function keep() {
    clearTimeout(saving);
    if (!paper || !changed) return;
    changed = false;
    void (paper.sheet.blank ? dropDraft(draft) : saveDraft(draft, paper.image()));
  }
  function onChange() {
    changed = true;
    canUndo = paper!.sheet.canUndo;
    clearTimeout(saving);
    saving = setTimeout(keep, 900);
  }

  onMount(() => {
    const p = new Paper(canvas, def, (tool) => {
      if (tool === 'fill' || tool === 'sticker') playPop();
      onChange();
    });
    p.tool = { kind: 'fill', color: rgb(color) };
    paper = p;
    let gone = false;
    void (async () => {
      const before = await loadDraft(draft);
      const picture = before ?? (await load?.())?.data;
      if (gone) return;
      if (picture) p.load(picture);
      ready = true;
    })().catch((e: unknown) => {
      console.error('Could not open the drawing', e);
      failed = true;
    });
    const hide = () => document.visibilityState === 'hidden' && keep();
    document.addEventListener('visibilitychange', hide);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', hide);
      keep();
      p.dispose();
    };
  });

  function undo() {
    paper?.undo();
    onChange();
  }
  function choose(next: typeof kind) {
    kind = next;
  }
  function show() {
    keep();
    failed = false;
    paper!.rest();
    result = paper!.image();
  }
  async function finish() {
    if (!result || sending) return;
    const mine = (sending = new AbortController());
    failed = false;
    try {
      await onfinish(result, mine.signal);
      changed = false;
      clearTimeout(saving);
      void dropDraft(draft);
      playFanfare();
      onclose();
    } catch (e) {
      if (mine.signal.aborted) return;
      console.error('Could not send the drawing', e);
      failed = true;
    } finally {
      if (sending === mine) sending = null;
    }
  }
  /** Always possible, whatever happens to the drawing that is on its way. */
  function back() {
    sending?.abort();
    sending = null;
    failed = false;
    result = null;
  }

  const tools = [
    ['pen', 'Pen'],
    ['fill', 'Fill'],
    ['sticker', 'Stickers'],
    ['eraser', 'Eraser'],
  ] as const;
</script>

<div class={['draw', { shown: result }]} role="dialog" aria-label="Draw: {def.name}">
  <canvas bind:this={canvas} class={['paper', { waiting: !ready }]} inert={!ready}></canvas>

  <div class="draw-top">
    <button class="round" onclick={onclose} aria-label="Close">✕</button>
    <button class="round" onclick={undo} disabled={!canUndo} aria-label="Undo">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M24 12L10 26l14 14M10 26h28a14 14 0 0 1 0 28H26" />
      </svg>
    </button>
    <span></span>
    <button class="go" onclick={show} disabled={!ready} aria-label="Go: show it in 3D">
      <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 32h38M34 14l18 18-18 18" /></svg>
    </button>
  </div>

  <div class="draw-tools">
    {#each tools as [id, name]}
      <button
        class={['tool', { on: kind === id }]}
        onclick={() => choose(id)}
        aria-label={name}
        aria-pressed={kind === id}
        style:--color={id === 'pen' || id === 'fill' ? color : null}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          {#if id === 'pen'}
            <path class="tint" d="M10 54l4-15 9 9-13 6z" />
            <path d="M14 39L43 10l11 11-29 29-15 4zM36 17l11 11" />
          {:else if id === 'fill'}
            <path class="tint" d="M14 34h36L30 52z" />
            <path d="M26 10l28 26-24 18L10 32l20-16" />
            <path class="tint" d="M54 42q8 12 0 14-8-2 0-14z" />
          {:else if id === 'sticker'}
            <path class="gold" d="M32 8l7 15 17 2-12 12 3 17-15-8-15 8 3-17L8 25l17-2z" />
          {:else}
            <path class="pink" d="M10 40L34 14l18 16-22 24H20z" />
            <path d="M22 27l18 17" />
          {/if}
        </svg>
      </button>
    {/each}
  </div>

  <div class={['draw-choices', { many: kind === 'sticker' }]}>
    {#if kind === 'sticker'}
      {#each STICKERS as s (s.id)}
        <button
          class={['stamp', { on: s === sticker }]}
          onclick={() => (sticker = s)}
          aria-label={s.name}
          aria-pressed={s === sticker}
        >
          <svg
            viewBox="0 0 100 100"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            {#each s.shapes as { d, fill, stroke, width }}
              <path {d} fill={fill ?? 'none'} {stroke} stroke-width={width} />
            {/each}
          </svg>
        </button>
      {/each}
    {:else}
      {#each COLORS as c}
        <button
          class={['ink', { on: c === color && kind !== 'eraser' }]}
          style:background={c}
          onclick={() => {
            color = c;
            if (kind === 'eraser') kind = 'fill';
          }}
          aria-label="Color {c}"
          aria-pressed={c === color}
        ></button>
      {/each}
    {/if}
  </div>

  {#if failed && !result}<p class="draw-failed" role="alert">
      This drawing could not be opened. Check the connection and try again.
    </p>{/if}

  {#if result}
    <div class="preview">
      <canvas {@attach (c: HTMLCanvasElement) => showVehicle(c, def, result!)}></canvas>
      {#if failed}<p class="draw-failed" role="alert">
          That didn't work. Check the connection and try again.
        </p>{/if}
      <div class="preview-buttons">
        <button class="again" onclick={back} aria-label="Back to the drawing">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M12 52l4-15L43 10l11 11-27 27zM36 17l11 11" />
          </svg>
        </button>
        <button
          class={['launch', { busy: sending }]}
          onclick={finish}
          disabled={sending !== null}
          aria-label="Go"
        >
          <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 32h38M34 14l18 18-18 18" /></svg>
        </button>
      </div>
    </div>
  {/if}
</div>
