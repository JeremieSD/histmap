// Wikidata API client for the city build: wbgetentities in batches of 50, a polite rate, retries with
// backoff, and a disk cache (one JSON line per entity) so a new run asks only for what it does not have.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const API = 'https://www.wikidata.org/w/api.php';
const BATCH = 50;
const PROPS = 'labels|claims';

/** Default User-Agent: a project description; the env var HISTMAP_UA_CONTACT, when set, adds a contact. */
export function defaultUserAgent(contact = process.env.HISTMAP_UA_CONTACT) {
  const base = 'histmap-build/1.0 (static map data build';
  return contact ? `${base}; ${contact})` : `${base})`;
}

/** Claims that the cache keeps: class (P31, P279), country (P17), languages (P37, P2936),
 *  Pleiades ID (P1584), inception and end (P571, P576), native label (P1705), and for language
 *  items the Wikimedia language code (P424) and ISO 639-1 code (P218), and for countries the capital (P36). */
export const KEEP_CLAIMS = ['P31', 'P279', 'P17', 'P37', 'P2936', 'P1584', 'P571', 'P576', 'P1705', 'P424', 'P218', 'P36'];

/** Cache version: a change of the kept claims or the requested props gives a new (cold) cache file. */
export const CACHE_VERSION = createHash('sha256').update(JSON.stringify([KEEP_CLAIMS, PROPS])).digest('hex').slice(0, 8);
const CACHE_FILE = `wikidata-entities-${CACHE_VERSION}.jsonl`;

/** Historical year of a Wikidata time string (`-0660-00-00T…`) as an astronomical year. */
function yearOf(time) {
  const m = /^([+-])(\d+)-/.exec(time);
  if (!m) return null;
  const y = Number(m[2]) * (m[1] === '-' ? -1 : 1);
  return y < 0 ? y + 1 : y;
}

/** Plain value of a snak: item id, string, `{ text, language }` or astronomical year; else undefined. */
function valueOf(snak) {
  const dv = snak?.datavalue;
  if (!dv) return undefined;
  if (dv.type === 'wikibase-entityid') return dv.value.id;
  if (dv.type === 'string') return dv.value;
  if (dv.type === 'monolingualtext') return { text: dv.value.text, language: dv.value.language };
  if (dv.type === 'time') return yearOf(dv.value.time) ?? undefined;
  return undefined;
}

/** Small cache form of a wbgetentities entity: `{ id, labels: { lang: text }, claims: { P: [values] } }`.
 *  Only KEEP_CLAIMS are kept; preferred-rank values come first; deprecated values are dropped. */
export function simplifyEntity(e) {
  const labels = {};
  for (const [lang, l] of Object.entries(e.labels ?? {})) labels[lang] = l.value;
  const claims = {};
  for (const p of KEEP_CLAIMS) {
    const statements = (e.claims?.[p] ?? []).filter((s) => s.rank !== 'deprecated');
    statements.sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'));
    const values = statements.map((s) => valueOf(s.mainsnak)).filter((v) => v !== undefined);
    if (values.length) claims[p] = values;
  }
  return { id: e.id, labels, claims };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * Wikidata client. `entities(qids)` resolves to a Map qid → Entity for every asked id that exists
 * (missing ids are left out); it throws when a batch still fails after `retries` attempts, so a caller
 * never gets partial data. Answers already received stay in the cache, so the next run resumes.
 */
export function createWikidata({
  cacheDir,
  fetch = globalThis.fetch,
  minDelayMs = 250,
  backoffMs = 2000,
  retries = 5,
  userAgent = defaultUserAgent(),
}) {
  const cachePath = join(cacheDir, CACHE_FILE);
  let cache = null; // qid → Entity | { id, missing: true }
  let lastRequest = 0;

  function loadCache() {
    cache = new Map();
    if (!existsSync(cachePath)) return;
    for (const line of readFileSync(cachePath, 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const [qid, entity] = JSON.parse(line);
        cache.set(qid, entity);
      } catch {
        // A line cut off by an interrupted run: that entity is asked again.
      }
    }
  }

  function store(answers) {
    mkdirSync(cacheDir, { recursive: true });
    appendFileSync(cachePath, answers.map((a) => `${JSON.stringify(a)}\n`).join(''));
    for (const [qid, entity] of answers) cache.set(qid, entity);
  }

  /** One wbgetentities request; resolves to the parsed answer or throws a retryable / fatal error. */
  async function request(ids) {
    const wait = lastRequest + minDelayMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const url = `${API}?action=wbgetentities&format=json&formatversion=2&maxlag=5&props=${encodeURIComponent(PROPS)}&ids=${ids.join('%7C')}`;
    const res = await fetch(url, { headers: { 'User-Agent': userAgent, 'Api-User-Agent': userAgent } });
    if (res.status === 429 || res.status >= 500) {
      const err = new Error(`HTTP ${res.status}`);
      err.retryAfterMs = Number(res.headers.get('retry-after')) * 1000 || 0;
      throw err;
    }
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { fatal: true });
    const body = await res.json();
    if (body.error) {
      const retry = ['maxlag', 'ratelimited', 'readonly'].includes(body.error.code);
      throw Object.assign(new Error(`${body.error.code}: ${body.error.info}`), { fatal: !retry });
    }
    return body;
  }

  /**
   * Answers for one batch, with retries: `{ answers: [qid, Entity | { id, missing: true }][], rest }`.
   * The API cuts an answer above about 12 MB (a batch of large items) and says so in a warning; the
   * ids it left out come back as `rest`, to be asked again.
   */
  async function batch(ids) {
    let lastError;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const body = await request(ids);
        const byRedirect = new Map();
        for (const e of Object.values(body.entities ?? {})) if (e.redirects) byRedirect.set(e.redirects.from, e);
        const answers = [];
        const rest = [];
        for (const qid of ids) {
          const e = body.entities?.[qid] ?? byRedirect.get(qid);
          if (e) answers.push([qid, 'missing' in e ? { id: qid, missing: true } : simplifyEntity(e)]);
          else rest.push(qid);
        }
        const truncated = Boolean(body.warnings?.result);
        if (rest.length && (!truncated || !answers.length)) {
          throw Object.assign(new Error(`no answer for ${rest[0]}`), { fatal: true });
        }
        return { answers, rest };
      } catch (err) {
        if (err.fatal) throw new Error(`wikidata: ${err.message} (batch ${ids[0]}…)`);
        lastError = err;
        if (attempt < retries) await sleep(Math.max(backoffMs * 2 ** (attempt - 1), err.retryAfterMs ?? 0));
      }
    }
    throw new Error(`wikidata: batch ${ids[0]}… failed ${retries} times: ${lastError.message}`);
  }

  return {
    /** Map qid → Entity for the asked ids; asks the API only for ids not yet in the cache. */
    async entities(qids) {
      if (!cache) loadCache();
      const wanted = [...new Set(qids)];
      let todo = wanted.filter((q) => !cache.has(q));
      while (todo.length) {
        const { answers, rest } = await batch(todo.slice(0, BATCH));
        store(answers);
        todo = [...rest, ...todo.slice(BATCH)];
      }
      const out = new Map();
      for (const q of wanted) {
        const e = cache.get(q);
        if (!e.missing) out.set(q, e);
      }
      return out;
    },
  };
}
