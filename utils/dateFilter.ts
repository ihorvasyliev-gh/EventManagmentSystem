/** The date filter: its ready-made periods, how it is named, and how it is kept in the address */
import { APP_LOCALE, formatLocalDate } from './date.ts';

/** `end` is exclusive (the midnight after the last day) */
export interface DateRange {
  start?: Date;
  end?: Date;
}

export const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** YYYY-MM-DD (a date input, the address) → local midnight; undefined when it isn't a real day */
export const parseDay = (value: string | null | undefined): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return formatLocalDate(date) === value ? date : undefined;
};

/** Today, this week (Monday to Sunday, like the calendar), this month and next month */
export const quickRanges = (now = new Date()): Array<{ label: string; start: Date; end: Date }> => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  return [
    { label: 'Today', start: today, end: addDays(today, 1) },
    { label: 'This week', start: monday, end: addDays(monday, 7) },
    { label: 'This month', start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) },
    { label: 'Next month', start: new Date(now.getFullYear(), now.getMonth() + 1, 1), end: new Date(now.getFullYear(), now.getMonth() + 2, 1) }
  ];
};

export const isSameRange = (a: DateRange | undefined, b: DateRange): boolean =>
  a?.start?.getTime() === b.start?.getTime() && a?.end?.getTime() === b.end?.getTime();

/** "This week", "22 Dec – 3 Jan", "From 22 Dec", "Until 3 Jan" (with the year when it isn't this one) */
export const rangeLabel = (range: DateRange, now = new Date()): string => {
  const quick = quickRanges(now).find((r) => isSameRange(range, r));
  if (quick) return quick.label;
  const day = (d: Date) => d.toLocaleDateString(APP_LOCALE, {
    day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
  });
  const last = range.end && addDays(range.end, -1);
  if (range.start && last) return day(range.start) === day(last) ? day(last) : `${day(range.start)} – ${day(last)}`;
  if (range.start) return `From ${day(range.start)}`;
  return last ? `Until ${day(last)}` : '';
};

/** The date filter from the address (?from=2026-12-22&to=2027-01-03, both days included) */
export const rangeFromParams = (params: URLSearchParams): DateRange | undefined => {
  const start = parseDay(params.get('from'));
  const last = parseDay(params.get('to'));
  if (!start && !last) return undefined;
  return { ...(start ? { start } : {}), ...(last ? { end: addDays(last, 1) } : {}) };
};

/** …and what the address says for it */
export const paramsOfRange = (range: DateRange | undefined): { from?: string; to?: string } => ({
  ...(range?.start ? { from: formatLocalDate(range.start) } : {}),
  ...(range?.end ? { to: formatLocalDate(addDays(range.end, -1)) } : {})
});

/** Whether an event is on at some point in the period: one that began before it still counts */
export const isInRange = (event: { date: Date; endDate?: Date }, range: DateRange | undefined): boolean => {
  const end = event.endDate && event.endDate > event.date ? event.endDate : event.date;
  return (!range?.start || end >= range.start) && (!range?.end || event.date < range.end);
};
