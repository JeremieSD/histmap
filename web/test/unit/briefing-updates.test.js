// The update of the country pages: which pages are due (watch.mjs), a new draft from the live page (refs.mjs, text.mjs),
// and the report of what changed (compare.mjs).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareForecasts, compareGroups, comparePages } from '../../scripts/briefings/compare.mjs';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { draftOf, moveProofs, plainRefs, withSources } from '../../scripts/briefings/refs.mjs';
import { dossierNews, flat, keptDossier, quoteParts, sentenceDiff, sentences, sourceTexts } from '../../scripts/briefings/text.mjs';
import { MAX_RUN, electionRows, leadersOf, newsOf, passedEvents, planRun, reasonsOf, rowOf, voteLine } from '../../scripts/briefings/watch.mjs';

const country = (id) => COUNTRY_LIST.find((c) => c.id === id);
const LIST = `{| class="wikitable"
|-
! Country
|-
|{{Flag|Angola}}
|5
|[[2022 Angolan general election|{{dts|24 Aug 2022}}]]
|[[2027 Angolan general election|{{dts|24 Aug 2027}}]]
|colspan=3 {{n/a}}
|[[Dominant-party system]]
|[[People's Movement for the Liberation of Angola|MPLA]]
|}
===Asia===
Text of another part`;

describe('what Wikipedia shows', () => {
  it('reads the row of a country: dates and parties in power, not the judgement, and not the text after the table', () => {
    const row = rowOf(country('angola'), electionRows(LIST));
    expect(voteLine(row)).toBe('5 | 24 Aug 2022 | 24 Aug 2027 | - | MPLA');
    expect(voteLine(undefined)).toBeNull();
  });

  it('reads the leaders of the infobox', () => {
    expect(leadersOf("{{Infobox country\n| leader_title1 = [[President of X|President]]\n| leader_name1 = {{nowrap|[[Ana Ivić]]}}<br />(acting)\n| area = 5\n}}\n'''X''' is a country.")).toEqual(['President: Ana Ivić; (acting)']);
  });

  it('keeps the news about wars and politics, with their heading and their countries', () => {
    const day = `'''Armed conflicts and attacks'''
*[[Kivu conflict]]
**Rebels take a town in [[South Kivu]], [[Democratic Republic of the Congo]]. [https://a.example/1 (AP)]
'''Disasters and accidents'''
*A bus falls into a river in [[Peru]]. [https://a.example/2 (AP)]
'''Law and crime'''
*A thief goes to prison in [[Chile]]. [https://a.example/3 (AP)]
*The former president of [[Peru]] goes to prison. [https://a.example/4 (AP)]
'''Politics and elections'''
*[[Israel]]i ministers resign. [https://a.example/5 (AP)]`;
    expect(newsOf(day, '2026-12-21').map((n) => [n.ids.join(), n.text])).toEqual([
      ['dr-congo', 'Kivu conflict > Rebels take a town in South Kivu, Democratic Republic of the Congo.'],
      ['peru', 'The former president of Peru goes to prison.'],
      ['israel', 'Israeli ministers resign.'],
    ]);
    expect(newsOf(undefined, '2026-12-21')).toEqual([]);
  });
});

const page = (id, more = {}) => ({ id, asOf: '2026-12-22', next: null, calendar: [], armed: { groups: [] }, ...more });
const vote = (date, by = false) => ({ next: { date, what: 'Presidential election', by } });

describe('which pages are due', () => {
  const as = { leaders: ['President: A', 'Prime Minister: B'], votes: '5 | 2022 | 2027' };

  it('two days after a vote, when a leader changes, and when an election moves', () => {
    expect(reasonsOf(page('x', vote('2026-12-27')), as, as, '2026-12-28')).toEqual([]);
    expect(reasonsOf(page('x', vote('2026-12-27')), as, as, '2026-12-29').map((r) => r.kind)).toEqual(['vote']);
    expect(reasonsOf(page('x'), as, { ...as, leaders: ['President: A', 'Prime Minister: C'] }, '2026-12-29')).toEqual([{ kind: 'leaders', text: 'leaders: Prime Minister: B -> Prime Minister: C' }]);
    expect(reasonsOf(page('x'), as, { ...as, votes: '5 | 2022 | March 2026' }, '2026-12-29')[0].text).toContain('2027 -> 5 | 2022 | March 2026');
    expect(reasonsOf(page('x'), undefined, as, '2026-12-29')).toEqual([]);
  });

  it('first the wrong pages, then the oldest ones, at most MAX_RUN; a page waits for its vote', () => {
    const many = Array.from({ length: 12 }, (_, i) => page(`old-${String(i).padStart(2, '0')}`));
    const war = page('war', { armed: { groups: [{ stance: 'fights' }] } });
    const list = [...many, war, page('voted', vote('2027-02-20')), page('soon', vote('2027-03-08')), page('new', { asOf: '2027-02-25' })];
    const run = planRun(list, {}, {}, '2027-03-01');
    expect(run.now.map((x) => x.page.id)).toEqual(['voted']);
    expect(run.turn).toHaveLength(MAX_RUN - 1);
    expect(run.turn[0].id).toBe('war');
    expect(run.turn.map((p) => p.id)).not.toContain('soon');
    expect(run.soon.map((p) => p.id)).toEqual(['soon']);
    expect(planRun(list, {}, {}, '2027-01-10').turn).toEqual([]);
    const votes = Array.from({ length: 13 }, (_, i) => page(`v${i}`, vote('2027-02-20')));
    const full = planRun([...votes, war], {}, {}, '2027-03-01');
    expect([full.now.length, full.later.length, full.turn.length]).toEqual([MAX_RUN, 3, 0]);
  });

  it('lists the events that are over since the last look, without the vote', () => {
    const p = page('x', { ...vote('2026-12-27'), calendar: [{ date: '2026-12-27', text: 'Vote' }, { date: '2026-12-30', text: 'Summit' }, { date: '2027', text: 'Reform' }] });
    expect(passedEvents(p, '2026-12-22', '2026-12-31').map((c) => c.text)).toEqual(['Summit']);
    expect(passedEvents(p, '2026-12-31', '2027-01-06')).toEqual([]);
  });

  it('watch.json has each country', () => {
    const { checked, countries } = JSON.parse(readFileSync(resolve('scripts/briefings/watch.json'), 'utf8'));
    expect(checked).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(Object.keys(countries).sort()).toEqual(COUNTRY_LIST.map((c) => c.id).sort());
    for (const [id, v] of Object.entries(countries)) expect(v.leaders.every((l) => /: \S/.test(l)), id).toBe(true);
  });
});

const wiki = (title, rev) => ({ title, url: `https://en.wikipedia.org/w/index.php?oldid=${rev}`, date: '2026-12-01' });
const BANK = { title: 'World Bank', url: 'https://data.worldbank.org/', date: '2026-12-22' };

describe('a new draft from the live page', () => {
  const item = (refs) => ({ text: 'x', refs });
  const live = {
    id: 'x', name: 'X', asOf: '2026-12-22', situation: [item([1, 2])], expected: [], calendar: [], partiesNote: null, parties: [],
    armed: { ...item([3]), groups: [{ name: 'G', refs: [1] }] }, longTerm: { summary: 's', parts: [item([2])] },
    sources: [wiki('Politics of X', 1), BANK, wiki('War in X', 2)],
  };
  const now = { own: [wiki('X', 9), wiki('Politics of X', 10), BANK], long: [wiki('War in X', 11), wiki('Politics of X', 10)], more: [] };

  it('points to the same sources in the new dossiers, and finish makes the same page of it', () => {
    const draft = draftOf(live, now, '2027-01-05');
    expect([draft.asOf, draft.id, draft.sources]).toEqual(['2027-01-05', undefined, undefined]);
    expect([draft.situation[0].refs, draft.armed.refs]).toEqual([[2, 'l2', 3], ['l1']]);
    const { sources, ...back } = withSources(plainRefs(draft, { l: 3, p: 5 }), [...now.own, ...now.long]);
    expect({ id: 'x', name: 'X', ...back }).toEqual({ ...live, asOf: '2027-01-05', sources: undefined });
    expect(sources.map((s) => s.title)).toEqual(live.sources.map((s) => s.title));
  });

  it('marks a source that is gone', () => {
    expect(draftOf(live, { ...now, long: [] }, '2027-01-05').armed.refs).toEqual(['gone: War in X']);
  });

  it('moves a proof to the source that has the words', () => {
    const texts = sourceTexts('## SOURCE 1: X\nnothing', '## SOURCE L1: War in X\nOld words.\n## SOURCE L2: War in X\nThe **army** holds “the” north.');
    const has = (ref, quote) => quoteParts(quote).every((q) => texts.get(String(ref)).includes(flat(q)));
    const next = { own: [], long: [wiki('War in X', 5), wiki('War in X', 5)], more: [] };
    const proofs = [{ ref: 'l1', quote: 'the army [...] "the" north' }, { ref: 'l1', quote: 'not there' }, { quote: null, why: 'a sum' }];
    expect(moveProofs(proofs, { own: [], long: [wiki('War in X', 4)], more: [] }, next, has).map((p) => p.ref)).toEqual(['l2', 'l1', undefined]);
  });

  it('shows only the sentences that are new or gone', () => {
    expect(sentences('Dr. Li won. She rules.\nNew line')).toEqual(['Dr. Li won.', 'She rules.', 'New line']);
    expect(sentenceDiff('One. Two was cut […]', 'One. Three.')).toEqual({ gone: [], added: ['Three.'] });
    const before = '# X\n\n## SOURCE 1: War in X (2019–present) (revision of 2026-12-01)\nIt began in 2019. A truce holds.\n\n## SOURCE 2: 2026 in X (revision of 2026-12-01)\n1 May. A flood.\n\n## SOURCE 3: Old\nText.';
    const after = '# X\n\n## SOURCE 1: 2026 in X (revision of 2027-01-02)\nA vote.\n\n## SOURCE 2: War in X (2019–present) (revision of 2027-01-02)\nIt began in 2019. The truce is over.\n\n## SOURCE 3: New\nAll of it.';
    expect(dossierNews(before, after)).toBe('## SOURCE 1: 2026 in X (revision of 2027-01-02)\n+ A vote.\n\n'
      + '## SOURCE 2: War in X (2019–present) (revision of 2027-01-02)\n+ The truce is over.\n- A truce holds.\n\n'
      + '## SOURCE 3: New [NEW SOURCE]\nAll of it.\n\n## SOURCES THAT ARE NOT THERE ANY MORE\n- Old');
    expect(dossierNews(before, before)).toBe('');
  });

  it('keeps only hashes of a text that is not free, and still finds the new sentences', () => {
    const dossier = '# X\n\n## SOURCE L1: War in X (2026-12-01)\nA truce holds.\n\n## SOURCE L2: X: overview\nThe economy grows. Prices rise.\n';
    const sources = [{ url: 'https://en.wikipedia.org/w/index.php?oldid=1' }, { url: 'https://www.worldbank.org/en/country/x/overview' }];
    const kept = keptDossier(dossier, sources);
    expect(kept).toContain('A truce holds.');
    expect(kept).not.toMatch(/economy|Prices/);
    expect(keptDossier(kept, sources)).toBe(kept);
    expect(dossierNews(kept, dossier)).toBe('');
    expect(dossierNews(kept, dossier.replace('Prices rise', 'Prices fall'))).toBe('## SOURCE L2: X: overview\n+ Prices fall.');
    expect(() => keptDossier(dossier, sources.slice(1))).toThrow('2 sources, its list 1');
  });
});

describe('the report of changes', () => {
  it('gives the facts that changed, and the texts by part', () => {
    const live = JSON.parse(readFileSync(resolve('public/briefings/pages/france.json'), 'utf8'));
    expect(comparePages(live, live)).toEqual({ facts: [], texts: [] });
    const next = structuredClone(live);
    const [first, second, ...rest] = next.parties;
    const seats = first.seats;
    first.seats += 5;
    next.parties = [first, ...rest];
    next.leaders[0].name = 'Someone Else';
    next.next = null;
    next.expected.reverse();
    next.situation[0].text += ' A new sentence.';
    const { facts, texts } = comparePages(live, next);
    expect(facts[0]).toContain('-> President Someone Else');
    expect(facts).toContain(`Seats: ${first.name} ${seats} -> ${seats + 5}`);
    expect(facts).toContain(`Parties gone: ${second.name}`);
    expect(facts.find((f) => f.startsWith('Next vote'))).toMatch(/-> none$/);
    expect(texts.find((t) => t.part === 'situation Politics')).toEqual({ part: 'situation Politics', gone: [], added: ['A new sentence.'] });
    expect(texts.some((t) => t.part === 'expected')).toBe(false);
  });
  it('does the same for an armed group and for the forecasts', () => {
    const group = { facts: [['Leader', 'A'], ['Money', 'Taxes']], summary: 'It fights.', parts: [{ title: 'Where it stands now', text: 'It holds a town. It grows.' }] };
    const next = { ...group, facts: [['Leader', 'B'], ['Money', 'Taxes']], parts: [{ title: 'Where it stands now', text: 'It lost the town. It grows.' }] };
    expect(compareGroups(group, next)).toEqual({ facts: ['Leader: A -> B'], texts: [{ part: 'Where it stands now', gone: ['It holds a town.'], added: ['It lost the town.'] }] });
    const claim = { id: 'x-1', claim: 'X votes.', by: '2027-06', p: 60, result: null };
    const tested = { ...claim, result: { outcome: 'wrong', text: 'The vote was put off.' } };
    expect(compareForecasts({ items: [claim] }, { items: [tested, { ...claim, id: 'x-2', claim: 'Y grows.' }] })).toEqual(['WRONG: X votes. (The vote was put off.)', 'New, 60% by June 2027: Y grows.']);
  });
});
