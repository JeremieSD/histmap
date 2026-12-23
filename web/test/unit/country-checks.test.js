// The rules for the forecasts and for the pages of the armed groups, and all pages in public/briefings/groups/.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addResults, checkClaim, checkForecasts, decidedEarly, dueClaims, keyOf, newStatements } from '../../scripts/briefings/forecasts/check.mjs';
import { checkGroup, checkGroupSources, checkMore } from '../../scripts/briefings/groups/check.mjs';
import { GROUP_LIST } from '../../scripts/briefings/groups/list.mjs';

const words = (n) => `${'word '.repeat(n - 1)}word.`;

describe('claims', () => {
  const claim = { claim: 'Mali holds no presidential election before the end of 2027.', by: '2027', test: 'News from Mali in 2027', p: 90 };
  const text = 'The junta stays, and no vote takes place.';
  const page = { id: 'mali', asOf: '2026-12-22', expected: [{ likelihood: 'likely', text }, { likelihood: 'open', text: 'Nobody knows.' }] };
  const stored = { ...claim, id: 'mali-1', country: 'mali', said: '2026-12-22', likelihood: 'likely', of: [keyOf('mali', text)], result: null };
  const result = { id: 'mali-1', outcome: 'right', on: '2028-01-02', text: 'No vote took place in 2027.', source: { title: 'News', url: 'https://example.org/' } };

  it('must be testable: no "may", a day after the statement and not too far away', () => {
    expect(checkClaim(claim, '2026-12-22')).toEqual([]);
    expect(checkClaim({ ...claim, claim: 'Mali may hold a presidential election before the end of 2027.' }, '2026-12-22').join()).toContain('cannot be tested');
    expect(checkClaim({ ...claim, by: '2026-12-22' }, '2026-12-22').join()).toContain('not after');
    expect(checkClaim({ ...claim, by: '2040' }, '2026-12-22').join()).toContain('too far');
    expect(checkClaim({ ...claim, test: 'Ask' }, '2026-12-22').join()).toContain('1 words');
    for (const p of [undefined, 0, 100, 72.5, '70']) expect(checkClaim({ ...claim, p }, '2026-12-22').join()).toContain('whole number');
    expect(checkClaim({ ...claim, who: 'Assimi Goïta' }, '2026-12-22').join()).toContain('not in the claim');
  });
  it('come up for a test when their whole day, month or year is over', () => {
    expect(dueClaims({ items: [stored] }, '2027-12-31')).toEqual([]);
    expect(dueClaims({ items: [stored] }, '2028-01-01')).toEqual([stored]);
    expect(dueClaims({ items: [{ ...stored, result }] }, '2028-01-01')).toEqual([]);
  });
  it('belong to the words of a statement: a new text needs its own claim, or the old one', () => {
    expect(checkForecasts({ items: [stored], noTest: {} }, [page])).toEqual([]);
    const changed = { ...page, expected: [{ likelihood: 'likely', text: 'The junta goes on, and no vote takes place.' }] };
    expect(checkForecasts({ items: [stored], noTest: {} }, [changed])).toEqual(['mali: statement 1 of "expected" has no claim']);
    expect(newStatements({ items: [stored], noTest: {} }, [changed])).toMatchObject([{ statements: [{ n: 1 }], waiting: [{ id: 'mali-1' }] }]);
    expect(newStatements({ items: [stored], noTest: {} }, [page])).toEqual([]);
  });
  it('about a leader who is gone can be decided before their day', () => {
    const items = [{ ...stored, who: 'Assimi Goïta' }];
    const pages = (name) => [{ id: 'mali', leaders: [{ role: 'President', name }] }];
    expect(decidedEarly({ items }, pages('Assimi Goïta'))).toEqual([]);
    expect(decidedEarly({ items }, pages('Another Person'))).toEqual(items);
    expect(decidedEarly({ items: [stored] }, pages('Another Person'))).toEqual([]);
  });
  it('get one result, which stays', () => {
    const forecasts = { items: [structuredClone(stored)] };
    expect(addResults(forecasts, [result, { ...result, id: 'mali-9' }])).toEqual(['mali-9: no such claim']);
    expect(forecasts.items[0].result).toMatchObject({ outcome: 'right', on: '2028-01-02' });
    expect(addResults(forecasts, [result])).toEqual(['mali-1: it has a result']);
  });
});

describe('group pages', () => {
  const titles = ['How it began', 'What it wants', 'How it fights and gets money', 'Where it stands now'];
  const good = () => ({
    asOf: '2026-12-23', kind: 'Rebels in the north', summary: words(25), facts: [['Founded', '2017'], ['Leader', 'Ana Ivić'], ['Strength', '4,000 (2025, UN)']],
    parts: titles.map((title) => ({ title, text: words(45), refs: [1] })), links: [{ group: 'jnim', how: 'Rival since 2020' }],
  });
  it('have their parts and facts in one order', () => {
    expect(checkGroup(good(), 1, ['jnim'])).toEqual([]);
    const bad = good();
    bad.parts.reverse(); bad.facts.reverse(); bad.links[0].group = 'nobody'; bad.summary = 'Too short.';
    expect(checkGroup(bad, 1, ['jnim'])).toHaveLength(4);
    expect(checkGroup({ ...good(), parts: good().parts.map((p) => ({ ...p, refs: [2] })) }, 1, ['jnim'])).toHaveLength(4);
  });
  it('need sources that are not Wikipedia, and proofs that are in the source', () => {
    expect(checkMore({ title: 'T', publisher: 'UN', url: 'https://example.org/', date: '2026-10', text: 'x' })).toEqual([]);
    expect(checkMore({ title: 'T', publisher: 'W', url: 'https://en.wikipedia.org/wiki/T', date: null, text: 'x' })).toEqual(['Wikipedia is not a source for "more"']);
    const draft = { summary: 'It began in 2017.', facts: [], links: [], parts: [{ title: 'How it began', text: 'It began in 2017.', refs: [1], proof: [{ ref: 1, quote: 'founded in 2017' }] }] };
    expect(checkGroupSources(draft, ['The group was founded in 2017 in the north.'], [])).toEqual([]);
    expect(checkGroupSources(draft, ['The group was founded in 2018 in the north.'], [])).not.toEqual([]);
  });
  const file = (id) => `public/briefings/groups/${id}.json`;
  it.each(GROUP_LIST.map((g) => g.id))('%s follows the rules', (id) => {
    expect(existsSync(file(id)), `npm run briefings:groups -- ${id}`).toBe(true);
    const page = JSON.parse(readFileSync(file(id), 'utf8'));
    const { name, short, on } = GROUP_LIST.find((g) => g.id === id);
    expect(page).toMatchObject({ id, name, short, on });
    expect(checkGroup(page, page.sources.length, GROUP_LIST.map((g) => g.id))).toEqual([]);
    expect(new Set(page.parts.flatMap((p) => p.refs)).size).toBe(page.sources.length);
    expect(page.sources.filter((s) => !s.url.includes('wikipedia.org')).length).toBeGreaterThanOrEqual(2);
  });
});
