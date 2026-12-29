import { describe, expect, it } from 'vitest';

import { findDuplicate, toTaskTimestamp, normalizeText, titleOverlap, type ExistingTaskLite } from './aiTaskMatching';

const existing: ExistingTaskLite[] = [
  { id: '1', title: 'Parcial TW HTML y CSS', assignment: 'TW', deadline: '2026-12-10' },
  { id: '2', title: 'Entregar ejercicios', assignment: 'TW', deadline: '2026-12-04' },
  { id: '3', title: 'Parcial ATW temas 3 y 4', assignment: 'ATW', deadline: '2026-12-14' },
];

describe('normalizeText', () => {
  it('strips accents, case and punctuation', () => {
    expect(normalizeText('  Teoría – TW!! ')).toBe('teoria tw');
  });
});

describe('titleOverlap', () => {
  it('ignores stopwords and word order', () => {
    expect(titleOverlap('Parcial de HTML y CSS', 'CSS HTML parcial')).toBe(1);
  });
});

describe('findDuplicate', () => {
  it('matches a reworded task with same subject and date', () => {
    const dup = findDuplicate({ title: 'Parcial de TW (HTML y CSS)', subject: 'TW', deadline: '2026-12-10' }, existing);
    expect(dup?.id).toBe('1');
  });

  it('does not match a different date', () => {
    expect(findDuplicate({ title: 'Parcial TW HTML y CSS', subject: 'TW', deadline: '2026-12-17' }, existing)).toBeNull();
  });

  it('does not match a different subject on the same date', () => {
    expect(findDuplicate({ title: 'Parcial temas 3 y 4', subject: 'Física', deadline: '2026-12-14' }, existing)).toBeNull();
  });

  it('does not confuse TW with ATW tasks that share words', () => {
    expect(findDuplicate({ title: 'Parcial teoría completa', subject: 'TW', deadline: '2026-12-14' }, existing)).toBeNull();
  });

  it('matches across accents and ISO timestamps', () => {
    const dup = findDuplicate(
      { title: 'Entregar los ejercicios', subject: 'tw', deadline: '2026-12-04' },
      [{ ...existing[1]!, deadline: '2026-12-04T00:00:00+00:00' }],
    );
    expect(dup?.id).toBe('2');
  });
});

describe('task times', () => {
  const existing = [{ id: '1', title: 'Clase TW', assignment: 'TW', deadline: '2026-12-04', startTime: '10:00' }];
  const proposed = { title: 'Clase TW', subject: 'TW', deadline: '2026-12-04' };

  it('treats the same title and day at another time as a different task', () => {
    expect(findDuplicate({ ...proposed, startTime: '16:00' }, existing)).toBeNull();
    expect(findDuplicate({ ...proposed, startTime: '10:00' }, existing)?.id).toBe('1');
    expect(findDuplicate(proposed, existing)?.id).toBe('1');
  });

  it('stores the wall-clock time, and nothing without a date or a time', () => {
    expect(toTaskTimestamp('2026-12-04', '10:00')).toBe('2026-12-04 10:00:00+00');
    expect(toTaskTimestamp(null, '10:00')).toBeNull();
    expect(toTaskTimestamp('2026-12-04', null)).toBeNull();
  });
});
