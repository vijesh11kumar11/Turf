// @ts-nocheck
import { hourLabel12, isValidISODate, buildTodayRanges, buildRangesFromHours, contiguousGroups, idxToLabel } from '../utils/slots';

describe('slots utils', () => {
  test('hourLabel12 formats AM/PM', () => {
    expect(hourLabel12(0)).toBe('12 AM');
    expect(hourLabel12(12)).toBe('12 PM');
    expect(hourLabel12(15)).toBe('3 PM');
  });

  test('isValidISODate strict YYYY-MM-DD', () => {
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2024-2-9')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  test('contiguousGroups and idxToLabel', () => {
    const groups = contiguousGroups([1,2,3, 7,8]);
    expect(groups).toEqual([[1,2,3],[7,8]]);
    expect(idxToLabel(0)).toBe('12 AM');
    expect(idxToLabel(1)).toBe('12:30 AM');
  });

  test('buildTodayRanges merges 30-min indices', () => {
    // 00:00-01:00 and 02:30-04:00
    expect(buildTodayRanges([0,1, 5,6,7])).toEqual([
      { start: '00:00', end: '01:00' },
      { start: '02:30', end: '04:00' },
    ]);
  });

  test('buildRangesFromHours merges hours', () => {
    expect(buildRangesFromHours([0,1,2, 5,6])).toEqual([
      { start: '00:00', end: '03:00' },
      { start: '05:00', end: '07:00' },
    ]);
  });
});
