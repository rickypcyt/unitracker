import { describe, expect, it } from 'vitest';

import { lapActivityDates, lapSecondsBetween, lapSecondsByDay, splitLapByDay } from '@/shared/utils/lapDays';

// Local times, so the tests hold in any time zone
const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const lap = (started: string, ended: string | null, duration: string) => ({
  created_at: started,
  started_at: started,
  ended_at: ended,
  duration,
});

describe('splitLapByDay', () => {
  it('keeps a same-day session on its day', () => {
    const slices = splitLapByDay(lap(at(2026, 12, 9, 10), at(2026, 12, 9, 12), '02:00:00'));
    expect(slices).toHaveLength(1);
    expect(slices[0]!.date).toBe('2026-12-09');
    expect(slices[0]!.seconds).toBe(7200);
  });

  it('splits a session across midnight by the time on each day', () => {
    const slices = splitLapByDay(lap(at(2026, 12, 9, 23), at(2026, 12, 10, 2), '03:00:00'));
    expect(slices.map(s => s.date)).toEqual(['2026-12-09', '2026-12-10']);
    expect(slices[0]!.seconds).toBeCloseTo(3600);
    expect(slices[1]!.seconds).toBeCloseTo(7200);
  });

  it('spreads pauses evenly over the window', () => {
    // 4h window, 2h studied: half of the study time lands on each side of midnight
    const slices = splitLapByDay(lap(at(2026, 12, 9, 22), at(2026, 12, 10, 2), '02:00:00'));
    expect(slices[0]!.seconds).toBeCloseTo(3600);
    expect(slices[1]!.seconds).toBeCloseTo(3600);
  });

  it('assumes no pauses when the session has no end', () => {
    const slices = splitLapByDay(lap(at(2026, 12, 9, 23), null, '02:00:00'));
    expect(slices[0]!.seconds).toBeCloseTo(3600);
    expect(slices[1]!.seconds).toBeCloseTo(3600);
  });

  it('falls back to created_at and ignores empty sessions', () => {
    expect(splitLapByDay({ created_at: at(2026, 12, 9, 10), duration: '00:30:00' })[0]!.date).toBe('2026-12-09');
    expect(splitLapByDay(lap(at(2026, 12, 9, 10), at(2026, 12, 9, 11), '00:00:00'))).toEqual([]);
  });
});

describe('aggregates', () => {
  const laps = [
    lap(at(2026, 12, 9, 23), at(2026, 12, 10, 2), '03:00:00'),
    lap(at(2026, 12, 10, 9), at(2026, 12, 10, 10), '01:00:00'),
  ];

  it('totals seconds per day', () => {
    const byDay = lapSecondsByDay(laps);
    expect(byDay.get('2026-12-09')).toBeCloseTo(3600);
    expect(byDay.get('2026-12-10')).toBeCloseTo(3 * 3600);
  });

  it('totals seconds in a range', () => {
    expect(lapSecondsBetween(laps, new Date(2026, 11, 10), new Date(2026, 11, 11))).toBeCloseTo(3 * 3600);
  });

  it('gives one activity date per day studied', () => {
    expect(lapActivityDates(laps)).toHaveLength(3);
  });
});
