// Spec 7: marker colours must have sufficient contrast on the dark map and stay apart for
// colour-blind users (simulation: Machado et al. 2009, severity 1.0; distance: CIE76 ΔE).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ERA_DEFS } from '../../src/era-styles/index.js';
import { TOKENS } from '../../src/tokens.js';

const MIN_CONTRAST_DARK = 3; // against space and water
const MIN_CONTRAST_LAND = 2; // against land (the dark stroke helps too)
const MIN_DE_NORMAL = 20;
const MIN_DE_CVD = 7;

const toml = readFileSync(new URL('../../../builder/groups.toml', import.meta.url), 'utf8');
const TOML_GROUPS = [...toml.matchAll(/id = "([a-z]+)"\s*\nname = "[^"]*"\s*\ncolor = "(#[0-9A-Fa-f]{6})"/g)]
  .map(([, id, color]) => ({ id, color: color.toUpperCase() }));
const SAMPLE = JSON.parse(readFileSync(new URL('../../public/sample/groups.json', import.meta.url), 'utf8'));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h) => {
  const [r, g, b] = hex(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
function lab(rgbLin) {
  const [r, g, b] = rgbLin.map((v) => Math.min(1, Math.max(0, v)));
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function view(h, mode) {
  const c = hex(h).map(lin);
  if (!mode) return lab(c);
  const m = MACHADO[mode];
  return lab(m.map((row) => row[0] * c[0] + row[1] * c[1] + row[2] * c[2]));
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('group palette', () => {
  it('groups.toml has 11 groups and the sample data uses the same colours', () => {
    expect(TOML_GROUPS.length).toBe(11);
    expect(SAMPLE.map((g) => g.color.toUpperCase())).toEqual(TOML_GROUPS.map((g) => g.color));
  });

  it('every colour has sufficient contrast on the dark map', () => {
    for (const g of TOML_GROUPS) {
      expect(contrast(g.color, TOKENS.space), `${g.id} on space`).toBeGreaterThanOrEqual(MIN_CONTRAST_DARK);
      expect(contrast(g.color, TOKENS.water), `${g.id} on water`).toBeGreaterThanOrEqual(MIN_CONTRAST_DARK);
      expect(contrast(g.color, TOKENS.land), `${g.id} on land`).toBeGreaterThanOrEqual(MIN_CONTRAST_LAND);
    }
  });

  it('groups stay apart under colour-blind simulation', () => {
    for (const mode of [null, 'protan', 'deutan']) {
      const min = mode ? MIN_DE_CVD : MIN_DE_NORMAL;
      for (let i = 0; i < TOML_GROUPS.length; i++) {
        for (let j = i + 1; j < TOML_GROUPS.length; j++) {
          const a = TOML_GROUPS[i];
          const b = TOML_GROUPS[j];
          const d = dE(view(a.color, mode), view(b.color, mode));
          expect(d, `${a.id} vs ${b.id} (${mode ?? 'normal'}): ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(min);
        }
      }
    }
  });
});

describe('era marker look', () => {
  const LIGHT = 0.4; // relative luminance above which a land colour counts as light
  const light = Object.values(ERA_DEFS).filter((d) => luminance(d.palette.land) > LIGHT);

  it('the five old-map eras and the today strategy map have a light land', () => {
    expect(light.map((d) => d.id).sort()).toEqual(['blaeu', 'imperial', 'mappa', 'pictorial', 'ptolemaic', 'today']);
  });

  // The today strategy map keeps the dark marker look until Plan H task 7 sets its own.
  it('on light old-map eras the ink stroke is 1.5 px and clear on land and sea', () => {
    for (const d of light.filter((x) => x.id !== 'today')) {
      expect(d.look.strokeWidth, d.id).toBe(1.5);
      expect(contrast(d.look.stroke, d.palette.land), `${d.id} stroke on land`).toBeGreaterThanOrEqual(3);
      expect(contrast(d.look.stroke, d.palette.sea), `${d.id} stroke on sea`).toBeGreaterThanOrEqual(3);
    }
  });
});
