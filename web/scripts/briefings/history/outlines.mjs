// Outlines of today's countries where the border data has a wrong area or none: node scripts/briefings/history/outlines.mjs
// -> outlines.json (in git): page id -> polygons [lon, lat], from Natural Earth 1:10m, by the rules of natural-earth.mjs.
import { writeFileSync } from 'node:fs';
import { COUNTRY_LIST } from '../countries.mjs';
import { countriesOfNaturalEarth } from '../natural-earth.mjs';

const WANTED = [
  // The data of 2024 gives them land that they occupy or do not hold, or leaves such land out.
  'israel', 'palestine', 'syria', 'lebanon', 'moldova', 'cyprus', 'georgia', 'armenia', 'azerbaijan',
  // The data has no area for them.
  'liechtenstein', 'san-marino', 'vatican-city', 'comoros', 'maldives', 'kiribati', 'marshall-islands', 'nauru', 'tuvalu',
  // The data has only some of the islands, or islands of another state with their name.
  'cape-verde', 'saint-kitts-and-nevis', 'micronesia', 'palau', 'seychelles', 'mauritius',
];
const { of } = await countriesOfNaturalEarth(COUNTRY_LIST.map((c) => c.iso3));
const round = (v) => Math.round(v * 1000) / 1000;
const out = Object.fromEntries(WANTED.map((id) => [id, of(COUNTRY_LIST.find((c) => c.id === id).iso3).map((rings) => rings.map((ring) => ring.map((p) => p.map(round))))]));
writeFileSync(new URL('outlines.json', import.meta.url), `{\n${Object.entries(out).map(([id, p]) => `${JSON.stringify(id)}: ${JSON.stringify(p)}`).join(',\n')}\n}\n`);
console.log(`outlines.json: ${Object.keys(out).length} countries`);
