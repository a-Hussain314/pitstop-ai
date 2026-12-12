import { describe, expect, it } from 'vitest';
import { normalizePhone } from './phone';

// One format for storing AND searching: otherwise a registered caller is not recognised by caller ID
describe('normalizePhone', () => {
  it('turns every way of writing an Austrian number into one format', () => {
    expect(normalizePhone('0660 123 4567')).toBe('+436601234567');
    expect(normalizePhone('0043 660-123/4567')).toBe('+436601234567');
    expect(normalizePhone('+43 (660) 1234567')).toBe('+436601234567');
  });
});
