// Outlines of today's countries where the border data has a wrong area or none: node scripts/briefings/history/outlines.mjs
// -> outlines.json (in git): page id -> polygons [lon, lat], from Natural Earth 1:10m, the countries in the view of the
// ISO (public domain): no state gets land there that the UN does not give it.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createFetcher } from '../fetch.mjs';

const WANTED = {
  // The data of 2024 gives them land that they occupy or do not hold, or leaves such land out.
  israel: 'ISR', palestine: 'PSX', syria: 'SYR', lebanon: 'LBN', moldova: 'MDA', cyprus: 'CYP', georgia: 'GEO', armenia: 'ARM', azerbaijan: 'AZE',
  // The data has no area for them.
  liechtenstein: 'LIE', 'san-marino': 'SMR', 'vatican-city': 'VAT', comoros: 'COM', maldives: 'MDV', kiribati: 'KIR', 'marshall-islands': 'MHL', nauru: 'NRU', tuvalu: 'TUV',
  // The data has only some of the islands, or islands of another state with their name.
  'cape-verde': 'CPV', 'saint-kitts-and-nevis': 'KNA', micronesia: 'FSM', palau: 'PLW', seychelles: 'SYC', mauritius: 'MUS',
};
const get = createFetcher({ dir: fileURLToPath(new URL('../../../briefings-work/cache', import.meta.url)) });
const { features } = JSON.parse(await get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries_iso.geojson'));
const round = (v) => Math.round(v * 1000) / 1000;
const out = {};
for (const [id, code] of Object.entries(WANTED)) {
  const { geometry: g } = features.find((f) => f.properties.ADM0_A3 === code);
  out[id] = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((rings) => rings.map((ring) => ring.map((p) => p.map(round))));
}
writeFileSync(new URL('outlines.json', import.meta.url), `{\n${Object.entries(out).map(([id, p]) => `${JSON.stringify(id)}: ${JSON.stringify(p)}`).join(',\n')}\n}\n`);
console.log(`outlines.json: ${Object.keys(out).length} countries`);
