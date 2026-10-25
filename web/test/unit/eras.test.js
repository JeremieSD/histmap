import { describe, expect, it } from 'vitest';
import { ERAS, eraFor, erasByDistance, neighbourEras } from '../../src/eras.js';
import { eraPresets } from '../../src/timescale.js';

describe('eras', () => {
  it('lists the eras in order, with no map titles', () => {
    expect(ERAS.map((e) => e.id)).toEqual(['ptolemaic', 'mappa', 'blaeu', 'imperial', 'pictorial', 'today']);
    // why: the user found the era titles above the time slider too cliche (2026-10-25)
    expect(ERAS.filter((e) => 'title' in e)).toEqual([]);
  });

  it('maps years to eras at the boundaries', () => {
    expect([-2999, 499, 500, 1499, 1500, 1799, 1800, 1899, 1900, 1999, 2000, 2026].map(eraFor)).toEqual([
      'ptolemaic', 'ptolemaic', 'mappa', 'mappa', 'blaeu', 'blaeu', 'imperial', 'imperial', 'pictorial', 'pictorial', 'today', 'today',
    ]);
  });

  it('maps the end of every era preset to the era named for it', () => {
    const expected = { antiquity: 'ptolemaic', 'middle-ages': 'mappa', 'early-modern': 'blaeu', '19th': 'imperial', '20th': 'pictorial', today: 'today', all: 'today' };
    for (const p of eraPresets(2026)) expect(eraFor(p.to)).toBe(expected[p.id]);
  });

  it('orders the other eras by their distance, the earlier one first at the same distance', () => {
    expect(erasByDistance('blaeu')).toEqual(['mappa', 'imperial', 'ptolemaic', 'pictorial', 'today']);
    expect(erasByDistance('today')).toEqual(['pictorial', 'imperial', 'blaeu', 'mappa', 'ptolemaic']);
    expect(erasByDistance('nope')).toEqual([]);
  });

  it('names the eras before and after an era', () => {
    expect(neighbourEras('ptolemaic')).toEqual(['mappa']);
    expect(neighbourEras('blaeu')).toEqual(['mappa', 'imperial']);
    expect(neighbourEras('today')).toEqual(['pictorial']);
    expect(neighbourEras('nope')).toEqual([]);
  });
});
