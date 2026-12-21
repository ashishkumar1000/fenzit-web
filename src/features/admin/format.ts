/** Display formatting for the console. The wire carries ISO timestamps and
 *  YYYY-MM-DD dates; every rendering decision lives here so the sections
 *  stay declarative. */

const WHEN = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DAY_WITH_WEEKDAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DAY_LONG = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Parses a real YYYY-MM-DD calendar day at UTC midnight. Shape-only dates
 *  like 2026-02-30 return null instead of letting Date roll to 2 Mar. */
function parseCalendarDay(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const at = new Date(Date.UTC(year, month - 1, date));
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== date) {
    return null;
  }
  return at;
}

/** An ISO timestamp as "19 Oct, 3:24 pm". Null-safe: "—" when unknown. */
export function fmtWhen(iso: string | null): string {
  if (iso === null) return "—";
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "—" : WHEN.format(at);
}

/** An ISO timestamp's clock time alone — "11:48 pm", in India time like the
 *  rest of payroll (the day lives in the row's date heading). ICU renders the
 *  meridiem as "PM" in some engines and "pm" in others; the console's copy is
 *  lowercase, so it is pinned here. */
const TIME_ONLY = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

export function fmtTime(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "—";
  return TIME_ONLY.format(at).replace(/ (AM|PM)$/, (_match, meridiem: string) => {
    return ` ${meridiem.toLowerCase()}`;
  });
}

/** A timestamp's own day in India time, as a list's date heading —
 *  "Thu, 19 Nov 2026". A change made at 00:30 IST belongs to that IST day,
 *  whatever the reader's browser zone says. */
const DAY_HEADING = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function fmtDayHeading(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : DAY_HEADING.format(at);
}

/** The India-time calendar day a timestamp falls on, as YYYY-MM-DD — the
 *  grouping key for the payroll history, never shown. */
const DAY_KEY = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function dayKey(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : DAY_KEY.format(at);
}

const IST_DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/** A UTC instant shown as a day in India time (subscription end dates). */
export function fmtIstDay(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : IST_DAY.format(at);
}

/** The India-time calendar day of a UTC instant, as YYYY-MM-DD for a date field. */
export function istDateInput(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(at);
}

/** Today's calendar date in IST, as YYYY-MM-DD. Report windows are IST days
 *  on the server, so the client builds its preset windows with these helpers
 *  instead of the browser's local clock. */
const IST_DATE_INPUT = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function istToday(): string {
  return IST_DATE_INPUT.format(new Date());
}

/** The IST calendar date `days` days from now (negative for the past). */
export function istShifted(days: number): string {
  return IST_DATE_INPUT.format(new Date(Date.now() + days * 86400000));
}

/** The first day of an IST month, `offset` months from the current one. */
export function istFirstOfMonth(offset = 0): string {
  const [year, month] = istToday().split("-").map(Number);
  const shifted = month - 1 + offset;
  const nextYear = year + Math.floor(shifted / 12);
  const nextMonth = (((shifted % 12) + 12) % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

/** The last day of the IST month before the current one. */
export function istEndOfLastMonth(): string {
  const [year, month] = istToday().split("-").map(Number);
  // Midnight UTC of the first of this month minus one day is the last day of
  // the previous month; formatting it in UTC keeps the calendar day exact.
  const day = new Date(Date.UTC(year, month - 1, 0));
  return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(day);
}

/** A YYYY-MM-DD date as "19 Oct 2026". Anything else passes through. */
export function fmtDay(day: string): string {
  const at = parseCalendarDay(day);
  return at === null ? day : DAY.format(at);
}

/** The chart axis' short tick — "23 Oct", no year (the exec dashboard's
 *  x-labels). Anything else passes through. */
const DAY_MONTH = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function fmtDayMonth(day: string): string {
  const at = parseCalendarDay(day);
  return at === null ? day : DAY_MONTH.format(at);
}

/** A YYYY-MM-DD date with its weekday — "Mon, 23 Nov 2026", the day
 *  modal's return-date chip. Anything else passes through. */
export function fmtDayWithWeekday(day: string): string {
  const at = parseCalendarDay(day);
  return at === null ? day : DAY_WITH_WEEKDAY.format(at);
}

/** A YYYY-MM-DD date spoken in full — "Wednesday, 18 Nov 2026", the day
 *  modal's title. Anything else passes through. */
export function fmtDayLong(day: string): string {
  const at = parseCalendarDay(day);
  return at === null ? day : DAY_LONG.format(at);
}

/** A phone in the +91 98765 43210 shape the app shows everywhere. */
export function fmtPhone(countryCode: string, phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, "");
  const grouped = digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
  return `+${countryCode.replace("+", "")} ${grouped}`;
}

/** Metres as a person reads them: whole metres below a kilometre, one decimal
 *  in kilometres above. */
export function fmtDistance(metres: number | null): string {
  if (metres === null) return "—";
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  return `${Math.round(metres)} m`;
}

/** A wait the person reads, not the machine: hours below a day, whole days
 *  after — "waiting 42 h" reads as noise, "waiting 2 d" as a fact. */
export function waitLabel(hours: number): string {
  if (hours < 1) return "<1 h";
  if (hours < 24) return `${hours} h`;
  // Floor, not round: 36 hours is one whole day plus more — "2 d" would
  // overstate the wait by up to 12 hours.
  return `${Math.floor(hours / 24)} d`;
}

/** Postgres daterange text (`{2026-10-23}` or `{2026-10-23,2026-10-25}`, with
 *  any bracket style) as readable date(s). */
export function fmtDateRange(text: string | null): string {
  if (text === null) return "—";
  const inner = text
    .replace(/^[{[]/, "")
    .replace(/[}\]]$/, "")
    .trim();
  if (inner === "") return "—";
  const days = inner.split(",").map((part) => fmtDay(part.trim()));
  return days.length >= 2 ? `${days[0]} – ${days[1]}` : days[0];
}
