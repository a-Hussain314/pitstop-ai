import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workshopTime } from '@/lib/time';
import { bookingProblem } from './rules';

// The ONE booking rule (staff, chat and phone all use it): the last guard before the database
describe('bookingProblem', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00.000Z')); // "now" = Monday 13:00 in Vienna
  });
  afterEach(() => vi.useRealTimers());

  it('accepts a future weekday slot', () => {
    expect(bookingProblem(workshopTime('2026-12-15', 10))).toBeNull();
  });

  it('rejects the past', () => {
    expect(bookingProblem(workshopTime('2026-12-14', 9))).toBe('past');
  });

  it('rejects weekends and closed hours, even if the AI asks for them', () => {
    expect(bookingProblem(workshopTime('2026-12-19', 10))).toBe('outside_opening_hours'); // Saturday
    expect(bookingProblem(workshopTime('2026-12-15', 18))).toBe('outside_opening_hours');
  });
});
