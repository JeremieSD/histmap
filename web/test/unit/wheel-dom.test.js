// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { wheelName } from '../../src/panel-model.js';
import { nameSide, openWheel } from '../../src/ui.js';
import { wheelLayout } from '../../src/wheel.js';

const items = (n) => wheelLayout(n).map((at, k) => ({ name: `Place ${k}`, dates: k === 0 ? null : '1500', color: '#fff', at }));

describe('nameSide', () => {
  it('writes the name outwards from the click point', () => {
    expect(nameSide({ x: 0, y: -48 })).toBe('top');
    expect(nameSide({ x: 0, y: 48 })).toBe('bottom');
    expect(nameSide({ x: 30, y: 10 })).toBe('right');
    expect(nameSide({ x: -30, y: -10 })).toBe('left');
  });
});

describe('wheelName', () => {
  it('gives the label (else the title) and the dates, no dates for an undated item', () => {
    expect(wheelName({ label: 'Taiyuan', title: 'Taiyuan, Shanxi', s: 1500 }).name).toBe('Taiyuan');
    expect(wheelName({ title: 'Jinci' }).dates).toBeNull();
  });
});

describe('openWheel', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="wheel" hidden></div>';
  });

  it('with one ring, each item shows its name next to its dot and there is no list', () => {
    openWheel({ x: 200, y: 200 }, items(3), 0, () => {});
    const names = [...document.querySelectorAll('#wheel .wheel-item .wheel-name')];
    expect(names.map((n) => n.firstChild.textContent)).toEqual(['Place 0', 'Place 1', 'Place 2']);
    expect(names[0].dataset.side).toBe('top');
    expect(document.querySelector('#wheel .wheel-list')).toBeNull();
    expect(document.querySelectorAll('#wheel .wheel-item')[1].getAttribute('aria-label')).toBe('Place 1 · 1500');
  });

  it('with two rings, a list gives the names and a row click picks its item', () => {
    const onPick = vi.fn();
    openWheel({ x: 100, y: 200 }, items(14), 0, onPick);
    expect(document.querySelector('#wheel .wheel-item .wheel-name')).toBeNull();
    const rows = document.querySelectorAll('#wheel .wheel-list .wheel-row');
    expect(rows).toHaveLength(14);
    rows[5].click();
    expect(onPick).toHaveBeenCalledWith(5);
  });
});
