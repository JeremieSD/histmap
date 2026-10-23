// Double-buffered border sources (Plan K): a new snapshot loads in a second source while the old borders stay
// on screen; when its tiles are in, its layers move into place and the old ones go, in one frame.
//
// The waiting layers lie at the bottom of the style, below the opaque background, where MapLibre loads and
// lays out their tiles but nothing of them shows. why: not opacity 0 above the old layers: the border
// opacities are data-driven, and a change from a constant 0 to them lays out the tiles again (a reload of the
// source, the blank and the races of MapLibre 6.11 that the source remake avoids). A move (moveLayer) needs no
// layout. Each new source and its layers get a new suffix `~n`, as the old ones keep their ids until they go.

export const BORDER_ROLES = ['start', 'end', 'areas'];

/** The id of a border source or layer without its suffix (`country-names~3` -> `country-names`). */
export const canonicalId = (id) => id.replace(/~\d+$/, '');

/** Whether `sid` is a border source (`borders-start`, `borders-end~2`, ...). */
export const isBorderSource = (sid) => typeof sid === 'string' && sid.startsWith('borders-');

/** The border sources of a style as built (no suffix): role -> { sid, layers } (ids, bottom first). */
export function slotsOf(style) {
  const slots = {};
  for (const role of BORDER_ROLES) {
    const sid = `borders-${role}`;
    if (!style.sources[sid]) continue;
    slots[role] = { sid, layers: style.layers.filter((l) => l.source === sid).map((l) => l.id), parked: false, url: null };
  }
  return slots;
}

/**
 * The style `next` (as built, no suffix) for an era change that keeps the borders on the map until the new ones
 * are in. `prev` is the style on the map (getStyle) and `keep` the ids of its border layers that show now.
 * The border sources and layers of `next` get the suffix `~n` and wait at the bottom of the style (empty, as
 * built). Each kept layer stays, with its source, in its place among the layers both styles share.
 * Returns { style, slots, moves, retire }: `moves` are the [layer, before] moves that put the new layers in
 * place, top first; `retire` the kept layers and sources, to remove after the moves.
 */
export function keepBorders(prev, next, keep, n) {
  const rename = (id) => `${id}~${n}`;
  const composed = next.layers;
  const border = composed.map((l) => isBorderSource(l.source));
  const renamed = composed.map((l, i) => (border[i] ? { ...l, id: rename(l.id), source: rename(l.source) } : l));
  const moves = [];
  for (let i = renamed.length - 1; i >= 0; i--) if (border[i]) moves.push([renamed[i].id, renamed[i + 1]?.id]);

  // Each kept layer goes below the first layer above it on the map that `next` has too (not a border layer),
  // so it keeps its order to the layers both styles share. why: a layer out of that order is removed and added
  // again by the style diff, which reloads its source (the tiles of the old borders, a moment before they go).
  const layers = renamed.filter((l, i) => !border[i]);
  const shared = new Set(layers.map((l) => l.id));
  const kept = prev.layers.filter((l) => keep.includes(l.id));
  for (const layer of kept) {
    const above = prev.layers.slice(prev.layers.indexOf(layer) + 1).find((l) => !isBorderSource(l.source) && shared.has(l.id));
    const at = above ? layers.findIndex((l) => l.id === above.id) : layers.length;
    layers.splice(at, 0, layer);
  }

  const sources = {};
  for (const [sid, def] of Object.entries(next.sources)) sources[isBorderSource(sid) ? rename(sid) : sid] = def;
  const keptSources = [...new Set(kept.map((l) => l.source))];
  for (const sid of keptSources) sources[sid] = prev.sources[sid];

  const slots = {};
  for (const [role, slot] of Object.entries(slotsOf(next))) {
    slots[role] = { sid: rename(slot.sid), layers: slot.layers.map(rename), parked: true, url: null };
  }
  return {
    style: { ...next, sources, layers: [...renamed.filter((l, i) => border[i]), ...layers] },
    slots,
    moves,
    retire: { layers: kept.map((l) => l.id), sources: keptSources },
  };
}
