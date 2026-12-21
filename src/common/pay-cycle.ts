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

export type PayCycle = {
  /** Year and 1-based month the cycle starts in. */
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

export function getPayCycle(
  date: Date,
  startDay: number,
  offsetMinutes = appUtcOffsetMinutes(),
): PayCycle {
  const offsetMs = offsetMinutes * 60 * 1000;
  const local = new Date(date.getTime() + offsetMs);

  let { year, monthIndex } = normalize(local.getUTCFullYear(), local.getUTCMonth());
  if (local.getUTCDate() < effectiveStartDay(year, monthIndex, startDay)) {
    ({ year, monthIndex } = normalize(year, monthIndex - 1));
  }
  const next = normalize(year, monthIndex + 1);

  const startDayOfMonth = effectiveStartDay(year, monthIndex, startDay);
  const start = new Date(Date.UTC(year, monthIndex, startDayOfMonth) - offsetMs);
  const end = new Date(
    Date.UTC(next.year, next.monthIndex, effectiveStartDay(next.year, next.monthIndex, startDay)) -
      offsetMs,
  );

  let label: string;
  if (startDay === 1) {
    label = `${MONTH_LONG[monthIndex]} ${year}`;
  } else {
    const lastDay = new Date(end.getTime() + offsetMs - DAY_MS);
    label = `${startDayOfMonth} ${MONTH_SHORT[monthIndex]} – ${lastDay.getUTCDate()} ${
      MONTH_SHORT[lastDay.getUTCMonth()]
    } ${lastDay.getUTCFullYear()}`;
  }

  return { year, month: monthIndex + 1, start, end, label };
}

export function localYear(date: Date, offsetMinutes = appUtcOffsetMinutes()) {
  return new Date(date.getTime() + offsetMinutes * 60 * 1000).getUTCFullYear();
}
