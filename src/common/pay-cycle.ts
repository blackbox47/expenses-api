const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_UTC_OFFSET_MINUTES = 360; // Asia/Dhaka, no DST

/**
 * Cycle boundaries are wall-clock dates in the user's timezone, which can differ
 * from the server's (UpCloud runs in UTC). Override with APP_UTC_OFFSET_MINUTES.
 */
export function appUtcOffsetMinutes() {
  const raw = process.env.APP_UTC_OFFSET_MINUTES;
  const value = raw === undefined || raw === '' ? NaN : Number(raw);
  return Number.isFinite(value) ? value : DEFAULT_UTC_OFFSET_MINUTES;
}

/**
 * How cycles are laid out: every cycle normally starts on `startDay`, but individual cycles can
 * start on a different date. `overrides` maps a cycle's normal start ("2026-12-25") to the
 * date it actually started ("2026-12-22"). A cycle always ends the day before the next starts.
 */
export type CycleRule = {
  startDay: number;
  overrides: Record<string, string>;
};

export type PayCycle = {
  /** Normal (un-adjusted) start date, "YYYY-MM-DD"; identifies the cycle. */
  key: string;
  /** Year and 1-based month the cycle normally starts in. */
  year: number;
  month: number;
  /** Inclusive start instant. */
  start: Date;
  /** Exclusive end instant (start of the next cycle). */
  end: Date;
  label: string;
};

function daysInMonth(year: number, monthIndex: number) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Start days of 29–31 fall back to the month's last day in shorter months. */
function effectiveStartDay(year: number, monthIndex: number, startDay: number) {
  return Math.min(startDay, daysInMonth(year, monthIndex));
}

function normalize(year: number, monthIndex: number) {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return { year: date.getUTCFullYear(), monthIndex: date.getUTCMonth() };
}

/** "YYYY-MM-DD" for a UTC-midnight timestamp that represents a local calendar day. */
function isoDay(dayMs: number) {
  return new Date(dayMs).toISOString().slice(0, 10);
}

/** Parses "YYYY-MM-DD" to a UTC-midnight timestamp, or NaN. */
export function parseIsoDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) || isoDay(ms) !== value ? NaN : ms;
}

/** Normal start of the cycle beginning in (year, monthIndex), as a UTC-midnight local day. */
function nominalStart(year: number, monthIndex: number, startDay: number) {
  const n = normalize(year, monthIndex);
  return Date.UTC(n.year, n.monthIndex, effectiveStartDay(n.year, n.monthIndex, startDay));
}

function actualStart(year: number, monthIndex: number, rule: CycleRule) {
  const nominal = nominalStart(year, monthIndex, rule.startDay);
  const override = rule.overrides[isoDay(nominal)];
  const parsed = override ? parseIsoDay(override) : NaN;
  return Number.isNaN(parsed) ? nominal : parsed;
}

function buildCycle(year: number, monthIndex: number, rule: CycleRule, offsetMs: number): PayCycle {
  const n = normalize(year, monthIndex);
  const nominal = nominalStart(n.year, n.monthIndex, rule.startDay);
  const startDay = actualStart(n.year, n.monthIndex, rule);
  const endDay = actualStart(n.year, n.monthIndex + 1, rule);
  const lastDay = new Date(endDay - DAY_MS);
  const first = new Date(startDay);
  const adjusted = startDay !== nominal || endDay !== nominalStart(n.year, n.monthIndex + 1, rule.startDay);

  const label =
    rule.startDay === 1 && !adjusted
      ? `${MONTH_LONG[n.monthIndex]} ${n.year}`
      : `${first.getUTCDate()} ${MONTH_SHORT[first.getUTCMonth()]} – ${lastDay.getUTCDate()} ${
          MONTH_SHORT[lastDay.getUTCMonth()]
        } ${lastDay.getUTCFullYear()}`;

  return {
    key: isoDay(nominal),
    year: n.year,
    month: n.monthIndex + 1,
    start: new Date(startDay - offsetMs),
    end: new Date(endDay - offsetMs),
    label,
  };
}

export function getPayCycle(
  date: Date,
  rule: CycleRule,
  offsetMinutes = appUtcOffsetMinutes(),
): PayCycle {
  const offsetMs = offsetMinutes * 60 * 1000;
  const local = new Date(date.getTime() + offsetMs);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());

  // The normal cycle containing the day; an adjusted boundary can only move it to a neighbour.
  let { year, monthIndex } = normalize(local.getUTCFullYear(), local.getUTCMonth());
  if (day < nominalStart(year, monthIndex, rule.startDay)) {
    ({ year, monthIndex } = normalize(year, monthIndex - 1));
  }
  for (const delta of [0, -1, 1]) {
    const start = actualStart(year, monthIndex + delta, rule);
    const end = actualStart(year, monthIndex + delta + 1, rule);
    if (day >= start && day < end) {
      return buildCycle(year, monthIndex + delta, rule, offsetMs);
    }
  }
  return buildCycle(year, monthIndex, rule, offsetMs);
}

/**
 * Checks that `startDate` can be the start of the cycle normally starting on `key`: it must stay
 * strictly between the neighbouring cycles' starts so every day still belongs to one cycle.
 * Returns an error message, or null when valid.
 */
export function validateCycleOverride(rule: CycleRule, key: string, startDate: string) {
  const keyMs = parseIsoDay(key);
  const dateMs = parseIsoDay(startDate);
  if (Number.isNaN(keyMs)) return '`cycleKey` must be a YYYY-MM-DD date';
  if (Number.isNaN(dateMs)) return '`startDate` must be a YYYY-MM-DD date';

  const keyDate = new Date(keyMs);
  const year = keyDate.getUTCFullYear();
  const monthIndex = keyDate.getUTCMonth();
  if (nominalStart(year, monthIndex, rule.startDay) !== keyMs) {
    return `${key} is not the normal start of a cycle for salary day ${rule.startDay}`;
  }

  // Staying inside the neighbours' normal starts too keeps lookups to adjacent cycles.
  const others: CycleRule = { ...rule, overrides: { ...rule.overrides } };
  delete others.overrides[key];
  const previousStart = Math.max(
    actualStart(year, monthIndex - 1, others),
    nominalStart(year, monthIndex - 1, rule.startDay),
  );
  const nextStart = Math.min(
    actualStart(year, monthIndex + 1, others),
    nominalStart(year, monthIndex + 1, rule.startDay),
  );
  if (dateMs <= previousStart || dateMs >= nextStart) {
    return `The cycle must start after ${isoDay(previousStart)} and before ${isoDay(nextStart)}`;
  }
  return null;
}

export function localYear(date: Date, offsetMinutes = appUtcOffsetMinutes()) {
  return new Date(date.getTime() + offsetMinutes * 60 * 1000).getUTCFullYear();
}
