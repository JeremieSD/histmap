// "Celestial atlas" colour tokens (spec 7). style.css repeats them as custom properties;
// test/unit/tokens.test.js checks that the two agree.
export const TOKENS = {
  space: '#070b1a',
  lapis: '#101a3a',
  land: '#4a3a2a',
  water: '#162347',
  ice: '#5d5f6b',
  gilt: '#c9a54a',
  parchment: '#efe3c4',
  ink: '#d8ccb0',
};

/** Globe halo: a faint gold horizon on the dark sky. */
export const SKY = {
  'sky-color': TOKENS.space,
  'horizon-color': TOKENS.gilt,
  'fog-color': TOKENS.lapis,
  'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.8,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.25, 5, 0.15, 7, 0],
};
