import { isWorkshopSlot } from '@/lib/time';

// The ONE booking rule, used by staff bookings, edits and AI requests.
// Returns what is wrong with this start time, or null if it can be booked.
// Each caller decides how to say it (staff: error toast, AI: a result the model explains).
export function bookingProblem(startsAt: Date): 'past' | 'outside_opening_hours' | null {
  if (startsAt.getTime() <= Date.now()) return 'past';
  if (!isWorkshopSlot(startsAt)) return 'outside_opening_hours'; // weekend, closed hour or not on the full hour
  return null;
}
