// More text about what the parties in briefings-work/aims-todo.json want: node scripts/briefings/party-texts.mjs
// -> briefings-work/party-texts/<id>.md: for each party its web site, the policy parts of its English article without
//    a limit for one paragraph, and the article in a language of the country (with the permanent link of the version).
// For RESEARCHING.md: use this when a web search is not possible or finds nothing.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createFetcher } from './fetch.mjs';
import { infobox, lead, plain, sections } from './wikitext.mjs';

const work = fileURLToPath(new URL('../../briefings-work/', import.meta.url));
const get = createFetcher({ dir: `${work}cache`, pauseMs: 3000 });
mkdirSync(`${work}party-texts`, { recursive: true });
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const todo = readJson(`${work}aims-todo.json`);

/** Countries whose parties have longer articles in another language. The first language with an article is used. */
const LANGUAGES = {
  es: 'andorra argentina bolivia chile colombia costa-rica dominican-republic ecuador equatorial-guinea guatemala honduras mexico nicaragua panama paraguay peru spain uruguay venezuela',
  pt: 'brazil cape-verde east-timor guinea-bissau mozambique sao-tome-and-principe angola',
  fr: 'belgium benin burundi cameroon central-african-republic chad comoros congo djibouti dr-congo france gabon guinea ivory-coast luxembourg madagascar mauritania mauritius monaco togo vanuatu burkina-faso',
  de: 'austria luxembourg', ca: 'andorra', nl: 'belgium netherlands suriname', it: 'san-marino', is: 'iceland', et: 'estonia',
  bg: 'bulgaria', hy: 'armenia', ar: 'iraq lebanon mauritania yemen syria algeria djibouti', fa: 'iran', ru: 'kyrgyzstan tajikistan turkmenistan',
  sr: 'montenegro', sh: 'montenegro', mn: 'mongolia', th: 'thailand', ne: 'nepal', si: 'sri-lanka', ko: 'north-korea', id: 'indonesia', tl: 'philippines',
  my: 'myanmar', so: 'somalia', sw: 'kenya uganda', mt: 'malta',
};
const languagesOf = (id) => Object.entries(LANGUAGES).filter(([, ids]) => ids.split(' ').includes(id)).map(([l]) => l);

/** Loads pages of one Wikipedia: title -> { title, rev, date, text, other: { language: title } }. */
async function load(language, titles, withLinks) {
  const found = new Map();
  const want = [...new Set(titles)];
  for (let i = 0; i < want.length; i += 50) {
    const batch = want.slice(i, i + 50);
    let more = {};
    do {
      const query = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', redirects: '1', maxlag: '5',
        prop: withLinks ? 'revisions|langlinks' : 'revisions', rvprop: 'content|ids|timestamp', rvslots: 'main',
        ...(withLinks && { lllimit: 'max' }), titles: batch.join('|'), ...more,
      });
      const json = JSON.parse(await get(`https://${language}.wikipedia.org/w/api.php?${query}`));
      if (!json.query) throw new Error(JSON.stringify(json).slice(0, 300));
      const to = new Map([...(json.query.normalized ?? []), ...(json.query.redirects ?? [])].map((r) => [r.from, r.to]));
      for (const t of batch) {
        let final = t;
        for (let hop = 0; to.has(final) && hop < 4; hop++) final = to.get(final);
        const p = json.query.pages.find((x) => x.title === final);
        if (!p) continue;
        const rev = p.revisions?.[0];
        const old = found.get(t) ?? { title: p.title, other: {} };
        if (rev) Object.assign(old, { rev: rev.revid, date: rev.timestamp.slice(0, 10), text: rev.slots.main.content });
        for (const l of p.langlinks ?? []) old.other[l.lang] = l.title;
        found.set(t, old);
      }
      more = json.continue ?? null;
    } while (more);
  }
  return new Map([...found].filter(([, p]) => p.text));
}

const POLICY = /ideolog|platform|polic|politi|posi[çct]|program|views|manifest|princip|objecti|objeti|goals|aims|propos|ziele|inhalt|ausricht|standpunt|stefna|идеолог|програм|позици|цели|политик|أيديولوج|البرنامج|أهداف|مواقف|مبادئ|ایدئولوژی|مواضع|اهداف|อุดมการณ์|นโยบาย|이념|정책|강령/iu;
const NOT = /history|histor|result|elector|leader|notes|references|see also|external|elecci|elei[çc]|élection|wahl|membres|bibliogra/i;
const cut = (t, n) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')} […]`);

/** The policy sections, then the paragraphs about the last years, then the start of the article. */
function wants(p, room) {
  const all = sections(p.text);
  const policy = all.filter((s) => POLICY.test(s.title) && !NOT.test(s.title)).map((s) => plain(s.text)).filter((t) => t.length > 60);
  const recent = all.filter((s) => !/result|references|external|notes/i.test(s.title)).flatMap((s) => plain(s.text).split('\n'))
    .filter((t) => t.length > 80 && /202[3-6]|٢٠٢[٣-٦]|۱۴۰[2-5۲-۵]|256[6-9]/.test(t) && !policy.some((x) => x.includes(t)));
  const parts = [`[Start]\n${cut(lead(p.text), 900)}`];
  if (policy.length) parts.push(`[Policy]\n${cut(policy.join('\n'), room)}`);
  if (recent.length) parts.push(`[Last years]\n${cut(recent.reverse().join('\n'), Math.max(1200, room - policy.join('\n').length))}`);
  return parts.join('\n');
}
const site = (p) => /https?:\/\/[^\s|\]}]+|\b(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/[\w./-]*)?/.exec(infobox(p.text).website ?? '')?.[0] ?? 'not known';
const link = (language, p) => `https://${language}.wikipedia.org/w/index.php?oldid=${p.rev}`;

// The English title of a party is the title of its source in the dossier.
const simple = (s) => s.normalize('NFD').replace(/\p{M}|[^\p{L}\p{N}]/gu, '').toLowerCase();
const parties = Object.entries(todo).flatMap(([id, names]) => {
  const sources = readJson(`${work}dossiers/${id}.sources.json`);
  const draft = readJson(`${work}drafts/${id}.json`);
  return names.map((name) => {
    const own = draft.parties.find((p) => p.name === name)?.refs.map((r) => sources[r - 1]).filter(Boolean) ?? [];
    const bare = (t) => simple(t.replace(/\(.*\)/, ''));
    const hit = own.find((s) => bare(s.title) === bare(name)) ?? sources.find((s) => bare(s.title) === bare(name))
      ?? own.find((s) => bare(s.title).includes(bare(name)) || bare(name).includes(bare(s.title)));
    return { id, name, title: hit?.title ?? name };
  });
});
const english = await load('en', parties.map((p) => p.title), true);
const local = new Map();
for (const language of Object.keys(LANGUAGES)) {
  const titles = parties.filter((p) => languagesOf(p.id).includes(language)).map((p) => english.get(p.title)?.other[language]).filter(Boolean);
  if (!titles.length) continue;
  try {
    local.set(language, await load(language, titles, false));
    console.log(`${language}: ${titles.length} articles`);
  } catch (e) {
    console.log(`${language}: ${e.message}`);
  }
}
for (const id of Object.keys(todo)) {
  const text = parties.filter((p) => p.id === id).map((p) => {
    const en = english.get(p.title);
    const parts = [`# ${p.name}\nweb site: ${en ? site(en) : 'not known'}`];
    if (en) parts.push(`## English Wikipedia: ${en.title}, ${en.date}, ${link('en', en)}\n${wants(en, 5000)}`);
    for (const language of languagesOf(id)) {
      const l = local.get(language)?.get(en?.other[language]);
      if (l) parts.push(`## Wikipedia (${language}): ${l.title}, ${l.date}, ${link(language, l)}\n${wants(l, 6000)}`);
    }
    return parts.join('\n\n');
  }).join('\n\n');
  writeFileSync(`${work}party-texts/${id}.md`, `${text}\n`);
  console.log(`${id.padEnd(26)} ${String(text.length).padStart(6)} chars, ${todo[id].length} parties`);
}
