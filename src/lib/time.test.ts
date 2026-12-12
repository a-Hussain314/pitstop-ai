import { describe, expect, it } from 'vitest';
import { isWorkingDay, isWorkshopSlot, workshopTime } from './time';

// The server runs in UTC (Vercel), the workshop in Vienna: a mistake here books the wrong hour
describe('workshop time (Europe/Vienna)', () => {
  it('handles winter and summer time', () => {
    expect(workshopTime('2026-01-15', 10).toISOString()).toBe('2026-01-15T09:00:00.000Z'); // winter: UTC+1
    expect(workshopTime('2026-07-15', 10).toISOString()).toBe('2026-07-15T08:00:00.000Z'); // summer: UTC+2
  });

  it('is closed on weekends', () => {
    expect(isWorkingDay('2026-12-14')).toBe(true); // Monday
    expect(isWorkingDay('2026-12-12')).toBe(false); // Saturday
    expect(isWorkingDay('2026-12-13')).toBe(false); // Sunday
  });

  it('only accepts full hours within opening hours', () => {
    expect(isWorkshopSlot(workshopTime('2026-12-14', 8))).toBe(true); // first slot
    expect(isWorkshopSlot(workshopTime('2026-12-14', 16))).toBe(true); // last slot
    expect(isWorkshopSlot(workshopTime('2026-12-14', 7))).toBe(false);
    expect(isWorkshopSlot(workshopTime('2026-12-14', 17))).toBe(false);
    expect(isWorkshopSlot(new Date('2026-12-14T09:30:00.000Z'))).toBe(false); // 10:30 in Vienna
  });
});
