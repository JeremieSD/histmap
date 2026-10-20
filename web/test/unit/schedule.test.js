import { afterEach, describe, expect, it, vi } from 'vitest';
import { debounce, perFrame, throttle, trailing } from '../../src/schedule.js';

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

describe('throttle', () => {
  it('runs the first call at once', () => {
    vi.useFakeTimers();
    const calls = [];
    const f = throttle((x) => calls.push(x), 120);
    f(1);
    expect(calls).toEqual([1]);
  });

  it('runs at most once per interval, the trailing call with the last arguments', () => {
    vi.useFakeTimers();
    const calls = [];
    const f = throttle((x) => calls.push(x), 120);
    f(1);
    f(2);
    f(3);
    expect(calls).toEqual([1]);
    vi.advanceTimersByTime(119);
    expect(calls).toEqual([1]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual([1, 3]);
    f(4); // the interval of the trailing call is still running
    expect(calls).toEqual([1, 3]);
    vi.advanceTimersByTime(120);
    expect(calls).toEqual([1, 3, 4]);
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual([1, 3, 4]);
    f(5); // a new burst starts at once
    expect(calls).toEqual([1, 3, 4, 5]);
  });

  it('flush runs a waiting call at once and nothing more without new calls', () => {
    vi.useFakeTimers();
    const calls = [];
    const f = throttle((x) => calls.push(x), 120);
    f(1);
    f(2);
    f.flush();
    expect(calls).toEqual([1, 2]);
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual([1, 2]);
    f.flush(); // nothing waits
    expect(calls).toEqual([1, 2]);
  });
});
