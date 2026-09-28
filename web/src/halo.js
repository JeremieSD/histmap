// Gold halo around the globe (spec 7). MapLibre's atmosphere uses a fixed scattering colour,
// so the gold glow is a DOM element behind the map that follows the globe.

/** With no pitch, the visible edge of the globe includes the equator point 90° east of the centre. */
export function limbPoint([lon]) {
  let l = lon + 90;
  if (l > 180) l -= 360;
  return [l, 0];
}

/** The halo only makes sense while the whole globe is on screen and the map is not tilted. */
export function haloVisible(zoom, pitch) {
  return zoom < 4 && pitch < 1;
}

export function bindHalo(map, el) {
  const update = () => {
    if (!haloVisible(map.getZoom(), map.getPitch())) {
      el.hidden = true;
      return;
    }
    const canvas = map.getCanvas();
    const cx = canvas.clientWidth / 2;
    const cy = canvas.clientHeight / 2;
    const p = map.project(limbPoint(map.getCenter().toArray()));
    const r = Math.hypot(p.x - cx, p.y - cy);
    if (!Number.isFinite(r) || r <= 0) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.style.left = `${cx}px`;
    el.style.top = `${cy}px`;
    el.style.setProperty('--r', `${r}px`);
  };
  map.on('move', update);
  map.on('resize', update);
  map.on('styledata', update);
  update();
}
