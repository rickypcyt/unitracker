import { describe, expect, it } from 'vitest';
import { format } from 'date-fns';
import { parseNaturalDate } from './parseNaturalDate';

// Thursday 3 Dec 2026, 10:00
const NOW = new Date(2026, 11, 3, 10, 0);
const p = (s: string) => {
  const r = parseNaturalDate(s, NOW);
  return r ? `${format(r.date, 'yyyy-MM-dd')}${r.time ? ` ${r.time}` : ''}` : null;
};

describe('parseNaturalDate', () => {
  it('relative words (en/es)', () => {
    expect(p('today')).toBe('2026-12-03');
    expect(p('tomorrow')).toBe('2026-12-04');
    expect(p('mañana')).toBe('2026-12-04');
    expect(p('pasado mañana')).toBe('2026-12-05');
    expect(p('next week')).toBe('2026-12-07');
  });

  it('offsets', () => {
    expect(p('in 3 days')).toBe('2026-12-06');
    expect(p('en 2 semanas')).toBe('2026-12-17');
    expect(p('+10')).toBe('2026-12-13');
  });

  it('weekdays', () => {
    expect(p('friday')).toBe('2026-12-04');
    expect(p('el viernes')).toBe('2026-12-04');
    expect(p('thursday')).toBe('2026-12-03');
    expect(p('next thursday')).toBe('2026-12-10');
  });

  it('explicit dates', () => {
    expect(p('15/12')).toBe('2026-12-15');
    expect(p('1/1')).toBe('2027-01-01');
    expect(p('15 dec')).toBe('2026-12-15');
    expect(p('15 de diciembre')).toBe('2026-12-15');
    expect(p('jan 20 2027')).toBe('2027-01-20');
    expect(p('20')).toBe('2026-12-20');
    expect(p('2')).toBe('2027-01-02');
    expect(p('31/02')).toBeNull();
  });

  it('times', () => {
    expect(p('tomorrow 5pm')).toBe('2026-12-04 17:00');
    expect(p('mañana a las 6')).toBe('2026-12-04 18:00');
    expect(p('friday 9:30')).toBe('2026-12-04 09:30');
    expect(p('5pm')).toBe('2026-12-03 17:00');
    expect(p('9am')).toBe('2026-12-04 09:00');
  });

  it('rejects garbage', () => {
    expect(p('banana')).toBeNull();
    expect(p('')).toBeNull();
  });
});
