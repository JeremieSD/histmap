// @vitest-environment jsdom
// The two handles keep their years: a drag of one handle does not move the other (`presets_not_reachable` in
// proofs/Histmap/Dates.lean: the slider has no position for the year 499).
import { beforeEach, describe, expect, it } from 'vitest';
import { bindSlider } from '../../src/ui.js';

describe('bindSlider', () => {
  beforeEach(() => {
    document.body.innerHTML = '<input id="from" type="range" min="0"><input id="to" type="range" min="0"><span id="from-label"></span><span id="to-label"></span>';
  });

  it('keeps the end of a button window when the other handle moves', () => {
    const seen = [];
    const slider = bindSlider(-2999, 2026, (lo, hi) => seen.push([lo, hi]), () => {});
    slider.setRange(-2999, 499);
    const from = document.getElementById('from');
    from.value = '100';
    from.dispatchEvent(new Event('input'));
    expect(seen.at(-1)[1]).toBe(499);
    expect(seen.at(-1)[0]).toBeGreaterThan(-2999);
  });

  it('keeps both ends when an input event comes with no move', () => {
    const seen = [];
    const slider = bindSlider(-2999, 2026, (lo, hi) => seen.push([lo, hi]), () => {});
    slider.setRange(500, 1499);
    document.getElementById('to').dispatchEvent(new Event('input'));
    expect(seen.at(-1)).toEqual([500, 1499]);
  });

  it('gives one year when a handle lands on the position of the other', () => {
    const seen = [];
    bindSlider(1500, 1783, (lo, hi) => seen.push([lo, hi]), () => {});
    const from = document.getElementById('from');
    from.value = document.getElementById('to').value;
    from.dispatchEvent(new Event('input'));
    expect(seen.at(-1)).toEqual([1783, 1783]);
  });

  it('gives the smaller year first when the handles cross', () => {
    const seen = [];
    bindSlider(1000, 1500, (lo, hi) => seen.push([lo, hi]), () => {});
    const from = document.getElementById('from');
    from.value = '1000';
    from.dispatchEvent(new Event('input'));
    expect(seen.at(-1)[0]).toBe(1500);
  });

  it('allows clicking a year label to enter an exact year', () => {
    const seen = [];
    let released = 0;
    bindSlider(1000, 1800, (lo, hi) => seen.push([lo, hi]), () => { released++; });
    document.getElementById('from-label').click();
    const edit = document.querySelector('#from-label input.year-edit');
    expect(edit).not.toBeNull();
    edit.value = '44 BCE';
    edit.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(seen.at(-1)).toEqual([-43, 1800]);
    expect(released).toBe(1);
    expect(document.getElementById('from-label').textContent).toBe('44 BCE');
  });

  it('positions and drags the highlighted active range bar', () => {
    document.body.innerHTML = '<div class="ranges"><div id="range-fill"></div><input id="from" type="range" min="0"><input id="to" type="range" min="0"></div><span id="from-label"></span><span id="to-label"></span>';
    const track = document.querySelector('.ranges');
    track.getBoundingClientRect = () => ({ left: 0, width: 1000, top: 0, height: 26, right: 1000, bottom: 26 });
    const seen = [];
    let released = 0;
    bindSlider(1000, 1500, (lo, hi) => seen.push([lo, hi]), () => { released++; });
    const fill = document.getElementById('range-fill');
    expect(fill.style.left).toBe('45%');
    expect(fill.style.width).toBe('15%');
    fill.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 500, bubbles: true }));
    fill.dispatchEvent(new MouseEvent('pointermove', { clientX: 650, bubbles: true }));
    fill.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    expect(seen.at(-1)).toEqual([1500, 1800]);
    expect(released).toBe(1);
    expect(fill.style.left).toBe('60%');
  });
});