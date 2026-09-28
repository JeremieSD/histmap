import { describe, expect, it } from 'vitest';
import { formatDates, formatYear } from '../../src/years.js';

describe('formatYear', () => {
  it('uses BCE for year 0 and below (astronomical numbering)', () => {
    expect(formatYear(-489)).toBe('490 BCE');
    expect(formatYear(0)).toBe('1 BCE');
    expect(formatYear(-2999)).toBe('3000 BCE');
  });
  it('uses CE below 1000 and a plain number after', () => {
    expect(formatYear(1)).toBe('1 CE');
    expect(formatYear(999)).toBe('999 CE');
    expect(formatYear(1000)).toBe('1000');
    expect(formatYear(1850)).toBe('1850');
  });
});

describe('formatDates', () => {
  it('handles undated, point, open and closed ranges', () => {
    expect(formatDates(undefined, undefined)).toBe('Undated');
    expect(formatDates(null, null)).toBe('Undated');
    expect(formatDates(-489, -489)).toBe('490 BCE');
    expect(formatDates(1200, undefined)).toBe('1200 – present');
    expect(formatDates(1850, 1995)).toBe('1850 – 1995');
    expect(formatDates(-100, 50)).toBe('101 BCE – 50 CE');
  });
});
