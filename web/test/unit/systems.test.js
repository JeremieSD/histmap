import { describe, expect, it } from 'vitest';
import { groupBySystem } from '../../src/systems.js';

const g = (slug, count) => ({ slug, name: slug, count });

describe('groupBySystem', () => {
  it('groups globes by system in solar-system order, largest count first inside a group', () => {
    const out = groupBySystem([g('mars', 728), g('earth', 1420393), g('deimos', 2), g('phobos', 2), g('moon', 1805), g('io', 28), g('europa', 6)]);
    expect(out.map((s) => s.label)).toEqual(['Earth & Moon', 'Mars & its moons', 'Jupiter & its moons']);
    expect(out[0].globes.map((x) => x.slug)).toEqual(['earth', 'moon']);
    expect(out[1].globes.map((x) => x.slug)).toEqual(['mars', 'deimos', 'phobos']);
    expect(out[2].globes.map((x) => x.slug)).toEqual(['io', 'europa']);
  });

  it('puts unknown bodies last, under "Other bodies"', () => {
    const out = groupBySystem([g('earth', 5), g('q999', 1)]);
    expect(out.at(-1)).toEqual({ label: 'Other bodies', globes: [g('q999', 1)] });
  });

  it('knows every globe in globes.toml', async () => {
    const { readFileSync } = await import('node:fs');
    const toml = readFileSync(new URL('../../../builder/globes.toml', import.meta.url), 'utf8');
    const slugs = [...toml.matchAll(/^slug = "([a-z0-9]+)"/gm)].map((m) => m[1]);
    const out = groupBySystem(slugs.map((s) => g(s, 1)));
    expect(out.find((s) => s.label === 'Other bodies')).toBeUndefined();
  });
});
