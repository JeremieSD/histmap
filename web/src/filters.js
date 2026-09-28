// MapLibre filter expressions for the item layers (spec 5.4).
import { MIN_YEAR, NO_LOWER_LIMIT } from './config.js';

export function groupFilter(groups) {
  return ['in', ['get', 'g'], ['literal', [...groups]]];
}

/**
 * The `has` guards are necessary: a comparison on an absent property is a runtime error in
 * MapLibre, and the feature then disappears silently.
 */
export function timeFilter({ from, to, undated }) {
  const lower = from <= MIN_YEAR ? NO_LOWER_LIMIT : from;
  return [
    'any',
    ['all', Boolean(undated), ['==', ['get', 'u'], 1]],
    ['all', ['has', 's'], ['<=', ['get', 's'], to], ['any', ['!', ['has', 'e']], ['>=', ['get', 'e'], lower]]],
  ];
}

export function itemsFilter(state) {
  return ['all', groupFilter(state.groups), timeFilter(state)];
}
