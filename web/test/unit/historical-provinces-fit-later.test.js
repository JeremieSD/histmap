// The room of a province name at the zooms after its first zoom with room, and the agreement of the real code with the
// model of proofs/Histmap/ProvinceFit.lean. The test 'has room at each zoom where the name shows' fails on purpose: it
// shows a defect of fitZooms (names.mjs), which tests only up to the first zoom with room.
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { FIT_SHARE, NO_FIT, fitZooms, nameBox } from '../../scripts/historical-provinces/names.mjs';
import { buildEraStyle } from '../../src/era-styles/build.js';
import { ERA_DEFS } from '../../src/era-styles/index.js';
import { PROVINCE_FIT_ZOOMS, PROVINCE_LETTERINGS } from '../../src/provinces.js';

const CTX = { glyphs: 'http://x/fonts/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' };
const ptolemaic = PROVINCE_LETTERINGS.ptolemaic;
const AREA = 50000; // a large province, so the name can show at zoom 4
const NAME = 'Lugdunensis';

// `showFrom` and `shownTile_iff` of the Lean file
const showFrom = (fz, area) => Math.max(fz, area >= 40000 ? 4 : 5);
const shownInModel = (fz, area, z) => fz <= 8 && showFrom(fz, area) <= z;

describe('the model agrees with the code', () => {
  for (const era of ['ptolemaic', 'mappa']) {
    it(`the filter of the names layer of ${era} is shownTile_iff`, () => {
      const layer = buildEraStyle(ERA_DEFS[era], CTX).layers.find((l) => l.id === 'historical-province-names');
      const { filter } = featureFilter(layer.filter, 'filter');
      const fit = PROVINCE_LETTERINGS[era].fit;
      expect(layer.minzoom).toBe(4);
      expect(layer.maxzoom).toBeUndefined();
      for (const fz of [4, 5, 6, 7, 8, NO_FIT]) {
        for (const area of [2000, 39999, 40000, 900000]) {
          for (let z = 0; z <= 14; z++) {
            const drawn = z >= layer.minzoom && filter({ zoom: z }, { type: 1, properties: { k: 'plabel', area, [fit]: fz } });
            expect(drawn, `fz ${fz} area ${area} zoom ${z}`).toBe(shownInModel(fz, area, z));
          }
        }
      }
    });
  }

  it('at most 5 % of 400 points is at most 20 points, also in floating point', () => {
    expect(20 / 400 <= FIT_SHARE).toBe(true);
    expect(21 / 400 <= FIT_SHARE).toBe(false);
  });

  it('the box of a zoom has the em of emTest: 480, 272, 152, 84, 42', () => {
    const first = nameBox(NAME, AREA, 0, 4, ptolemaic);
    PROVINCE_FIT_ZOOMS.forEach((z, i) => {
      const box = nameBox(NAME, AREA, 0, z, ptolemaic);
      expect(box.hx / first.hx).toBeCloseTo([480, 272, 152, 84, 42][i] / 480, 10);
      expect(box.hy / first.hy).toBeCloseTo([480, 272, 152, 84, 42][i] / 480, 10);
    });
  });
});

describe('fitZooms and the zooms after the first zoom with room', () => {
  // The counterexample `room_later_fails` of the Lean file, in degrees: a rectangular province with the name at its
  // centre, on its east side a narrow strip of another state, and east of that the sea. In the file the box of zoom 4
  // has hx = 4800 and the strip runs from 30000 to 48000, in steps of 1/40 of hx: 0.156 hx to 0.25 hx.
  const { hx } = nameBox(NAME, AREA, 0, 4, ptolemaic);
  // why: on the cells of 0.01 degrees; a sample point at zoom 5 lies just west of 30000, and it must stay off the strip
  const on2 = (v) => Math.ceil(v * 100) / 100;
  const west = on2((30000 / 4800 / 40) * hx) + 0.01;
  const east = on2((48000 / 4800 / 40) * hx);
  const rect = (w, s, e, n) => [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
  const domain = [rect(-west, -8, west, 8)];
  const other = [rect(west, -8, east, 8)];
  // the share of the 400 points of the test box on the strip, computed here from the geometry
  const share = (z) => {
    const box = nameBox(NAME, AREA, 0, z, ptolemaic);
    let on = 0;
    for (let a = 0; a < 40; a++) {
      const x = -box.hx + ((a + 0.5) / 40) * 2 * box.hx;
      if (x >= west && x < east) on += 10;
    }
    return on / 400;
  };
  const fz = () => fitZooms([{ name: NAME, area: AREA, point: [0, 0] }], { domain, other, letterings: { ptolemaic } })[0].fz_ptolemaic;

  // why: the Lean file has 5 % at zoom 7 too; the cells of 0.01 degrees move one column of points off the strip there
  it('the example is that of the Lean file: 5 %, 7.5 %, 15 %, 2.5 %, 0 %', () => {
    expect(PROVINCE_FIT_ZOOMS.map(share)).toEqual([0.05, 0.075, 0.15, 0.025, 0]);
  });

  it('the real fitZooms gives the zoom after the last zoom with a share above 5 %', () => {
    expect(fz()).toBe(PROVINCE_FIT_ZOOMS[PROVINCE_FIT_ZOOMS.findLastIndex((z) => share(z) > FIT_SHARE) + 1]);
  });

  // why: the anti-goal of the design spec (section 4): no name with more than 5 % on the land of another area "at a zoom
  // where the name shows". The first zoom with room is 4, but the name would show at 5 and 6 with 7.5 % and 15 %. The repair
  // `stableFit` of the Lean file gives zoom 7.
  it('has room at each zoom where the name shows', () => {
    const from = fz();
    const broken = PROVINCE_FIT_ZOOMS.filter((z) => z >= from && share(z) > FIT_SHARE);
    expect(broken).toEqual([]);
  });
});
