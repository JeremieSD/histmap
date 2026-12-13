import { describe, expect, it } from 'vitest';
import { formatDates, formatYear, parseYear } from '../../src/years.js';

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

describe('parseYear', () => {
  it('parses BCE, CE, plain and astronomical years and clamps to bounds', () => {
    expect(parseYear('44 BCE', -2999, 2026)).toBe(-43);
    expect(parseYear('1 bce', -2999, 2026)).toBe(0);
    expect(parseYear('490 BC', -2999, 2026)).toBe(-489);
    expect(parseYear('500 CE', -2999, 2026)).toBe(500);
    expect(parseYear('1453', -2999, 2026)).toBe(1453);
    expect(parseYear('-43', -2999, 2026)).toBe(-43);
    expect(parseYear('9999', -2999, 2026)).toBe(2026);
    expect(parseYear('5000 BCE', -2999, 2026)).toBe(-2999);
  });

  it('returns null for invalid inputs', () => {
    expect(parseYear('')).toBeNull();
    expect(parseYear('0 BCE')).toBeNull();
    expect(parseYear('abc')).toBeNull();
  });
});
