/**
 * True when `now` is inside the window: starts <= now < ends. A null end means
 * the window never closes. Mirrors the SQL rule that selects announcements.
 */
export function isWithinWindow(
  startsAt: string,
  endsAt: string | null,
  now: Date,
): boolean {
  const start = Date.parse(startsAt);
  if (Number.isNaN(start)) return false;
  const t = now.getTime();
  if (t < start) return false;
  if (endsAt === null) return true;
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return false;
  return t < end;
}

/**
 * The park keeps Philippine time all year (UTC+8, no daylight saving), so the
 * admin shows and reads announcement times in it whatever the device's clock.
 */
const PHILIPPINE_OFFSET_MINUTES = 8 * 60;

/**
 * An ISO timestamp as the value of a `datetime-local` input: the date and
 * time in the Philippines (UTC+8) to the minute ("2026-12-01T09:30"). Empty
 * when the timestamp cannot be read.
 */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() + PHILIPPINE_OFFSET_MINUTES * 60_000);
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    `${shifted.getUTCFullYear()}-${two(shifted.getUTCMonth() + 1)}-${two(shifted.getUTCDate())}` +
    `T${two(shifted.getUTCHours())}:${two(shifted.getUTCMinutes())}`
  );
}

/** True when the digits of "YYYY-MM-DDTHH:MM[:SS]" name a day and time that exist. */
function isRealDateTime(value: string): boolean {
  const [year, month, day, hour, minute, second = 0] = value
    .slice(0, 19)
    .split(/[-T:]/)
    .map(Number);
  if (hour > 23 || minute > 59 || second > 59) return false;
  // Date rolls 30 February over to 2 March: a real day comes back unchanged.
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

const DATE_TIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/**
 * The instant (milliseconds) a form value stands for, NaN when it is empty or
 * unreadable. A `datetime-local` value ("2026-12-01T09:30") has no zone and is
 * read as Philippine time (UTC+8), the inverse of `toDateTimeLocal`; a value
 * that carries its own zone, or is anything else `Date` reads, is left to
 * `Date`.
 */
export function fromDateTimeLocal(value: string): number {
  if (value === "") return Number.NaN;
  if (!DATE_TIME_LOCAL.test(value)) return Date.parse(value);
  if (!isRealDateTime(value)) return Number.NaN;
  // Add the seconds the input leaves out, then the Philippine offset.
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  return Date.parse(`${withSeconds}+08:00`);
}
