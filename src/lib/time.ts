import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

// The ONE place that knows where the workshop is and when it is open.
// Next step (README): move opening hours to an opening_hours table per workshop.
export const WORKSHOP_TZ = 'Europe/Vienna';
export const OPEN_HOUR = 8; // first slot 08:00
export const CLOSE_HOUR = 17; // last slot 16:00 (1-hour slots)
const WORKING_DAYS = [1, 2, 3, 4, 5]; // Mon–Fri (ISO weekday: 1 = Monday, 7 = Sunday)

// "2026-12-10" + 10 → the exact moment when it is 10:00 in Vienna on that day.
// Same result on any server (Vercel = UTC, your PC = Vienna); summer/winter time handled by the library.
export function workshopTime(date: string, hour: number): Date {
  const hh = String(hour).padStart(2, '0');
  return fromZonedTime(`${date}T${hh}:00:00`, WORKSHOP_TZ);
}

// Is this date ("2026-12-10") a day the workshop is open?
export function isWorkingDay(date: string): boolean {
  const isoWeekday = Number(formatInTimeZone(workshopTime(date, 12), WORKSHOP_TZ, 'i'));
  return WORKING_DAYS.includes(isoWeekday);
}
