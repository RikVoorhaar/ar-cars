<script lang="ts">
  import { between, type PlayHistory } from '../shared/play.ts';
  import { dayAfter, duration, hoursOf, weekOf } from './play.ts';

  interface Props {
    load: (from: number, to: number) => Promise<PlayHistory>;
  }
  let { load }: Props = $props();

  const today = dayAfter(new Date(), 0);
  const thisWeek = weekOf(today);
  let week = $state.raw(thisWeek);
  /** Which day of the week is shown by hour; null for the average of all. */
  let chosen = $state<number | null>((today.getDay() + 6) % 7);
  let hour = $state<number | null>(null);
  let history = $state.raw<PlayHistory | null>(null);
  let playedToday = $state<number | null>(null);
  let failed = $state(false);

  $effect(() => {
    const monday = week;
    let gone = false;
    const get = () =>
      load(monday.getTime(), dayAfter(monday, 7).getTime()).then(
        (found) => {
          if (gone) return;
          history = found;
          failed = false;
          if (monday === thisWeek)
            playedToday = between(found.spans, [today.getTime(), dayAfter(today, 1).getTime()])[0]!;
        },
        (e: unknown) => {
          if (gone) return;
          console.error('Could not get the playtime', e);
          failed = true;
        },
      );
    void get();
    // Somebody may be playing on another device.
    const timer = setInterval(() => void get(), 30_000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  });

  const days = $derived(Array.from({ length: 7 }, (_, i) => dayAfter(week, i)));
  const spans = $derived(history?.spans ?? []);
  const perDay = $derived(
    between(
      spans,
      [...days, dayAfter(week, 7)].map((day) => day.getTime()),
    ),
  );
  const total = $derived(perDay.reduce((a, b) => a + b, 0));
  /** Days that are over or going on, since the counting started. */
  const counted = $derived.by(() => {
    const first = history?.first ?? null;
    return days.map((day) => day <= today && first !== null && dayAfter(day, 1).getTime() > first);
  });
  const average = $derived(total / Math.max(1, counted.filter(Boolean).length));
  const longest = $derived(Math.max(...perDay));
  const perHour = $derived.by(() => {
    if (chosen !== null) return between(spans, hoursOf(days[chosen]!));
    const all = days.map((day) => between(spans, hoursOf(day)));
    const n = Math.max(1, counted.filter(Boolean).length);
    return Array.from({ length: 24 }, (_, h) => all.reduce((sum, day) => sum + day[h]!, 0) / n);
  });
  /** An average is lower than what is played on one day, so it gets a finer scale. */
  const scale = $derived(
    (chosen === null ? [10, 30, 60] : [60])
      .map((m) => m * 60_000)
      .find((most) => most >= Math.max(...perHour)) ?? 7_200_000,
  );

  const name = (day: Date, options: Intl.DateTimeFormatOptions) =>
    day.toLocaleDateString('en-GB', options);
  const short = (day: Date) => name(day, { day: 'numeric', month: 'short' });
  const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const canGoBack = $derived(history?.first != null && history.first < week.getTime());

  function turn(weeks: number) {
    week = weeks > 0 && dayAfter(week, 7) >= thisWeek ? thisWeek : dayAfter(week, weeks * 7);
    chosen = null;
    hour = null;
  }
  function choose(day: number | null) {
    chosen = day;
    hour = null;
  }
</script>

<section class="play">
  <h2>Playtime</h2>
  <dl>
    <div>
      <dt>Today</dt>
      <dd>{playedToday === null ? '–' : duration(playedToday)}</dd>
    </div>
    <div>
      <dt>{week === thisWeek ? 'This week' : 'That week'}</dt>
      <dd>{duration(total)}</dd>
    </div>
    <div>
      <dt>Average per day</dt>
      <dd>{duration(average)}</dd>
    </div>
  </dl>
  {#if failed}<p class="failed">The playtime could not be loaded. Check the connection.</p>{/if}

  <div class="play-charts">
    <figure>
      <figcaption>
        <button onclick={() => turn(-1)} disabled={!canGoBack} aria-label="Week before">‹</button>
        <span>{short(week)} – {short(dayAfter(week, 6))}</span>
        <button onclick={() => turn(1)} disabled={week === thisWeek} aria-label="Week after">
          ›
        </button>
      </figcaption>
      <div class="bars days">
        {#each days as day, i (day.getTime())}
          <button
            class={{ on: chosen === i }}
            onclick={() => choose(chosen === i ? null : i)}
            disabled={day > today}
            aria-pressed={chosen === i}
            aria-label="{name(day, { weekday: 'long', day: 'numeric', month: 'long' })}: {duration(
              perDay[i]!,
            )}"
          >
            <span class="value">{counted[i] ? duration(perDay[i]!) : ''}</span>
            <span class="room">
              <i style:height="{longest > 0 ? (perDay[i]! / longest) * 100 : 0}%"></i>
            </span>
            <span class="name">{name(day, { weekday: 'short' })}</span>
          </button>
        {/each}
      </div>
    </figure>

    <figure>
      <figcaption>
        <span>
          {chosen === null
            ? 'Average day, by hour'
            : `${name(days[chosen]!, { weekday: 'short', day: 'numeric', month: 'short' })}, by hour`}
        </span>
        {#if chosen !== null}<button onclick={() => choose(null)}>Whole week</button>{/if}
      </figcaption>
      <div class="bars hours">
        <span class="most">{scale / 60_000} min</span>
        {#each perHour as played, h}
          <button
            class={{ on: hour === h }}
            onclick={() => (hour = hour === h ? null : h)}
            onpointerenter={(e) => e.pointerType === 'mouse' && (hour = h)}
            aria-label="{clock(h)} to {clock(h + 1)}: {duration(played)}"
          >
            <span class="room"><i style:height="{(played / scale) * 100}%"></i></span>
            <span class="name">{h % 6 === 0 ? clock(h) : ''}</span>
          </button>
        {/each}
      </div>
      <p class="readout" role="status">
        {#if hour !== null}
          <b>{duration(perHour[hour]!)}</b> between {clock(hour)} and {clock(hour + 1)}
        {:else}
          Tap a day or an hour for its time
        {/if}
      </p>
    </figure>
  </div>
  <p class="note">
    Counts from a touch until a minute after the last one, on all devices together. Time with this
    menu open does not count.
    {#if history?.first != null}Counting since {short(new Date(history.first))}.{/if}
  </p>
</section>
