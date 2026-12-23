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
    <g fill={look.main}>
      <ellipse cx="16" cy="19" rx="13.5" ry="9.5" />
      <circle cx="8" cy="9" r="5.5" />
      <circle cx="24" cy="9" r="5.5" />
    </g>
    <ellipse cx="16" cy="24" rx="8" ry="4" fill={look.third} />
    <g fill={look.second}>
      <circle cx="16" cy="12.5" r="2" />
      <circle cx="4.8" cy="18" r="1.8" />
      <circle cx="27.2" cy="18" r="1.8" />
    </g>
    <circle cx="8" cy="8.6" r="3.6" fill="#fff" />
    <circle cx="24" cy="8.6" r="3.6" fill="#fff" />
    <circle cx="8.5" cy="9" r="1.9" fill={DARK} />
    <circle cx="23.5" cy="9" r="1.9" fill={DARK} />
    <path
      d="M8 18.5q8 6 16 0"
      fill="none"
      stroke={DARK}
      stroke-width="1.7"
      stroke-linecap="round"
    />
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
