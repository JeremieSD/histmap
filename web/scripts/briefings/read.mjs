// Reads one public web page or PDF as plain text, to confirm what a party programme or a report says.
//   node scripts/briefings/read.mjs [--links] <url> [regular expression]
// --links prints the links of the page (address and text). With an expression it prints only the paragraphs that match (and the one after each). PDF files need `pdftotext`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

const LIMIT = 9000; // characters in the output
const onlyLinks = process.argv.includes('--links');
const [url, expression] = process.argv.slice(2).filter((a) => a !== '--links');

function pdfText(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'histmap-pdf-'));
  try {
    const file = join(dir, 'page.pdf');
    writeFileSync(file, bytes);
    return execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8', maxBuffer: 64e6 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function htmlText(html) {
  // jsdom runs no script and loads no file here.
  const { document } = new JSDOM(html, { url }).window;
  if (onlyLinks) return [...new Set([...document.querySelectorAll('a[href]')].map((a) => `${a.href} ${a.textContent.replace(/\s+/g, ' ').trim()}`))].join('\n\n');
  const meta = (name) => document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.content;
  const date = meta('article:published_time') ?? meta('date') ?? document.querySelector('time[datetime]')?.getAttribute('datetime');
  console.log(`title: ${meta('og:title') ?? document.title}\npublisher: ${meta('og:site_name') ?? new URL(url).host}\ndate: ${date ?? 'not given'}\n`);
  for (const e of document.querySelectorAll('script, style, noscript, nav, header, footer, aside, form, svg, iframe')) e.remove();
  for (const e of document.querySelectorAll('p, li, h1, h2, h3, h4, h5, div, tr, br, blockquote')) e.append('\n\n');
  return document.body?.textContent ?? '';
}

try {
  if (!url) throw new Error('give an address');
  const res = await fetch(url, { headers: { 'User-Agent': 'histmap-build/1.0 (static atlas data script)', Accept: 'text/html,application/pdf' }, signal: AbortSignal.timeout(40_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}: use another source, do not try again`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const pdf = bytes.subarray(0, 5).toString('latin1') === '%PDF-';
  if (pdf) console.log(`PDF, last modified: ${res.headers.get('last-modified') ?? 'not given'}\n`);
  const charset = /charset=([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 3000).toString('latin1'))?.[1] ?? 'utf-8';
  const text = pdf ? pdfText(bytes) : htmlText(new TextDecoder(charset).decode(bytes));
  const paragraphs = text.split(/\n\s*\n/).map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 30);
  const wanted = expression && new RegExp(expression, 'iu');
  const chosen = wanted ? paragraphs.filter((t, i) => wanted.test(t) || (!onlyLinks && i && wanted.test(paragraphs[i - 1]))) : paragraphs;
  const out = chosen.join('\n');
  console.log(out.slice(0, LIMIT) || '(no text: the page needs scripts, or nothing matches)');
  if (out.length > LIMIT) console.log(`\n[... ${out.length - LIMIT} more characters: give an expression]`);
} catch (e) {
  console.log(`Cannot read this page: ${e.message}`);
  process.exitCode = 1;
}
