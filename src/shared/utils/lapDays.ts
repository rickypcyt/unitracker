import type { Lap } from '@/schemas/lap';
import { durationToSeconds } from '@/shared/utils/timeUtils';

/**
 * Which day(s) a study session's time belongs to.
 *
 * A session counts its study time on the local calendar days it actually ran: one from 23:00
 * to 02:00 gives 1h to the first day and 2h to the next, instead of all 3h to the day it
 * started. Every stat that buckets study time by day, week, month or year goes through here,
 * so charts, totals and streaks always agree.
 *
 * The active time is the session's `duration` (pauses excluded). Pauses are not stored with
 * the session, so the active time is spread over the wall-clock window [started_at, ended_at]
 * in proportion to how much of that window falls on each day.
 */

type LapTimes = Pick<Lap, 'created_at' | 'duration'> & Partial<Pick<Lap, 'started_at' | 'ended_at'>>;

export interface DaySlice {
  /** Local calendar day, `YYYY-MM-DD` */
  date: string;
  /** Where this slice starts: the session start on its first day, local midnight after that */
  start: Date;
  /** Active study seconds on this day (may be fractional) */
  seconds: number;
}

export const localDayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const nextLocalMidnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/** When the session started: `started_at`, or the row's creation time for older rows. */
export const lapStart = (lap: Pick<Lap, 'created_at'> & Partial<Pick<Lap, 'started_at'>>): Date | null => {
  const raw = lap.started_at || lap.created_at;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function splitLapByDay(lap: LapTimes): DaySlice[] {
  const active = durationToSeconds(lap.duration);
  const start = lapStart(lap);
  if (!start || active <= 0) return [];

  // Unfinished or inconsistent rows (no end, or an end too early for the time studied):
  // assume the session ran without pauses from its start.
  let end = lap.ended_at ? new Date(lap.ended_at) : null;
  if (!end || Number.isNaN(end.getTime()) || (end.getTime() - start.getTime()) / 1000 < active) {
    end = new Date(start.getTime() + active * 1000);
  }

  const wall = (end.getTime() - start.getTime()) / 1000;
  const slices: DaySlice[] = [];
  for (let cursor = start; cursor < end; ) {
    const midnight = nextLocalMidnight(cursor);
    const sliceEnd = midnight < end ? midnight : end;
    const share = (sliceEnd.getTime() - cursor.getTime()) / 1000 / wall;
    slices.push({ date: localDayKey(cursor), start: cursor, seconds: active * share });
    cursor = sliceEnd;
  }
  return slices;
}

/** Active study seconds per local day (`YYYY-MM-DD`), across all sessions. */
export function lapSecondsByDay(laps: readonly LapTimes[]): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const lap of laps) {
    for (const slice of splitLapByDay(lap)) {
      byDay.set(slice.date, (byDay.get(slice.date) ?? 0) + slice.seconds);
    }
  }
  return byDay;
}

/** Active study seconds that fall in [from, to), with from/to at local midnights. */
export function lapSecondsBetween(laps: readonly LapTimes[], from: Date, to: Date): number {
  let total = 0;
  for (const lap of laps) {
    for (const slice of splitLapByDay(lap)) {
      if (slice.start >= from && slice.start < to) total += slice.seconds;
    }
  }
  return total;
}

/** One timestamp per day each session studied on: feed for streaks. */
export const lapActivityDates = (laps: readonly LapTimes[]): string[] =>
  laps.flatMap(lap => splitLapByDay(lap).map(slice => slice.start.toISOString()));
