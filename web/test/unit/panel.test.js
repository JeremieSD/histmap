import { describe, expect, it } from 'vitest';
import { hoverText, panelModel } from '../../src/panel-model.js';
import { articleUrl, fetchSummary, summaryUrl } from '../../src/wiki.js';

const GROUPS = [
  { index: 1, id: 'military', name: 'Battles & Military', color: '#E34234' },
  { index: 2, id: 'buildings', name: 'Buildings & Monuments', color: '#CC8E35' },
];

describe('titles are encoded', () => {
  it('uses underscores and encodes special characters', () => {
    expect(summaryUrl('Battle of Marathon')).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/Battle_of_Marathon');
    expect(summaryUrl('AC/DC')).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/AC%2FDC');
    expect(summaryUrl('Ōsaka Castle')).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/%C5%8Csaka_Castle');
    expect(articleUrl('Ōsaka Castle')).toBe('https://en.wikipedia.org/wiki/%C5%8Csaka_Castle');
    expect(summaryUrl('What? (song)')).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/What%3F_(song)');
  });
});

describe('fetchSummary', () => {
  it('reads extract, thumbnail and page URL', async () => {
    let asked;
    const fetchFn = async (url) => {
      asked = url;
      return {
        ok: true,
        json: async () => ({
          extract: 'A battle.',
          thumbnail: { source: 'https://upload.test/x.jpg' },
          content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Battle_of_Marathon' } },
        }),
      };
    };
    expect(await fetchSummary('Battle of Marathon', fetchFn)).toEqual({
      extract: 'A battle.',
      thumbnail: 'https://upload.test/x.jpg',
      url: 'https://en.wikipedia.org/wiki/Battle_of_Marathon',
    });
    expect(asked).toBe(summaryUrl('Battle of Marathon'));
  });

  it('fills missing fields and returns null on failure', async () => {
    const bare = async () => ({ ok: true, json: async () => ({}) });
    expect(await fetchSummary('X Y', bare)).toEqual({ extract: '', thumbnail: null, url: articleUrl('X Y') });
    expect(await fetchSummary('X', async () => ({ ok: false, status: 404 }))).toBeNull();
    expect(await fetchSummary('X', async () => { throw new Error('offline'); })).toBeNull();
    expect(await fetchSummary('X', async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }))).toBeNull();
  });

  it('caches successful summaries per fetch function and retries after failures', async () => {
    let calls = 0;
    let fail = true;
    const fetchFn = async () => {
      calls++;
      if (fail) return { ok: false, status: 503 };
      return { ok: true, json: async () => ({ extract: 'Cached text.' }) };
    };
    expect(await fetchSummary('Rome', fetchFn)).toBeNull();
    fail = false;
    const first = await fetchSummary('Rome', fetchFn);
    const second = await fetchSummary('Rome', fetchFn);
    expect(first).toEqual({ extract: 'Cached text.', thumbnail: null, url: articleUrl('Rome') });
    expect(second).toBe(first);
    expect(calls).toBe(2);
  });
});

describe('panelModel', () => {
  it('uses label, dates and group name', () => {
    expect(panelModel({ qid: 2, title: 'Osaka Test Castle', label: 'Ōsaka Testcastle', s: 1200, g: 2 }, GROUPS)).toEqual({
      qid: 2,
      heading: 'Ōsaka Testcastle',
      dates: '1200 – present',
      group: 'Buildings & Monuments',
      articleUrl: 'https://en.wikipedia.org/wiki/Osaka_Test_Castle',
    });
  });

  it('falls back to title, Undated and Other', () => {
    const m = panelModel({ qid: 7, title: 'Unknown Thing', u: 1, g: 10 }, GROUPS);
    expect([m.heading, m.dates, m.group]).toEqual(['Unknown Thing', 'Undated', 'Other']);
  });
});

describe('hoverText', () => {
  it('shows the label and the dates', () => {
    expect(hoverText({ title: 'Osaka Test Castle', label: 'Ōsaka Testcastle', s: 1200 })).toBe('Ōsaka Testcastle · 1200 – present');
    expect(hoverText({ title: 'Battle', s: -489, e: -489 })).toBe('Battle · 490 BCE');
  });
  it('leaves out "Undated"', () => {
    expect(hoverText({ title: 'Unknown Thing', u: 1 })).toBe('Unknown Thing');
  });
});
