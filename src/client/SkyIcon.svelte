<script lang="ts">
  import type { Season } from '../shared/climate.ts';

  let { icon }: { icon: Season | 'day' | 'night' } = $props();
  const around = (n: number) => Array.from({ length: n }, (_, i) => (i * 360) / n);
</script>

<svg viewBox="0 0 64 64" aria-hidden="true">
  {#if icon === 'day'}
    <g stroke="#ff9f1c" stroke-width="6" stroke-linecap="round">
      {#each around(8) as a}
        <path d="M32 10V4" transform="rotate({a} 32 32)" />
      {/each}
    </g>
    <circle cx="32" cy="32" r="16" fill="#ffd23f" />
  {:else if icon === 'night'}
    <path d="M40 8A25 25 0 1 0 56 44A21 21 0 0 1 40 8Z" fill="#ffe27a" />
    <path d="M52 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" />
  {:else if icon === 'spring'}
    {#each around(5) as a}
      <ellipse cx="32" cy="17" rx="10" ry="12" fill="#ff8fbd" transform="rotate({a} 32 32)" />
    {/each}
    <circle cx="32" cy="32" r="8" fill="#ffd23f" />
  {:else if icon === 'summer'}
    <path d="M20 34h24L32 60Z" fill="#e8a552" />
    <path d="M25 40l12 10M39 40L28 50" stroke="#c57f2e" stroke-width="2.5" />
    <circle cx="23" cy="28" r="10" fill="#ff8fbd" />
    <circle cx="41" cy="28" r="10" fill="#9be2c0" />
    <circle cx="32" cy="17" r="11" fill="#fff6e0" />
    <circle cx="32" cy="6" r="4" fill="#f2545b" />
  {:else if icon === 'autumn'}
    <path
      d="M32 4l6 12 9-5-2 12 14-2-7 11 7 7-16 3 1 9-12-5-12 5 1-9-16-3 7-7-7-11 14 2-2-12 9 5z"
      fill="#f2742b"
    />
    <path d="M32 60V22M32 40l11-10M32 40L21 30" stroke="#a8431a" stroke-width="3" fill="none" />
  {:else}
    <g stroke="#4aa8f0" stroke-width="5" stroke-linecap="round" fill="none">
      {#each around(6) as a}
        <path d="M32 32V6M25 10l7 7 7-7" transform="rotate({a} 32 32)" />
      {/each}
    </g>
  {/if}
</svg>
