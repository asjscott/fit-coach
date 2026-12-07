// The model behind every Progress chart (spec #214): where a line of dated points, vertical markers and shaded bands
// go, as shares of the plot's width (x, from the left) and height (y, from the bottom), and the axes' ticks. Values come
// in the unit shown; the chart's component only draws what this places

// The range switcher's choices, shared by every chart: All by default (spec #214 stories 15 and 52)
export type ChartRange = "3m" | "6m" | "all";
export const DEFAULT_RANGE: ChartRange = "all";
export const RANGE_OPTIONS: { value: ChartRange; label: string }[] = [
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "all", label: "All" },
];
const MONTHS_BACK: Record<Exclude<ChartRange, "all">, number> = { "3m": 3, "6m": 6 };

// A local date ("2026-09-01") on each
export type ChartPoint = { id: string; date: string; value: number };
// A marker can be tapped; a line, such as a Block start, only shows where something began
export type ChartMarker = { id: string; date: string };
export type ChartLine = { id: string; date: string };
// Its days from `from` to `to`, both whole
export type ChartBand = { id: string; from: string; to: string };
// A level held from its date until the next step's, the last until today; none where value is null
export type ChartStep = { date: string; value: number | null };
// A point on a trend line drawn through the points, such as a week's average weight
export type ChartTrendPoint = { date: string; value: number };
// A line of its own with no points, such as Fitness (spec #246): one of several on one chart
export type ChartSeries = { id: string; points: ChartTrendPoint[] };
// A band that slopes, such as the Goal's Target Rate: from a value on its date, widening at its two rates a week
export type ChartSlopedBand = { from: string; value: number; perWeek: { min: number; max: number } };

const AXIS_STEPS = [1, 2, 2.5, 5, 10];
// The most steps up the value axis
const MAX_STEPS = 4;
// The most months named on the time axis
const MAX_MONTHS = 6;
// How far either side of a lone day the time axis reaches, so its point sits in the middle
const LONE_DAY_PADDING = 7;

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

function monthsBefore(date: string, months: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCMonth(day.getUTCMonth() - months);
  return day.toISOString().slice(0, 10);
}

// Ticks are sums of steps, so 0.1 steps would add up to 78.30000000000001
const tidy = (value: number) => Math.round(value * 1e6) / 1e6;

// The value axis: the smallest round step that covers the values in at most MAX_STEPS, from a multiple of it. Whole
// values, such as reps, never step by less than 1 (#245)
function valueAxis(values: number[], whole: boolean) {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  // A lone value, or all the same, sits in the middle of a few percent of itself
  const spread = max - min || Math.max(Math.abs(max) * 0.04, 1);
  const [low, high] = max > min ? [min, max] : [min - spread / 2, max + spread / 2];
  const power = 10 ** Math.floor(Math.log10(spread / MAX_STEPS));
  for (const multiple of [...AXIS_STEPS, ...AXIS_STEPS.map((step) => step * 10)]) {
    const step = multiple * power;
    if (whole && step < 1) continue;
    const [bottom, top] = [Math.floor(low / step), Math.ceil(high / step)];
    if (top - bottom <= MAX_STEPS) {
      const steps = Math.max(top - bottom, 1);
      return { bottom: bottom * step, top: (bottom + steps) * step, step, steps };
    }
  }
  throw new Error("no step covers the values");
}

// The first of each month the time axis spans, thinned to at most MAX_MONTHS
function monthStarts(start: number, end: number) {
  const months: string[] = [];
  const month = new Date(start * DAY_MS);
  month.setUTCDate(1);
  if (dayNumber(month.toISOString().slice(0, 10)) < start) month.setUTCMonth(month.getUTCMonth() + 1);
  for (; dayNumber(month.toISOString().slice(0, 10)) <= end; month.setUTCMonth(month.getUTCMonth() + 1)) {
    months.push(month.toISOString().slice(0, 10));
  }
  const every = Math.ceil(months.length / MAX_MONTHS);
  return months.filter((_, i) => i % every === 0);
}

// Where everything on a chart goes for the range: All from the first point to today, otherwise 3 or 6 months back from
// today. Points, markers, lines and bands outside it are left out, a band starting before it cut at its edge. Steps draw a
// level as a stepped line, in pieces broken where it has no value, the step before the range held from its start. The
// points are joined by a line unless a trend is given, whose line is drawn through its own values in their place. A sloped
// band runs from its date, or the plot's start, to its end, as a shape of 4 corners taken into the value axis. Series
// are lines of their own, with no points to tap, All starting from the first day of any
export function lineChart({
  points,
  markers = [],
  lines = [],
  bands = [],
  steps = [],
  trend,
  series = [],
  slopedBand,
  wholeValues = false,
  range,
  today,
}: {
  points: ChartPoint[];
  markers?: ChartMarker[];
  lines?: ChartLine[];
  bands?: ChartBand[];
  steps?: ChartStep[];
  trend?: ChartTrendPoint[];
  series?: ChartSeries[];
  slopedBand?: ChartSlopedBand;
  wholeValues?: boolean;
  range: ChartRange;
  today: string;
}) {
  const dated = [...points, ...series.flatMap((line) => line.points)].map((point) => dayNumber(point.date));
  const earliest = dated.length ? Math.min(...dated) : dayNumber(today);
  let start = range === "all" ? earliest : dayNumber(monthsBefore(today, MONTHS_BACK[range]));
  let end = Math.max(dayNumber(today), ...dated);
  if (start === end) [start, end] = [start - LONE_DAY_PADDING, end + LONE_DAY_PADDING];
  const span = end - start;
  const xOf = (date: string) => (dayNumber(date) - start) / span;
  const inRange = (date: string) => dayNumber(date) >= start && dayNumber(date) <= end;

  const shown = points.filter((point) => inRange(point.date));
  // Each step's stretch of the plot, in days
  const held = steps.flatMap(({ date, value }, i) => {
    const next = steps[i + 1];
    const [from, to] = [Math.max(dayNumber(date), start), Math.min(next ? dayNumber(next.date) : end, end)];
    // The last on today itself still shows, as the line's end
    return to > from || (!next && to === from) ? [{ from, to, value }] : [];
  });
  const trendShown = (trend ?? []).filter((point) => inRange(point.date));
  const seriesShown = series.map(({ id, points: line }) => ({
    id,
    points: line.filter((point) => inRange(point.date)),
  }));
  // Its corners as days and values: the start at its lower rate, the end at its lower then higher, the start at its higher
  const bandCorners = (() => {
    if (!slopedBand) return [];
    const { from, value, perWeek } = slopedBand;
    const [left, right] = [Math.max(dayNumber(from), start), end];
    if (right <= left) return [];
    const at = (day: number, rate: number) => ({ day, value: value + (rate * (day - dayNumber(from))) / 7 });
    return [at(left, perWeek.min), at(right, perWeek.min), at(right, perWeek.max), at(left, perWeek.max)];
  })();
  const values = [
    ...shown.map((point) => point.value),
    ...held.flatMap(({ value }) => value ?? []),
    ...trendShown.map((point) => point.value),
    ...seriesShown.flatMap((line) => line.points.map((point) => point.value)),
    ...bandCorners.map((corner) => corner.value),
  ];
  const axis = values.length ? valueAxis(values, wholeValues) : null;
  const yOf = (value: number) => (axis ? (value - axis.bottom) / (axis.top - axis.bottom) : 0.5);
  const xs = shown.map((point) => xOf(point.date));
  // Each point's tap target runs halfway to its neighbours, the first's from the left edge, the last's to the right
  const edges = [0, ...xs.slice(1).map((x, i) => (xs[i]! + x) / 2), 1];

  return {
    points: shown.map((point, i) => ({
      id: point.id,
      x: xs[i]!,
      y: yOf(point.value),
      slot: { left: edges[i]!, width: edges[i + 1]! - edges[i]! },
    })),
    markers: markers.filter((marker) => inRange(marker.date)).map(({ id, date }) => ({ id, x: xOf(date) })),
    lines: lines.filter((line) => inRange(line.date)).map(({ id, date }) => ({ id, x: xOf(date) })),
    bands: bands.flatMap(({ id, from, to }) => {
      const [left, right] = [Math.max(dayNumber(from), start), Math.min(dayNumber(to) + 1, end)];
      return right > left ? [{ id, x: (left - start) / span, width: (right - left) / span }] : [];
    }),
    steps: held.reduce<{ x: number; y: number }[][]>((pieces, { from, to, value }, i) => {
      if (value === null) return pieces;
      const level = [
        { x: (from - start) / span, y: yOf(value) },
        { x: (to - start) / span, y: yOf(value) },
      ];
      // Joined to the step before when it ends where this starts
      const before = held[i - 1];
      if (before && before.value !== null && before.to === from) pieces.at(-1)!.push(...level);
      else pieces.push(level);
      return pieces;
    }, []),
    trend: trendShown.map(({ date, value }) => ({ x: xOf(date), y: yOf(value) })),
    joinsPoints: !trend,
    series: seriesShown.map(({ id, points: line }) => ({
      id,
      line: line.map(({ date, value }) => ({ x: xOf(date), y: yOf(value) })),
    })),
    slopedBand: bandCorners.map(({ day, value }) => ({ x: (day - start) / span, y: yOf(value) })),
    valueTicks: axis
      ? Array.from({ length: axis.steps + 1 }, (_, i) => ({
          at: i / axis.steps,
          value: tidy(axis.bottom + i * axis.step),
        }))
      : [],
    timeTicks: monthStarts(start, end).map((date) => ({ at: xOf(date), date })),
    // The dates the plot spans, for its words
    from: dateOf(start),
    to: dateOf(end),
  };
}

export type LineChartModel = ReturnType<typeof lineChart>;
