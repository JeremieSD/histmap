// Small HTTP helper of the briefing scripts: one request at a time per host, retries, and a cache on disk.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// No contact address here: the scripts run on a private computer (never put a personal address in it).
const USER_AGENT = 'histmap-build/1.0 (static atlas data script)';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** @param {{ dir: string, maxAgeHours?: number, pauseMs?: number }} options */
export function createFetcher({ dir, maxAgeHours = 72, pauseMs = 100 }) {
  mkdirSync(dir, { recursive: true });
  const queues = new Map(); // host -> the last request

  async function request(url, headers) {
    for (let attempt = 0; ; attempt++) {
      let wait = 2000 * 2 ** attempt;
      let problem;
      try {
        const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(90_000) });
        if (res.ok) return await res.text();
        problem = new Error(`HTTP ${res.status} ${url}`);
        if (res.status !== 429 && res.status < 500) throw Object.assign(problem, { final: true });
        wait = Math.max(wait, Number(res.headers.get('retry-after') ?? 0) * 1000);
      } catch (e) {
        if (e.final) throw e;
        problem = e;
      }
      if (attempt >= 5) throw problem;
      await sleep(wait);
    }
  }

  return async function get(url, headers = {}) {
    const file = join(dir, createHash('sha1').update(url).digest('hex'));
    if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAgeHours * 3600_000) return readFileSync(file, 'utf8');
    const { host } = new URL(url);
    const turn = (queues.get(host) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const text = await request(url, headers);
      writeFileSync(file, text);
      await sleep(pauseMs);
      return text;
    });
    queues.set(host, turn);
    return turn;
  };
}
