<script lang="ts">
  import type { CritterLook } from './town/critterLooks.ts';

  /** Without a look it is an empty place. */
  let { look }: { look: CritterLook | undefined } = $props();
  const DARK = '#3a2b4d';
</script>

<svg viewBox="0 0 32 30" class={{ found: look }} aria-hidden="true">
  {#if !look}
    <circle
      cx="16"
      cy="15"
      r="9"
      fill="#fff"
      stroke={DARK}
      stroke-width="2"
      stroke-dasharray="4 3"
    />
  {:else if look.family === 'butterfly'}
    <g fill={look.main} transform="translate(0 1)">
      <ellipse cx="8.5" cy="9" rx="7.5" ry="6" transform="rotate(28 8.5 9)" />
      <ellipse cx="23.5" cy="9" rx="7.5" ry="6" transform="rotate(-28 23.5 9)" />
      <ellipse cx="10" cy="19.5" rx="5.5" ry="4.8" transform="rotate(-28 10 19.5)" />
      <ellipse cx="22" cy="19.5" rx="5.5" ry="4.8" transform="rotate(28 22 19.5)" />
      <rect x="14.6" y="6" width="2.8" height="17" rx="1.4" fill={DARK} />
    </g>
  {:else if look.family === 'frog'}
    {const { build, mark = 'dots', limbs, feet, eyes, extra } = $derived(look.frog ?? {})}
    {const wide = $derived(build === 'tree' ? 11.5 : build ? 15 : 13.5)}
    <g fill={feet ?? limbs ?? look.main}>
      <ellipse cx="5" cy="27.5" rx="4.5" ry="2.2" />
      <ellipse cx="27" cy="27.5" rx="4.5" ry="2.2" />
    </g>
    {#if extra === 'horns'}
      <path d="M4 6L3 0l5 3zM28 6l1-6-5 3z" fill={look.second} />
    {/if}
    <g fill={look.main}>
      <ellipse cx="16" cy="19" rx={wide} ry={build === 'round' ? 10.5 : 9.5} />
      <circle cx="8" cy="9" r="5.5" />
      <circle cx="24" cy="9" r="5.5" />
    </g>
    <ellipse cx="16" cy="24.5" rx="8" ry={extra === 'pouch' ? 5.5 : 4} fill={look.third} />
    <g fill={look.second}>
      {#if mark === 'dots'}
        <circle cx="16" cy="12.5" r="2" />
        <circle cx="5.2" cy="18" r="1.8" />
        <circle cx="26.8" cy="18" r="1.8" />
      {:else if mark === 'patches'}
        <circle cx="16" cy="12.5" r="2.8" />
        <circle cx="5.6" cy="19" r="2.8" />
        <circle cx="26.4" cy="19" r="2.8" />
      {:else if mark === 'stripes'}
        <path d="M15 9.6h2v6h-2zM3.4 16l2-1.5 1.2 8-2-1zM28.6 16l-2-1.5-1.2 8 2-1z" />
      {:else if mark === 'bands'}
        <path d="M12.5 10.5h7v4.5h-7zM3 16l4.5-1v4.5L2.6 20zM29 16l-4.5-1v4.5l4.9.5z" />
      {/if}
    </g>
    <circle cx="8" cy="8.6" r="3.6" fill={eyes ?? '#fff'} />
    <circle cx="24" cy="8.6" r="3.6" fill={eyes ?? '#fff'} />
    <circle cx="8.5" cy="9" r="1.9" fill={DARK} />
    <circle cx="23.5" cy="9" r="1.9" fill={DARK} />
    <path
      d="M8 18.5q8 6 16 0"
      fill="none"
      stroke={DARK}
      stroke-width="1.7"
      stroke-linecap="round"
    />
    {#if extra === 'crown'}
      <path d="M11 8V0l3 3 2-3 2 3 3-3v8z" fill="#ffc83d" />
    {:else if extra === 'heart'}
      <path d="M16 29q-6-4-3-6 2-1 3 1 1-2 3-1 3 2-3 6z" fill="#ff4d6d" />
    {:else if extra === 'flower'}
      <g fill="#fff">
        <circle cx="16" cy="2.6" r="2.4" />
        <circle cx="13.2" cy="4.8" r="2.4" />
        <circle cx="18.8" cy="4.8" r="2.4" />
        <circle cx="14.4" cy="7.8" r="2.4" />
        <circle cx="17.6" cy="7.8" r="2.4" />
      </g>
      <circle cx="16" cy="5.6" r="1.8" fill="#ffd21f" />
    {/if}
  {:else if look.family === 'beetle'}
    <path
      d="M5 9l5 4M3 17h6M5 26l5-4M27 9l-5 4M29 17h-6M27 26l-5-4"
      stroke={look.third}
      stroke-width="2"
      stroke-linecap="round"
    />
    {#if look.pattern === 'horns'}
      <path
        d="M13 6Q8 5 9 0M19 6Q24 5 23 0"
        fill="none"
        stroke={look.main}
        stroke-width="2.4"
        stroke-linecap="round"
      />
    {/if}
    <circle cx="16" cy="7.5" r="5" fill={look.third} />
    <ellipse cx="16" cy="18" rx="9.5" ry="10.5" fill={look.main} />
    {#if look.pattern === 'spots'}
      <g fill={look.second}>
        <circle cx="11" cy="14" r="2" />
        <circle cx="21" cy="14" r="2" />
        <circle cx="11.5" cy="21.5" r="2" />
        <circle cx="20.5" cy="21.5" r="2" />
      </g>
    {:else if look.pattern === 'stripes'}
      <path d="M8 14h16M7 19h18M9.5 24h13" stroke={look.second} stroke-width="2.4" />
    {:else}
      <path
        d="M10.5 20Q9.5 14 13 11.5"
        fill="none"
        stroke={look.second}
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {/if}
    <path d="M16 8.5v19.5" stroke={look.third} stroke-width="1.4" />
    <circle cx="13.6" cy="6" r="1.3" fill="#fff" />
    <circle cx="18.4" cy="6" r="1.3" fill="#fff" />
  {:else}
    <path d="M22 18l9-3-2 7z" fill={look.second} />
    <circle cx="16" cy="17" r="11" fill={look.main} />
    <path d="M6 21a11 11 0 0 0 17 5Q18 15 8 15Z" fill={look.third} />
    <path d="M6.5 11.5A11 11 0 0 1 21 7.2Q15 13 6.5 11.5Z" fill={look.cap} />
    <circle cx="10.5" cy="15" r="3.4" fill={look.cheek} />
    <ellipse
      cx="20.5"
      cy="18.5"
      rx="6"
      ry="4"
      fill={look.second}
      transform="rotate(25 20.5 18.5)"
    />
    <circle cx="11" cy="12.6" r="1.8" fill={DARK} />
    <path d={look.longBeak ? 'M6 12.5L-1 16l7 1.4z' : 'M6 13L1.5 15.6L6 17.4z'} fill="#f0a030" />
  {/if}
</svg>
