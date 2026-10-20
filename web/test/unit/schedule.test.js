import { afterEach, describe, expect, it, vi } from 'vitest';
import { debounce, perFrame, trailing } from '../../src/schedule.js';

afterEach(() => vi.useRealTimers());

describe('perFrame', () => {
  it('runs once per frame, after the last call', () => {
    const frames = [];
    const calls = [];
    const f = perFrame(() => calls.push('run'), (cb) => frames.push(cb));
    f(); f(); f();
    expect(calls).toEqual([]);
    expect(frames.length).toBe(1);
    frames.shift()();
    expect(calls).toEqual(['run']);
    f();
    expect(frames.length).toBe(1);
  });
});

describe('trailing', () => {
  it('runs at most once per interval, and always runs the last call', () => {
    vi.useFakeTimers();
    let n = 0;
    const f = trailing(() => n++, 200);
    for (let i = 0; i < 50; i++) f();
    expect(n).toBe(0);
    vi.advanceTimersByTime(200);
    expect(n).toBe(1);
    f();
    vi.advanceTimersByTime(199);
    expect(n).toBe(1);
    vi.advanceTimersByTime(1);
    expect(n).toBe(2);
  });
});

describe('debounce', () => {
  it('runs once, `ms` after the last call of a burst', () => {
    vi.useFakeTimers();
    let n = 0;
    const f = debounce(() => n++, 250);
    for (let i = 0; i < 20; i++) {
      f();
      vi.advanceTimersByTime(50); // calls every 50 ms keep restarting the timer
    }
    expect(n).toBe(0);
    vi.advanceTimersByTime(199);
    expect(n).toBe(0);
    vi.advanceTimersByTime(1);
    expect(n).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(n).toBe(1);
  });

  it('flush runs at once and cancels the waiting call', () => {
    vi.useFakeTimers();
    let n = 0;
    const f = debounce(() => n++, 250);
    f();
    f.flush();
    expect(n).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(n).toBe(1);
  });
});
