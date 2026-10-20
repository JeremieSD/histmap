// Imperial atlas motifs (era-styles spec 5.2): the small, precise steel-engraved vignettes of the
// Victorian and German school atlases (Stieler, Johnston, Philips). A fine, even black line; tone
// from machine-ruled parallel lines (no wash, no wobble: the precision of the steel plate is the
// manner); a few touches of hand colour (a red funnel, a copper statue, green tea). Relief is drawn
// as plan-view hachures, forts as their bastioned trace, as on the maps themselves.

const INK = '#1c1d22';
const PAPER = '#fbf8ef'; // lit faces: paler than any land fill, so that a drawing reads on it
const GREY = '#d8d6cf'; // a light ruled tint, for faces in half shade
const RED = '#b5352b';
const GREEN = '#a8bf8f';
const SAND = '#eadcb4';
const BRICK = '#dcbca6';
const GLASS = '#dce6e8';
const COPPER = '#c99a72'; // the Statue of Liberty was copper-brown until about 1900

/** Ruled tints: `rule` (light, horizontal), `dark` (close, horizontal) and `cross` (lattice). */
const DEFS = `<defs><pattern id="rule" width="4" height="1.6" patternUnits="userSpaceOnUse"><path d="M0 0.4H4" stroke="${INK}" stroke-width="0.5"/></pattern><pattern id="dark" width="4" height="1.1" patternUnits="userSpaceOnUse"><path d="M0 0.3H4" stroke="${INK}" stroke-width="0.6"/></pattern><pattern id="cross" width="2.2" height="2.2" patternUnits="userSpaceOnUse"><path d="M0 0L2.2 2.2M2.2 0L0 2.2" stroke="${INK}" stroke-width="0.35"/></pattern></defs>`;

/** An SVG document on a `size`×`size` view box with the fine steel line defaults. */
const svg = (body, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
${DEFS}
${body}
</svg>`;

/** The area `d` with a ruled tint (`rule` or `dark`) and no outline. */
const ruled = (d, tint = 'rule') => `<path d="${d}" fill="url(#${tint})" stroke="none"/>`;

/** Engraved water: rows of ruled lines of uneven length, top row at `y`. */
function water(y, x1 = 3, x2 = 61, rows = 3) {
  let d = '';
  for (let r = 0; r < rows; r++) {
    const yy = y + r * 2.4;
    const inset = r * 3;
    for (let x = x1 + inset + (r % 2) * 4; x < x2 - inset - 2; x += 11) d += `M${x} ${yy}h${Math.min(8, x2 - inset - x)}`;
  }
  return `<path d="${d}" stroke-width="0.55"/>`;
}

/** A ground line at `y` with a band of ruled shading below it. */
const ground = (y, x1 = 4, x2 = 60) => `${ruled(`M${x1 + 2} ${y} H${x2 - 2} L${x2 - 6} ${y + 3.5} H${x1 + 6} Z`)}
<path d="M${x1} ${y} H${x2}" stroke-width="0.9"/>`;

/** A spoked wheel at (x, y) of radius r. */
function wheel(x, y, r) {
  let spokes = '';
  for (let a = 0; a < 180; a += 45) {
    const dx = (r * Math.cos((a * Math.PI) / 180)).toFixed(2);
    const dy = (r * Math.sin((a * Math.PI) / 180)).toFixed(2);
    spokes += `M${x - dx} ${y - dy}L${x + Number(dx)} ${y + Number(dy)}`;
  }
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${PAPER}" stroke-width="0.9"/><path d="${spokes}" stroke-width="0.4"/>`;
}

/** A small palm at x with its foot at y. */
const palm = (x, y, h = 18) => `<path d="M${x} ${y} Q${x + 1.5} ${y - h / 2} ${x + 0.5} ${y - h}" stroke-width="1.1"/>
<path d="M${x + 0.5} ${y - h} q-4 -2 -8 1 M${x + 0.5} ${y - h} q-3 -4 -7 -4 M${x + 0.5} ${y - h} q1 -4 5 -5 M${x + 0.5} ${y - h} q4 -1 7 2 M${x + 0.5} ${y - h} q3 2 4 6" stroke-width="0.8"/>`;

/** A puff of smoke from (x, y) drifting left, in ruled tint: `w` long. */
const smoke = (x, y, w = 22, h = 7) => `<path d="M${x} ${y} C${x - w * 0.15} ${y - h * 0.8} ${x - w * 0.45} ${y - h * 0.4} ${x - w * 0.6} ${y - h} C${x - w * 0.75} ${y - h * 1.4} ${x - w * 0.9} ${y - h * 0.9} ${x - w} ${y - h * 1.2} C${x - w * 0.85} ${y - h * 0.3} ${x - w * 0.6} ${y - h * 0.1} ${x - w * 0.4} ${y + h * 0.1} C${x - w * 0.25} ${y + h * 0.2} ${x - w * 0.1} ${y + h * 0.1} ${x} ${y} Z" fill="url(#rule)" stroke-width="0.4"/>`;

/** Plan-view hachures (Lehmann's relief) along the spine `pts`: short downslope strokes, heavier on the shaded (south-east) side. */
function hachures(pts, reach = 9) {
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) seg.push([pts[i], pts[i + 1]]);
  const total = seg.reduce((s, [[a, b], [c, d]]) => s + Math.hypot(c - a, d - b), 0);
  let lit = '';
  let shade = '';
  let run = 0;
  for (const [[x1, y1], [x2, y2]] of seg) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    for (let s = 0; s < len; s += 1) {
      const t = (run + s) / total;
      const k = Math.sin(Math.PI * Math.min(Math.max(t, 0.04), 0.96)) ** 0.7;
      const [px, py] = [x1 + ux * s, y1 + uy * s];
      const [nx, ny] = [-uy, ux]; // normal: left of the spine
      const shadeSide = nx + ny > 0 ? 1 : -1; // the side facing south-east
      const a = (reach * k * (0.8 + 0.2 * Math.sin(run + s))).toFixed(1);
      const b = (reach * 0.55 * k * (0.8 + 0.2 * Math.cos(run + s))).toFixed(1);
      const from = (n, d) => `M${(px + n[0] * 1.2).toFixed(1)} ${(py + n[1] * 1.2).toFixed(1)}l${(n[0] * d).toFixed(1)} ${(n[1] * d).toFixed(1)}`;
      shade += from([nx * shadeSide, ny * shadeSide], Number(a));
      lit += from([-nx * shadeSide, -ny * shadeSide], Number(b));
    }
    run += len;
  }
  return `<path d="${shade}" stroke-width="0.7" stroke-linecap="butt"/>
<path d="${lit}" stroke-width="0.35" stroke-linecap="butt"/>`;
}

/** A bastioned trace (a star fort in plan) around (cx, cy): the points of `n` bastions at radius r. */
function trace(cx, cy, r, n = 5) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k * 360) / n - 90;
    for (const [da, rr] of [[-27, 0.56], [-19, 0.7], [0, 1], [19, 0.7], [27, 0.56]]) {
      const t = ((a + da) * Math.PI) / 180;
      pts.push(`${(cx + r * rr * Math.cos(t)).toFixed(2)} ${(cy + r * rr * Math.sin(t)).toFixed(2)}`);
    }
  }
  return `M${pts.join('L')}Z`;
}

/** Motifs by subject: SVG strings on a 64×64 view box. */
const MOTIFS = {
  steamship: svg(`${water(48)}
${smoke(27, 21, 24, 6)}
${smoke(37, 21, 20, 5)}
<path d="M14 37 L12.5 11 M45.5 34 L44 13 M53.5 37 L52.5 20" stroke-width="0.9"/>
<path d="M12.5 11 L7 37 M12.5 11 L44 13 M44 13 L59.5 35.5 M52.5 20 L60 35" stroke-width="0.35"/>
<path d="M9 16.5 H17 M9.6 22 H16.4 M40 18 H48 M40.6 23 H47.4 M49.5 24 H55.5" stroke-width="1.6"/>
<path d="M7 37 H57 L60.5 35 L56 45.5 H11 Q7 43.5 7 37 Z" fill="${INK}"/>
<path d="M9 39.3 H56.4" stroke="${PAPER}" stroke-width="1.2"/>
<path d="M10.5 39.3 H55.4" stroke="${INK}" stroke-width="0.9" stroke-dasharray="0.9 2" stroke-linecap="butt"/>
<path d="M11.5 44.6 H55.2" stroke="${RED}" stroke-width="0.9"/>
<path d="M20 37 V34 H45 V37" fill="${PAPER}" stroke-width="0.7"/>
<path d="M26 34 L24.2 21 H28.8 L30.4 34 Z M36 34 L34.2 21 H38.8 L40.4 34 Z" fill="${RED}" stroke-width="0.7"/>
<path d="M24.45 22.8 L24.2 21 H28.8 L29.05 22.8 Z M34.45 22.8 L34.2 21 H38.8 L39.05 22.8 Z" fill="${INK}" stroke-width="0.5"/>
<path d="M7.5 37 L6 31" stroke-width="0.6"/><path d="M6 31 L2.5 31.6 L3.2 34 L6.6 33.4 Z" fill="${RED}" stroke-width="0.4"/>`),

  railway: svg(`${smoke(53, 24, 30, 7)}
${ruled('M4 47.5 H60 L56 54 H8 Z')}
<path d="M3 47.5 H61" stroke-width="1.2"/>
<path d="M7 47.5 v1.6 M11 47.5 v1.6 M15 47.5 v1.6 M19 47.5 v1.6 M23 47.5 v1.6 M27 47.5 v1.6 M31 47.5 v1.6 M35 47.5 v1.6 M39 47.5 v1.6 M43 47.5 v1.6 M47 47.5 v1.6 M51 47.5 v1.6 M55 47.5 v1.6" stroke-width="0.6"/>
<path d="M3.5 41.5 V32.5 Q10.5 30 17.5 32.5 V41.5 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M5.5 34.5 h2.5 v3 h-2.5 Z M9.8 34.5 h2.5 v3 h-2.5 Z M14 34.5 h2 v3 h-2 Z" fill="${INK}" stroke="none"/>
<path d="M19.5 41.5 V35 H29 V41.5 Z" fill="${INK}"/>
<path d="M30 41.5 V30 H37.5 V41.5" fill="${PAPER}" stroke-width="0.9"/>
<path d="M29 30 H38.5" stroke-width="1.3"/>
<path d="M31.5 32 h3.5 v3.5 h-3.5 Z" fill="${INK}" stroke="none"/>
<path d="M37.5 34 H54 V41.5 H37.5 Z" fill="${INK}"/>
<path d="M54 33 H57 V41.5 H54" fill="${INK}"/>
<path d="M42.5 34 Q44.5 29.5 46.5 34 Z" fill="${INK}"/>
<path d="M51.5 34 V27 L50.2 24.6 H55.8 L54.5 27 V34 Z" fill="${INK}"/>
<path d="M57 41.5 L60 44.5 H55" stroke-width="0.8"/>
<path d="M3.5 41.8 H57" stroke-width="0.8"/>
${wheel(7, 44.5, 2.6)}${wheel(14, 44.5, 2.6)}${wheel(22, 44.8, 2.3)}${wheel(27, 44.8, 2.3)}${wheel(41.5, 42.7, 4.6)}${wheel(51.5, 45, 2.4)}`),

  mine: svg(`${smoke(60.5, 20, 16, 4)}
${ground(50, 2, 62)}
<path d="M3 50 L15 33 L29 50 Z" fill="${GREY}" stroke-width="0.8"/>
${ruled('M15 33 L29 50 H19 Z', 'dark')}
<path d="M35 50 L42.5 17 L50 50 M42.5 17 L56 50" stroke-width="1.2"/>
<path d="M37.2 41 H47.8 M39.3 32 H45.7 M40.9 25 H44.1 M37.2 41 L45.7 32 M39.3 32 L44.1 25 M47.8 41 L52.5 41.5" stroke-width="0.6"/>
<circle cx="42.5" cy="15" r="3.6" fill="${PAPER}" stroke-width="0.9"/>
<path d="M39.5 13 L45.5 17 M45.5 13 L39.5 17 M42.5 11.4 V18.6" stroke-width="0.4"/>
<path d="M46 15 L55 39" stroke-width="0.4"/>
<path d="M52 50 V39 H62 V50" fill="${BRICK}" stroke-width="0.9"/>
<path d="M51 39 L57 34.5 L63 39" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M57 39 H62 V50 H57 Z')}
<path d="M54 42 h2 v3 h-2 Z" fill="${INK}" stroke="none"/>
<path d="M59.8 35.5 V21 H61.6 V37" fill="${INK}" stroke-width="0.6"/>
<path d="M8 59.5 L16 53.5 M8 53.5 L16 59.5" stroke-width="1.1"/><path d="M14.8 52.4 l2.4 2.4 M6.8 52.4 l-1.8 2.6 M6.4 53.8 l2.4 -2.4 M15.2 55 l2.4 -2.4" stroke-width="1.6" stroke-linecap="butt"/>`),

  factory: svg(`${smoke(47, 9, 26, 6)}
${smoke(13, 15, 12, 4)}
${ground(52, 2, 62)}
<path d="M4 52 V26 H38 V52 Z" fill="${BRICK}" stroke-width="0.9"/>
<path d="M3 26 L21 21 L39 26" fill="${PAPER}" stroke-width="0.9"/>
${(() => {
    let d = '';
    for (const y of [29, 35, 41]) for (let x = 6.5; x < 36; x += 4.2) d += `M${x} ${y}h2v3.4h-2Z`;
    return `<path d="${d}" fill="${INK}" stroke="none"/>`;
  })()}
<path d="M18.5 52 V46 H23.5 V52" fill="${INK}" stroke-width="0.6"/>
<path d="M38 52 V40 L42 35 V40 L46 35 V40 L50 35 V40 L54 35 V40 L58 35 V40 L60.5 37 V52 Z" fill="${PAPER}" stroke-width="0.8"/>
${ruled('M42 35 V40 L38 40 Z M46 35 V40 L42 40 Z M50 35 V40 L46 40 Z M54 35 V40 L50 40 Z M58 35 V40 L54 40 Z', 'dark')}
${ruled('M38 43 H60.5 V52 H38 Z')}
<path d="M44.5 52 V9.5 H47.5 V52" fill="${BRICK}" stroke-width="0.8"/>
<path d="M44 11.5 H48 M44 9.5 H48" stroke-width="0.9"/>
<path d="M11 26 V15 H14 V26" fill="${BRICK}" stroke-width="0.8"/>
<path d="M10.6 15 H14.4" stroke-width="1"/>`),

  telegraph_cable: svg(`${water(46, 3, 61)}
<path d="M7 38 V20 M13 38 V18 M19 38 V18 M45 38 V18 M51 38 V18 M57 38 V20" stroke-width="0.7"/>
<path d="M4 23 H10 M10 22 H16 M16 22 H22 M42 22 H48 M48 22 H54 M54 23 H60" stroke-width="1.1"/>
<path d="M7 20 L19 18 M45 18 L57 20 M7 20 L3 37 M57 20 L61 37" stroke-width="0.3"/>
<path d="M23 36 V27.5 h2.2 V36 M27.2 36 V27.5 h2.2 V36 M34.6 36 V27.5 h2.2 V36 M38.8 36 V27.5 h2.2 V36 M43 36 V28.5 h2.2 V36" fill="${INK}" stroke-width="0.5"/>
<path d="M3 37 H61 L59.5 42.5 H5.5 Z" fill="${INK}"/>
<path d="M5 39 H59.6" stroke="${PAPER}" stroke-width="0.7"/>
<path d="M28.5 37 A3.6 3.6 0 0 1 35.7 37 Z" fill="${PAPER}" stroke-width="0.7"/>
<path d="M30 37 L32.1 34 L34.2 37 M32.1 33.4 V37" stroke-width="0.35"/>
<path d="M4 41.5 Q1.5 46 4 50.5 Q6 54 12 54 H61" stroke-width="0.9" stroke-dasharray="2.4 1.4"/>`),

  // One drawing for two subjects with their own dates: a ship canal between stone embankments, with
  // a small steamer and a lighthouse at its entrance (Erie 1825, Suez 1869).
  canal: svg(`<path d="M2 36 L62 33.5 V37 L2 40 Z" fill="${SAND}" stroke-width="0.6"/>
${ruled('M2 40 L62 37 V42 L2 49 Z')}
<path d="M2 40 L62 37 M2 49 L62 42" stroke-width="1"/>
<path d="M8 43.2 h8 M22 42.6 h10 M40 40.8 h12 M14 46.4 h7 M30 44.6 h9" stroke-width="0.45"/>
<path d="M2 49 L62 42 V45 L2 55 Z" fill="${SAND}" stroke-width="0.6"/>
${ruled('M2 49 L62 42 V45 L2 55 Z')}
<path d="M23 41.6 H42 L44 39.6 L41.6 43.3 H25 Z" fill="${INK}" stroke-width="0.6"/>
<path d="M28 41.6 V39.6 H37 V41.6" fill="${PAPER}" stroke-width="0.5"/>
<path d="M32.5 39.6 L32 34.5 H34 L34.6 39.6 Z" fill="${INK}" stroke-width="0.5"/>
<path d="M26.5 41.6 L26 31 M39 39.6 L38.6 32" stroke-width="0.5"/>
${smoke(33, 34, 13, 3.5)}
<path d="M54 34 L55 21 H57.2 L58.2 34 Z" fill="${PAPER}" stroke-width="0.8"/>
${ruled('M56.1 21 H57.2 L58.2 34 H56.4 Z', 'dark')}
<path d="M54.2 21 H58 M54.8 21 V18.2 H57.4 V21 M54.6 18.2 L56.1 16.6 L57.6 18.2" stroke-width="0.6"/>
<path d="M53 19.4 l-4 -1.2 M53 20.4 l-4.4 0.6 M59.2 19.4 l4 -1.2 M59.2 20.4 l4.4 0.6" stroke-width="0.35"/>
<path d="M5 35.8 l0 -4 l2 1 M11 35.5 l0 -3.5" stroke-width="0.5"/>`),

  cotton: svg(`${ground(53)}
<path d="M20 53 C20 44 19 36 21 26 M20 45 C16 40 13 38 10 33 M20.4 38 C24 35 27 33 30 27 M20.6 31 C17 28 15 25 14 20" stroke-width="0.9"/>
<path d="M12 44 q-4 -1 -6 2 q3 2 6 -2 Z M28 42 q4 -2 7 1 q-4 2 -7 -1 Z" fill="${GREEN}" stroke-width="0.6"/>
${[[10, 31], [30, 25], [14, 18], [21, 23.5]].map(([x, y]) => `<path d="M${x - 3.6} ${y + 2.2} L${x} ${y + 4.6} L${x + 3.6} ${y + 2.2}" stroke-width="0.8"/>
<circle cx="${x - 1.8}" cy="${y}" r="2.4" fill="${PAPER}" stroke-width="0.6"/><circle cx="${x + 1.8}" cy="${y}" r="2.4" fill="${PAPER}" stroke-width="0.6"/><circle cx="${x}" cy="${y - 2}" r="2.5" fill="${PAPER}" stroke-width="0.6"/>`).join('\n')}
<path d="M36 53 V35 L41 31 H59 V49 L54 53 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M36 35 H54 V53 M54 35 L59 31" stroke-width="0.8"/>
${ruled('M54 35 L59 31 V49 L54 53 Z', 'dark')}
${ruled('M36 35 H54 V38 H36 Z')}
<path d="M36 40.5 H54 L59 36.5 M36 47 H54 L59 43" stroke-width="1"/>
<path d="M44 31 q1 -2.5 3 -1 q1.5 -2 3 0" stroke-width="0.5"/>`),

  tea: svg(`${ground(55, 2, 62)}
${ruled('M2 55 Q20 44 62 40 V55 Z')}
<path d="M2 47 Q24 36 62 31 M2 55 Q20 44 62 40" stroke-width="0.6"/>
${[[6, 46.5], [13, 43.7], [20, 41.2], [27, 39], [34, 37.1], [41, 35.5], [48, 34.1], [55, 32.9]]
    .map(([x, y]) => `<path d="M${x - 3.6} ${y + 0.4} Q${x - 3.6} ${y - 4.2} ${x} ${y - 4.4} Q${x + 3.6} ${y - 4.2} ${x + 3.6} ${y + 0.4} Z" fill="${GREEN}" stroke-width="0.7"/>`).join('\n')}
${[[9, 54.5], [17, 52.4], [25, 50.4], [33, 48.6], [41, 47], [49, 45.6], [57, 44.4]]
    .map(([x, y]) => `<path d="M${x - 3.8} ${y + 0.4} Q${x - 3.8} ${y - 4.6} ${x} ${y - 4.8} Q${x + 3.8} ${y - 4.6} ${x + 3.8} ${y + 0.4} Z" fill="${GREEN}" stroke-width="0.7"/>${ruled(`M${x} ${y - 4.6} Q${x + 3.8} ${y - 4.5} ${x + 3.8} ${y + 0.4} H${x} Z`, 'dark')}`).join('\n')}
<path d="M10 33 C10 26 11 20 10 12 M10 22 L5 17 M10 18 L15 13" stroke-width="0.9"/>
<path d="M10 12 Q3 13 3 9 Q6 4 10 5 Q15 3 17 8 Q19 12 13 13 Z" fill="${GREEN}" stroke-width="0.7"/>
${ruled('M10 8 Q15 3 17 8 Q19 12 13 13 Z')}`),

  sheep: svg(`${ground(52)}
<path d="M22 47 V52 M27 48 V52.2 M43 48 V52 M48 47 V52" stroke-width="1.1"/>
<path d="M16 34 Q14 28 20 27 Q22 22 28 24 Q32 20 37 23 Q42 20 46 24 Q52 23 53 29 Q57 32 54 37 Q55 43 49 44 Q46 49 40 46.5 Q35 50 30 46.5 Q24 49 21 44 Q15 42 16 34 Z" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M17 40 Q24 49 30 46.5 Q35 50 40 46.5 Q46 49 49 44 Q55 43 54.5 38 Q40 42 17 40 Z')}
<path d="M22 31 q2 -2 4 0 M29 28 q2 -2 4 0 M37 28 q2 -2 4 0 M44 30 q2 -2 4 0 M25 36 q2 -2 4 0 M33 34 q2 -2 4 0 M41 35 q2 -2 4 0 M48 37 q2 -2 4 0" stroke-width="0.5"/>
<path d="M17 33 Q12 30 9 32 Q6 34 6.5 38 Q8 41 11 40 Q15 39 17 37 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M14 31.5 Q19 29 19 33.5 Q19 37 15.5 36.5 Q13 36 13.6 34 Q14.2 32.6 15.8 33.4" stroke-width="1.1"/>
<circle cx="10.5" cy="35" r="0.6" fill="${INK}" stroke="none"/>`),

  whale: svg(`${water(46, 2, 62, 4)}
<path d="M6 34 Q6 27 13 27 H30 Q42 28 49 34 Q53 36 56 34 L60 28 Q60 33 58 36 L62 38 Q57 38 55 38 Q48 42 38 42 H14 Q6 42 6 34 Z" fill="${INK}"/>
<path d="M12 29.5 H28 Q38 30 44 33" stroke="${PAPER}" stroke-width="0.5"/>
<path d="M10 40 Q9 37 7 36" stroke="${PAPER}" stroke-width="0.4"/>
<circle cx="11.5" cy="35" r="0.7" fill="${PAPER}" stroke="none"/>
<path d="M9 27 Q6 21 3 18 M9 27 Q8 20 10 15 M9 27 Q12 21 16 19" stroke-width="0.5" stroke-dasharray="1 0.8"/>
<path d="M33 22.5 Q42 25 54 22.5 L52 25 H35 Z" fill="${PAPER}" stroke-width="0.8"/>
<path d="M37 22.9 L33 15 M41 23.4 L38 15.5 M45 23.4 L44 15.5 M49 23 L50 16" stroke-width="0.6"/>
<path d="M36 22.9 L28.5 26.5" stroke-width="0.6"/>
<circle cx="35.5" cy="21" r="1" fill="${INK}" stroke="none"/><path d="M35.5 22 V23.2" stroke-width="1"/>`),

  lighthouse: svg(`${water(51, 2, 62, 3)}
<path d="M14 52 Q16 44 22 43 L27 41 H38 L43 43 Q49 44 51 52 Z" fill="${GREY}" stroke-width="0.8"/>
${ruled('M38 41 L43 43 Q49 44 51 52 H39 Z', 'dark')}
<path d="M27.5 42 L29.4 19.5 H34.6 L36.5 42 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M28.5 31 H35.5 L35.7 34 H28.3 Z M29.2 23 H34.8 L35 26 H29 Z" fill="${RED}" stroke-width="0.5"/>
${ruled('M32 19.5 H34.6 L36.5 42 H32 Z')}
<path d="M28 19.5 H36 M28 18 H36 M28 18 V19.5 M30 18 V19.5 M32 18 V19.5 M34 18 V19.5 M36 18 V19.5" stroke-width="0.5"/>
<path d="M29.5 18 V12 H34.5 V18" fill="${GLASS}" stroke-width="0.7"/>
<path d="M31.2 12 V18 M32.8 12 V18" stroke-width="0.35"/>
<path d="M29 12 Q32 7.5 35 12 Z" fill="${INK}" stroke-width="0.5"/>
<path d="M32 9 V6" stroke-width="0.5"/>
<path d="M28 14 L6 9 M28 15.5 L4 16 M28 17 L8 22 M36 14 L58 9 M36 15.5 L60 16 M36 17 L56 22" stroke-width="0.35" stroke-dasharray="3 1.2"/>`),

  fort: svg(`<path d="${trace(32, 33, 30)}" fill="${GREY}" stroke-width="0.5"/>
<path d="${trace(32, 33, 30)} ${trace(32, 33, 25)}" fill="url(#rule)" fill-rule="evenodd" stroke="none"/>
<path d="${trace(32, 33, 25)}" fill="${PAPER}" stroke-width="1.1"/>
<path d="${trace(32, 33, 20)}" stroke-width="0.5"/>
<path d="${trace(32, 33, 30)}" stroke-width="0.5" stroke-dasharray="1.2 0.9"/>
<path d="M27 35 h4 v3 h-4 Z M33 35 h4 v3 h-4 Z M28.5 29 h7 v3 h-7 Z" fill="${INK}" stroke="none"/>
<path d="M32 29 V18.5" stroke-width="0.6"/>
<path d="M32 18.5 H38.5 V22.6 H32 Z" fill="${RED}" stroke-width="0.4"/>`),

  explorer_camp: svg(`${ground(52)}
${palm(10, 52, 26)}
<path d="M18 52 L27 31 L36 52 Z" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M27 31 L36 52 H28 Z', 'dark')}
<path d="M25 52 L27 44 L29 52" fill="${INK}" stroke-width="0.6"/>
<path d="M36 52 L44 35 L52 52 Z" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M44 35 L52 52 H45 Z', 'dark')}
<path d="M27 31 V26 M44 35 V30" stroke-width="0.7"/>
<path d="M56 52 V24" stroke-width="0.8"/>
<path d="M56 24 H63 V29 H56 Z" fill="${RED}" stroke-width="0.4"/>
<path d="M14.5 52 L18 49 L21.5 52 M15.5 49.8 L20.5 51.6 M20.5 49.8 L15.5 51.6" stroke-width="0.6"/>
<path d="M18 48.5 Q17 45 18.6 42 Q20 39 19 36" stroke-width="0.4" stroke-dasharray="1.2 0.8"/>`),

  crystal_palace: svg(`${ground(50, 1, 63)}
<path d="M2 50 V38 H12 V33 H22 V50 Z M62 50 V38 H52 V33 H42 V50 Z" fill="${GLASS}" stroke-width="0.8"/>
<path d="M22 50 V30 A10 10 0 0 1 42 30 V50 Z" fill="${GLASS}" stroke-width="0.9"/>
${(() => {
    let d = '';
    for (let x = 3.5; x < 22; x += 1.6) d += `M${x.toFixed(1)} ${x < 12 ? 38 : 33}V50`;
    for (let x = 43.6; x < 62; x += 1.6) d += `M${x.toFixed(1)} ${x > 52 ? 38 : 33}V50`;
    for (let x = 23.6; x < 41; x += 1.6) d += `M${x.toFixed(1)} 30V50`;
    for (let a = 15; a < 180; a += 15) {
      const t = (a * Math.PI) / 180;
      d += `M32 30L${(32 - 10 * Math.cos(t)).toFixed(2)} ${(30 - 10 * Math.sin(t)).toFixed(2)}`;
    }
    return `<path d="${d}" stroke-width="0.3"/>`;
  })()}
<path d="M2 44 H62 M2 38 H22 M42 38 H62 M22 30 H42" stroke-width="0.6"/>
<path d="M25.5 30 A6.5 6.5 0 0 1 38.5 30" stroke-width="0.5"/>
${ruled('M2 44 H62 V50 H2 Z')}
<path d="M28.5 50 V44 H35.5 V50" fill="${INK}" stroke-width="0.5"/>
<path d="M32 20 V14 M12 33 V29 M52 33 V29" stroke-width="0.5"/>
<path d="M32 14 l4 1.2 l-4 1.2 M12 29 l3 1 l-3 1 M52 29 l3 1 l-3 1" fill="${RED}" stroke-width="0.4"/>`),

  eiffel_tower: svg(`<path d="M12 58 H52" stroke-width="0.9"/>
<path d="M14 58 Q24 40 29.6 22 H34.4 Q40 40 50 58 H43 Q38 49 32 49 Q26 49 21 58 Z" fill="url(#cross)" stroke-width="0.9"/>
<path d="M14 58 Q24 40 29.6 22 M50 58 Q40 40 34.4 22 M21 58 Q26 49 32 49 Q38 49 43 58" stroke-width="1"/>
<path d="M29.6 22 L31 8 H33 L34.4 22 Z" fill="url(#cross)" stroke-width="0.8"/>
<path d="M19.5 41.5 H44.5 V44 H19.5 Z M27.7 27 H36.3 V28.8 H27.7 Z M30.6 12 H33.4 V13.4 H30.6 Z" fill="${PAPER}" stroke-width="0.8"/>
<path d="M32 8 V3" stroke-width="0.6"/>
<path d="M32 3 L35.5 4 L32 5" fill="${RED}" stroke-width="0.3"/>
${ruled('M34.4 22 Q40 40 50 58 H45 Q40 44 33.4 22 Z', 'dark')}`),

  brooklyn_bridge: svg(`${water(46, 2, 62, 4)}
<path d="M2 38 H62 V40.5 H2 Z" fill="${PAPER}" stroke-width="0.8"/>
<path d="M16 46 V15 H23 V46 Z M41 46 V15 H48 V46 Z" fill="${GREY}" stroke-width="0.9"/>
${ruled('M20.5 15 H23 V46 H20.5 Z M45.5 15 H48 V46 H45.5 Z', 'dark')}
<path d="M17 36 V25 Q18 22.5 19 25 V36 Z M20 36 V25 Q21 22.5 22 25 V36 Z M42 36 V25 Q43 22.5 44 25 V36 Z M45 36 V25 Q46 22.5 47 25 V36 Z" fill="${INK}" stroke-width="0.4"/>
<path d="M15.4 15 H23.6 M40.4 15 H48.6 M15.4 17 H23.6 M40.4 17 H48.6" stroke-width="0.7"/>
<path d="M2 37.5 Q11 32 19.5 15.5 Q32 37.5 44.5 15.5 Q53 32 62 37.5" stroke-width="0.9"/>
${(() => {
    let d = '';
    for (let x = 25; x < 40; x += 1.5) {
      const t = (x - 19.5) / 25;
      const y = 15.5 + 4 * 22 * t * (1 - t);
      d += `M${x} ${y.toFixed(2)}V38`;
    }
    for (let x = 4; x < 16; x += 1.5) d += `M${x} ${(37.5 - ((x - 2) / 17.5) ** 1.6 * 22).toFixed(2)}V38`;
    for (let x = 50; x < 62; x += 1.5) d += `M${x} ${(37.5 - ((62 - x) / 17.5) ** 1.6 * 22).toFixed(2)}V38`;
    return `<path d="${d}" stroke-width="0.3"/>`;
  })()}
<path d="M19.5 15.5 L27 38 M19.5 15.5 L12 38 M44.5 15.5 L37 38 M44.5 15.5 L52 38" stroke-width="0.35"/>`),

  statue_of_liberty: svg(`<path d="M6 60 L14 53 L10 50 H22 L26 46 H38 L42 50 H54 L50 53 L58 60 Z" fill="${GREY}" stroke-width="0.7"/>
${ruled('M32 46 H38 L42 50 H54 L50 53 L58 60 H32 Z', 'dark')}
<path d="M24 50 L25.5 36 H38.5 L40 50 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M24.6 44 H39.4 M25.3 38.5 H38.7" stroke-width="0.5"/>
${ruled('M32 36 H38.5 L40 50 H32 Z')}
<path d="M27.5 36 L28.5 32 H35.5 L36.5 36 Z" fill="${PAPER}" stroke-width="0.7"/>
<path d="M29 32 Q28 24 30 18 Q31 15.5 33 15.5 Q35 16 35 19 Q36 25 35 32 Z" fill="${COPPER}" stroke-width="0.8"/>
${ruled('M32.5 16 Q35 16 35 19 Q36 25 35 32 H32.5 Z', 'dark')}
<path d="M30.5 25 L33.5 32 M32 21 L34.5 28" stroke-width="0.4"/>
<path d="M33.6 17.5 L36.5 9" stroke-width="1.6"/>
<path d="M35.8 9.2 L37.6 9.8 L37.8 8 Z" fill="${INK}" stroke-width="0.6"/>
<path d="M36.5 7.7 Q35.6 5.6 37.2 4 Q37.4 5.6 38.4 6 Q38.8 7.2 37.8 7.9 Z" fill="${RED}" stroke-width="0.4"/>
<circle cx="31.7" cy="13.6" r="1.8" fill="${COPPER}" stroke-width="0.6"/>
<path d="M31.7 11.8 V9.6 M30.3 12 L28.9 10.2 M33.1 12 L34.5 10.2 M29.9 13 L27.6 12.2" stroke-width="0.45"/>
<path d="M29.6 22 L27.8 24.4 L29.2 25.4 L30.6 23" fill="${COPPER}" stroke-width="0.5"/>`),

  pyramid: svg(`${ground(52)}
<path d="M8 52 L28 22 L48 52 Z" fill="${SAND}" stroke-width="0.9"/>
${ruled('M28 22 L48 52 H34 Z', 'dark')}
<path d="M28 22 L34 52" stroke-width="0.7"/>
<path d="M38 52 L50 34 L62 52 Z" fill="${SAND}" stroke-width="0.8"/>
${ruled('M50 34 L62 52 H53 Z', 'dark')}
<path d="M50 34 L53 52" stroke-width="0.6"/>
<path d="M14 56 h3 M30 55.5 h4 M46 56.5 h3" stroke-width="0.5"/>
${palm(6, 52, 18)}`),

  sugar_cane: svg(`${ground(54)}
${[[10, 18], [16, 12], [22, 16], [28, 10], [34, 15]].map(([x, top]) => {
    let nodes = '';
    for (let y = top + 6; y < 54; y += 6) nodes += `M${x - 1.3} ${y}h2.6`;
    return `<path d="M${x} 54 V${top}" stroke-width="1.6"/><path d="M${x} 54 V${top}" stroke="${GREEN}" stroke-width="0.7"/><path d="${nodes}" stroke-width="0.6"/>
<path d="M${x} ${top + 2} Q${x - 7} ${top - 2} ${x - 10} ${top + 6} M${x} ${top + 2} Q${x + 7} ${top - 3} ${x + 9} ${top + 5} M${x} ${top + 12} Q${x + 6} ${top + 9} ${x + 8} ${top + 16}" stroke-width="0.6"/>`;
  }).join('\n')}
<path d="M42 54 V36 H58 V54 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M41 36 L50 30 L59 36" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M50 36 H58 V54 H50 Z')}
<path d="M47 54 V47 H52 V54" fill="${INK}" stroke="none"/>
<path d="M54 30 V14 H56.6 V33" fill="${BRICK}" stroke-width="0.7"/>
${smoke(55.5, 13, 14, 3.5)}`),

  elephant: svg(`${ground(53)}
<path d="M18 30 Q20 19 32 18 Q46 17 52 25 Q56 31 54 40 L53 53 H47.5 L47 43 Q40 45 33 43 L32 53 H26.5 L26 42 Q22 41 21 38 Q18 40 15 46 Q13 50 10 50 Q12 47 13 43 Q15 37 18 30 Z" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M22 38 Q32 46 47 43 L47.5 53 H53 L54 40 Q48 41 22 38 Z', 'dark')}
<path d="M28 21 Q35 22 35 30 Q34 37 28 38 Q24 33 24 26 Z" fill="${GREY}" stroke-width="0.8"/>
<path d="M19 33 Q15 34 13 38" stroke="${PAPER}" stroke-width="1.6"/>
<path d="M19 33 Q15 34 13.2 38.4" stroke-width="0.6"/>
<circle cx="21.5" cy="26.5" r="0.7" fill="${INK}" stroke="none"/>
<path d="M54 30 Q58 34 57 41" stroke-width="0.8"/>
<path d="M29 53 V46 M50 53 V46" stroke-width="0.4"/>`),

  kangaroo: svg(`${ground(53)}
<path d="M44 47 Q52 50 62 53.5 Q52 53.8 43 51 Z" fill="${PAPER}" stroke-width="0.9"/>
<path d="M16 15 Q15.5 17.8 18.5 18.6 Q21.5 19.6 22.5 23.5 Q23 30 25.5 36 Q28 42 31.5 45 L27 52.5 H41 Q45 50 46.5 45 Q47 36 41 29 Q35 22 28 17.5 Q25 12 21 12 Q18 12 16 15 Z" fill="${PAPER}" stroke-width="0.9"/>
${ruled('M46.5 45 Q47 36 41 29 Q42 38 36 45 L41 52.5 Q45 50 46.5 45 Z', 'dark')}
${ruled('M25.5 36 Q28 42 31.5 45 L33 43 Q29 40 27 34 Z')}
<path d="M23.5 13 L25.5 6.5 L26.5 14.5 M21.5 12.2 L22 6 L24 12.4" fill="${PAPER}" stroke-width="0.8"/>
<path d="M25 29 Q22 33 20.5 36.5 M26.5 31 Q24 35 23 37.5" stroke-width="0.8"/>
<path d="M36 45 Q38 48 41 52.5" stroke-width="0.5"/>
<circle cx="19.5" cy="15" r="0.7" fill="${INK}" stroke="none"/>`),

  camel: svg(`${ground(53)}
<path d="M12 23 Q10 20 13 19 Q17 18 18 21 Q19 26 22 30 Q25 32 28 28 Q32 19 38 21 Q43 22 46 30 Q50 31 52 35 Q53 39 50 40 L49.5 53 H46 L46 42 Q40 42 36 41 L35.5 53 H32 L32 41 Q28 40 26 37 Q23 38 20 35 Q17 31 16 26 Q15 24 12 23 Z" fill="${SAND}" stroke-width="0.9"/>
${ruled('M26 37 Q36 43 50 40 L49.5 53 H46 L46 42 Q40 42 36 41 L35.5 53 H32 L32 41 Q28 40 26 37 Z', 'dark')}
<path d="M30 30 Q36 33 44 30 L44 34 Q36 37 30 34 Z" fill="${RED}" stroke-width="0.6"/>
<path d="M34 53 V46 M48 53 V46" stroke-width="0.4"/>
<circle cx="14.5" cy="21" r="0.6" fill="${INK}" stroke="none"/>
<path d="M52 36 Q55 40 54 46" stroke-width="0.7"/>
${palm(58, 53, 16)}`),

  wheat: svg(`${ground(54, 2, 62)}
<path d="M2 50 L62 46 M2 46.5 L62 43.5" stroke-width="0.4"/>
${[[14, 44, 1], [32, 40, 1.1], [50, 42, 1]].map(([x, y, k]) => {
    const h = 20 * k;
    let stalks = '';
    for (let i = -4; i <= 4; i++) stalks += `M${x + i * 1.2} ${y + 2}L${x + i * 0.5} ${y - h * 0.62}`;
    let ears = '';
    for (let i = -4; i <= 4; i += 2) ears += `M${x + i * 0.5} ${y - h * 0.62}l${i * 0.35} ${-h * 0.32}`;
    return `<path d="M${x - 6} ${y + 2} L${x - 2} ${y - h * 0.62} H${x + 2} L${x + 6} ${y + 2} Z" fill="${SAND}" stroke-width="0.7"/>
<path d="${stalks}" stroke-width="0.35"/>
<path d="${ears}" stroke-width="1.3"/>
<path d="M${x - 3.6} ${y - h * 0.18} Q${x} ${y - h * 0.24} ${x + 3.6} ${y - h * 0.18}" stroke-width="0.8"/>
${ruled(`M${x} ${y - h * 0.62} H${x + 2} L${x + 6} ${y + 2} H${x} Z`, 'dark')}`;
  }).join('\n')}`),

  forest: svg(`${ground(54)}
${[[14, 38, 9], [30, 32, 11], [46, 37, 9.5], [22, 46, 7], [39, 47, 7.5], [54, 46, 6.5], [8, 48, 6]].map(([x, y, r]) => `<path d="M${x} ${y + r} V${y + r + 7}" stroke-width="1"/>
<circle cx="${x}" cy="${y}" r="${r}" fill="${PAPER}" stroke-width="0.8"/>
${ruled(`M${x} ${y - r} A${r} ${r} 0 0 1 ${x} ${y + r} Z`, 'dark')}`).join('\n')}`),

  // Relief in Lehmann's hachures, as the atlases draw mountains: a main ridge with two spurs.
  mountains: svg(`${hachures([[3, 42], [12, 35], [22, 33], [31, 27], [41, 26], [51, 22], [61, 24]], 11)}
${hachures([[31, 28], [34, 36], [35, 44]], 6)}`),
};

MOTIFS.suez_canal = MOTIFS.canal;

export default MOTIFS;

/** The sea pattern: machine-ruled horizontal lines on the pale atlas blue, as on engraved maps. */
export const SEA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" fill="#cfe0e6"/>
<path d="${Array.from({ length: 16 }, (_, i) => `M0 ${i * 4 + 2}H64`).join('')}" stroke="#9fbccb" stroke-width="0.6"/>
</svg>`;
