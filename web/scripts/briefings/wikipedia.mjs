// Articles of English Wikipedia as wikitext, 50 titles in one request (the limit of the API).
const BATCH = 50;
const LEADER = /\{\{(?:current leader|current [\w ]+ monarch|incumbent) ?[^{}]*\}\}/gi;

/** @param {(url: string) => Promise<string>} get a fetcher of fetch.mjs */
export function createWikipedia(get) {
  /** title -> { title, rev, date, text } or null; follows redirects. */
  const pages = new Map();
  async function load(titles) {
    const want = [...new Set(titles)].filter((t) => t && !pages.has(t));
    for (let i = 0; i < want.length; i += BATCH) {
      const batch = want.slice(i, i + BATCH);
      let more = {};
      do {
        const query = new URLSearchParams({
          action: 'query', format: 'json', formatversion: '2', redirects: '1', maxlag: '5',
          prop: 'revisions', rvprop: 'content|ids|timestamp', rvslots: 'main', titles: batch.join('|'), ...more,
        });
        const json = JSON.parse(await get(`https://en.wikipedia.org/w/api.php?${query}`));
        if (!json.query) throw new Error(JSON.stringify(json).slice(0, 300));
        const to = new Map([...(json.query.normalized ?? []), ...(json.query.redirects ?? [])].map((r) => [r.from, r.to]));
        const byTitle = new Map(json.query.pages.map((p) => [p.title, p]));
        for (const t of batch) {
          let final = t;
          for (let hop = 0; to.has(final) && hop < 4; hop++) final = to.get(final);
          const p = byTitle.get(final);
          const rev = p?.revisions?.[0];
          if (rev) pages.set(t, { title: p.title, rev: rev.revid, date: rev.timestamp.slice(0, 10), text: rev.slots.main.content });
        }
        more = json.continue ?? null;
      } while (more);
      for (const t of batch) if (!pages.has(t)) pages.set(t, null);
    }
  }

  /** Some articles take their leaders from templates ("{{Current leader|Sweden|Monarch}}"): puts the names in the text. */
  async function fillLeaders(titles) {
    const found = titles.map((t) => pages.get(t)).filter(Boolean);
    const wanted = [...new Set(found.flatMap((p) => p.text.match(LEADER) ?? []))];
    const names = new Map();
    for (let i = 0; i < wanted.length; i += BATCH) {
      const batch = wanted.slice(i, i + BATCH);
      const query = new URLSearchParams({ action: 'expandtemplates', format: 'json', formatversion: '2', prop: 'wikitext', text: batch.join('\n@@\n') });
      const out = JSON.parse(await get(`https://en.wikipedia.org/w/api.php?${query}`)).expandtemplates.wikitext.split('\n@@\n');
      if (out.length !== batch.length) throw new Error('expandtemplates: another number of names');
      batch.forEach((t, k) => names.set(t, out[k].trim()));
    }
    for (const p of found) p.text = p.text.replace(LEADER, (t) => names.get(t));
  }

  return { load, fillLeaders, page: (t) => pages.get(t) ?? null };
}
