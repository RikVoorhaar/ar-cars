<script lang="ts">
  import type { CarRecord } from '../shared/api.ts';
  import { DRAWING } from '../shared/page.ts';
  import { lineArt } from '../shared/pageSvg.ts';
  import { vehicleById } from '../shared/vehicles/index.ts';

  interface Props {
    car: CarRecord;
    /** The rear half of a train looks the other way. */
    flipped?: boolean;
  }
  let { car, flipped = false }: Props = $props();
  const id = $props.id();
  const def = $derived(vehicleById(car.vehicleType));
  const shapes = $derived(def ? lineArt(def) : []);
</script>

<!-- The drawing, cut out along the printed lines. -->
<svg
  class={['vehicle-picture', { flipped }]}
  viewBox="0 0 {DRAWING.width} {DRAWING.height}"
  role="img"
  aria-label={def?.name}
>
  <clipPath {id}>
    {#each shapes as { d, fill }, i (i)}
      {#if fill === 'white'}<path {d} />{/if}
    {/each}
  </clipPath>
  {#each shapes as { d, fill, stroke }, i (i)}
    <path {d} fill={fill ?? 'none'} stroke={stroke ? '#2b2b3a' : 'none'} stroke-width={stroke} />
  {/each}
  <g clip-path="url(#{id})">
    <image
      class={{ scanned: !car.drawn }}
      href={car.drawingUrl}
      width={DRAWING.width}
      height={DRAWING.height}
      preserveAspectRatio="none"
    />
  </g>
</svg>
