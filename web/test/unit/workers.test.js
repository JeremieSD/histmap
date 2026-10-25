import { describe, expect, it } from 'vitest';
import { workerCountFor } from '../../src/workers.js';

describe('workerCountFor', () => {
  it('takes half the logical processors, at least 1 and at most 4', () => {
    expect([1, 2, 3, 4, 6, 8, 16, 64].map(workerCountFor)).toEqual([1, 1, 1, 2, 3, 4, 4, 4]);
  });

  it('takes 2 when the browser does not tell the number of processors', () => {
    expect(workerCountFor(undefined)).toBe(2);
  });
});
