// Ptolemaic motifs (era-styles spec 5.2): Renaissance copies of Ptolemy's Geography and the
// Tabula Peutingeriana. Thin brown pen lines with diagonal hatching for shade, a thin bistre wash,
// and a few touches of red ink (minium) on roofs and finials, as on the Tabula's town vignettes.
// The pen line wavers a little (a slight displacement filter), so that the drawings look drawn by
// hand and not like modern icons. Wind heads with puffed cheeks blow from clouds in the sea.

const INK = '#3d2614';
const LIGHT = '#f6ead0'; // lit faces: paler than the papyrus land, so that a drawing reads on it
const WASH = '#dcc08a'; // a thin bistre wash
const SHADE = '#b88f58'; // the shadow wash
const DARK = '#5e3d22'; // doors, windows and other openings
const RED = '#a8381f'; // minium (red ink)
const WATER = '#bcc6ac';
const STONE = '#ddd0b2';
const TERRACOTTA = '#d39a72';
const ROSE = '#dcab8e'; // the rose-red sandstone of Petra
const GRASS = '#c9c08a';

/** Diagonal pen hatching (for shade) and `pen`: a slight waver of the pen line. */
const DEFS = `<defs><pattern id="hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.4" stroke="${INK}" stroke-width="0.6"/></pattern><filter id="pen" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="1.1" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;

/** An SVG document on a `size`×`size` view box with the brown pen defaults. */
const svg = (body, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
${DEFS}
<g filter="url(#pen)">
${body}
</g>
</svg>`;

/** Pen hatching over the area `d` (shade). */
const hatch = (d) => `<path d="${d}" fill="url(#hatch)" stroke="none"/>`;

/** A ground line at `y` with short slanted pen strokes below it, as on woodcut maps. */
function ground(y, x1 = 3, x2 = 61) {
  let tufts = '';
  for (let x = x1 + 2; x < x2 - 1; x += 5) tufts += `M${x} ${y + 1.6} l-1.6 2.2 `;
  return `<path d="M${x1} ${y} H${x2}"/>
<path d="${tufts}" stroke-width="0.6"/>`;
}

/** A band of pale water with two rows of pen wavelets, top at `y`. */
function waves(y, x1 = 2, x2 = 62) {
  let a = `M${x1} ${y}`;
  for (let x = x1; x < x2 - 0.1; x += 6) a += ' q1.5 -1.6 3 0 t3 0';
  let b = '';
  for (let x = x1 + 3; x < x2 - 6; x += 8) b += `M${x} ${y + 4.5} q1.5 -1.4 3 0 `;
  return `<path d="M${x1} ${y} H${x2} V${y + 9} H${x1} Z" fill="${WATER}" stroke="none"/>
<path d="${a}" stroke-width="0.9"/>
<path d="${b}" stroke-width="0.6"/>`;
}

/** Battlements along y from x1 to x2: merlons `m` wide and high. */
function merlons(x1, x2, y, m = 2.5) {
  let d = '';
  for (let x = x1; x < x2 - 0.1; x += 2 * m) d += `M${x} ${y} v${-m} h${m} v${m} `;
  return `<path d="${d}" stroke-width="1"/>`;
}

/** A rounded hill (Ptolemy's mountains are rows of such hummocks), shaded on its right side. */
function hummock(x, y, w, h) {
  const c = x + w / 2;
  return `<path d="M${x} ${y} C${x + w * 0.1} ${y - h * 0.8} ${x + w * 0.3} ${y - h} ${c} ${y - h} C${x + w * 0.7} ${y - h} ${x + w * 0.9} ${y - h * 0.8} ${x + w} ${y} Z" fill="${LIGHT}"/>
${hatch(`M${c} ${y - h} C${x + w * 0.7} ${y - h} ${x + w * 0.9} ${y - h * 0.8} ${x + w} ${y} H${c + w * 0.08} C${c + w * 0.2} ${y - h * 0.5} ${c + w * 0.12} ${y - h * 0.85} ${c} ${y - h} Z`)}
<path d="M${x} ${y} C${x + w * 0.1} ${y - h * 0.8} ${x + w * 0.3} ${y - h} ${c} ${y - h} C${x + w * 0.7} ${y - h} ${x + w * 0.9} ${y - h * 0.8} ${x + w} ${y}"/>`;
}

/** A Greek or Roman column from y1 (top) to y2 at x, `w` wide, with a capital and a flute line. */
const column = (x, y1, y2, w = 4) => `<path d="M${x - w / 2} ${y2} V${y1} H${x + w / 2} V${y2} Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M${x} ${y1 + 2} V${y2 - 1}" stroke-width="0.4"/>
<path d="M${x - w / 2 - 1} ${y1} h${w + 2} v-2 h${-w - 2} Z" fill="${LIGHT}" stroke-width="0.9"/>`;

/** A small house with a red pitched roof (the Tabula Peutingeriana town sign), x to x + w, eaves at y. */
const house = (x, y, w, h = 7) => `<path d="M${x} ${y + h} V${y} H${x + w} V${y + h}" fill="${LIGHT}" stroke-width="1"/>
<path d="M${x - 1} ${y} L${x + w / 2} ${y - w * 0.45} L${x + w + 1} ${y} Z" fill="${RED}" stroke-width="1"/>`;

/** A pyramid with its apex at (ax, ay) and its base from x1 to x2 on y; the front corner at cx. */
const pyramid = (ax, ay, x1, x2, y, cx) => `<path d="M${x1} ${y} L${ax} ${ay} L${cx} ${y} Z" fill="${LIGHT}"/>
<path d="M${cx} ${y} L${ax} ${ay} L${x2} ${y} Z" fill="${WASH}"/>
${hatch(`M${cx} ${y} L${ax} ${ay} L${x2} ${y} Z`)}
<path d="M${x1} ${y} L${ax} ${ay} L${x2} ${y} M${ax} ${ay} L${cx} ${y}"/>`;

/** Wind breath: wavy blasts from (x, y) out to the right. */
const breath = (x, y) => `<path d="M${x} ${y} Q${x + 7} ${y - 4} ${x + 13} ${y - 3} T${x + 26} ${y - 9} M${x} ${y + 1} Q${x + 8} ${y + 1} ${x + 14} ${y} T${x + 28} ${y + 1} M${x} ${y + 2} Q${x + 7} ${y + 6} ${x + 13} ${y + 5} T${x + 26} ${y + 11}" stroke-width="1"/>
<path d="M${x + 4} ${y - 1} Q${x + 10} ${y - 5} ${x + 18} ${y - 5} M${x + 5} ${y + 3} Q${x + 12} ${y + 6} ${x + 19} ${y + 7}" stroke-width="0.5"/>`;

/** A human hand (a stencil on rock art), wrist at (x, y), `s` times the base size, turned `r` degrees. */
const hand = (x, y, s, r) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-3 0 L-3.4 -5 L-6.6 -8.6 Q-7.2 -9.8 -6 -9.8 L-2.8 -7.2 L-3 -13.6 Q-2.6 -15 -1.8 -13.6 L-1.2 -8.8 L-0.8 -16 Q0 -17.2 0.8 -16 L1.1 -8.8 L2.4 -15 Q3.2 -16 3.8 -14.8 L3 -8.4 L4.8 -12.6 Q5.6 -13.2 5.8 -12 L4.4 -5 L3.4 0 Z"/></g>`;

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  // A Greek temple front (the Parthenon): steps, six columns, triglyphs and a washed pediment.
  temple: svg(`<path d="M8 25 H56 V53 H8 Z" fill="${SHADE}"/>
${hatch('M8 25 H56 V53 H8 Z')}
${[13, 20.5, 28, 36, 43.5, 51].map((x) => column(x, 27, 53)).join('\n')}
<path d="M6 19 H58 V25 H6 Z" fill="${LIGHT}"/>
<path d="M10 20.5 v3 M11.4 20.5 v3 M18 20.5 v3 M19.4 20.5 v3 M26 20.5 v3 M27.4 20.5 v3 M36.6 20.5 v3 M38 20.5 v3 M44.6 20.5 v3 M46 20.5 v3 M52.6 20.5 v3 M54 20.5 v3" stroke-width="0.6"/>
<path d="M4 19 L32 6 L60 19 Z" fill="${WASH}"/>
<path d="M10.5 17.2 L32 8.8 L53.5 17.2 Z" stroke-width="0.6"/>
<path d="M23 15 q3 -3 5 0 M33 13.6 q3 -2.6 5 0" stroke-width="0.6"/>
<path d="M32 6 V3.4 M4 19 l-1.6 -2.4 M60 19 l1.6 -2.4" stroke-width="1"/>
<circle cx="32" cy="2.6" r="1.3" fill="${RED}" stroke-width="0.8"/>
<path d="M6 53 H58 V56 H6 Z M4 56 H60 V59 H4 Z" fill="${LIGHT}"/>
<path d="M2 59 H62 V61.5 H2 Z" fill="${WASH}"/>`),

  // The pyramids of Giza: lit west faces, hatched east faces, sand and a palm.
  pyramid: svg(`${pyramid(45, 16, 31, 61, 50, 52)}
${pyramid(27, 9, 3, 51, 50, 34)}
<path d="M14 40.6 H33 M10 45 H33.6 M18.5 35 H32 M22.5 28.5 H31" stroke-width="0.4"/>
${pyramid(52, 39, 42, 62, 55, 55)}
<path d="M2 55 Q16 52 30 55 T62 55" stroke-width="1"/>
<path d="M6 58 h1 M12 59.4 h1 M20 58 h1 M28 59.4 h1 M36 58 h1 M44 59.4 h1 M54 59 h1" stroke-width="0.8"/>
<path d="M8 55 Q8.4 47 9.6 41" stroke-width="1.2"/>
<path d="M9.6 41 Q5 39.6 2.6 42.4 M9.6 41 Q6.6 37 3.6 37.4 M9.6 41 Q11 36.6 15 37 M9.6 41 Q13.4 40 16 43" stroke-width="1"/>`),

  // The steep pyramids of Napata and Meroe, each with a small pylon chapel in front.
  nubian_pyramids: svg(`${pyramid(46, 10, 38, 56, 46, 49)}
${pyramid(16, 14, 8, 25, 47, 19)}
${pyramid(32, 18, 25, 40, 50, 35)}
${pyramid(55, 28, 49, 62, 53, 57.5)}
<path d="M28 50 L28.6 45 H35.4 L36 50 M29 50 V53 H35 V50" fill="${LIGHT}" stroke-width="1"/>
<path d="M30.6 53 V49.4 H33.4 V53" fill="${DARK}" stroke-width="0.6"/>
<path d="M12 47 L12.5 43 H19.5 L20 47 M13 47 V50 H19 V47" fill="${LIGHT}" stroke-width="1"/>
<path d="M2 52 Q14 48 26 53 T62 55" stroke-width="1"/>
<path d="M4 57 Q20 54 36 58 T62 58" stroke-width="0.7"/>
<path d="M8 60 h1 M18 61 h1 M30 60.4 h1 M46 61 h1" stroke-width="0.8"/>`),

  // A Mesopotamian ziggurat: three stepped terraces of mud brick, a central stair and a shrine.
  ziggurat: svg(`<path d="M4 54 L9 40 H55 L60 54 Z" fill="${LIGHT}"/>
${hatch('M44 54 L46 40 H55 L60 54 Z')}
<path d="M14 40 L18 29 H46 L50 40 Z" fill="${LIGHT}"/>
${hatch('M40 40 L41 29 H46 L50 40 Z')}
<path d="M22 29 L25 20 H39 L42 29 Z" fill="${LIGHT}"/>
${hatch('M37 29 L37 20 H39 L42 29 Z')}
<path d="M6 49 H58 M7.6 44.5 H56.4 M15.4 36 H48.6 M16.8 32.5 H47.2 M23.3 25 H40.7" stroke-width="0.4"/>
<path d="M27 13 H37 V20 H27 Z" fill="${WASH}"/>
<path d="M26 13 L32 9 L38 13" fill="${RED}" stroke-width="1"/>
<path d="M30.5 20 V16 H33.5 V20" fill="${DARK}" stroke-width="0.8"/>
<path d="M29 54 L30.6 20 H33.4 L35 54 Z" fill="${WASH}"/>
<path d="M29.2 50 H34.8 M29.4 46 H34.6 M29.6 42 H34.4 M29.8 38 H34.2 M30 34 H34 M30.2 30 H33.8 M30.3 26 H33.7 M30.5 23 H33.5" stroke-width="0.5"/>
<path d="M10 54 L29 44 M14 54 L29.2 46.4 M54 54 L35 44 M50 54 L34.8 46.4" stroke-width="0.9"/>
${ground(56)}`),

  // Stonehenge: sarsen trilithons and uprights in a ring on the open down.
  stone_circle: svg(`<path d="M3 48 Q32 30 61 48 Q32 60 3 48 Z" fill="${GRASS}" stroke-width="0.8"/>
<path d="M16 38 V29 H21 V38 M23 37 V28 H28 V37 M15 29 H29 V26.6 H15 Z" fill="${STONE}" stroke-width="1"/>
<path d="M36 37 V28 H41 V37 M43 38 V29.4 H48 V38 M35 28 H49 V25.6 H35 Z" fill="${STONE}" stroke-width="1"/>
<path d="M28.4 41 V22 H33 V41 Z M34.4 41 V22 H39 V41 Z M27.6 22 H39.8 V19 H27.6 Z" fill="${STONE}" stroke-width="1"/>
${hatch('M31 41 V22 H33 V41 Z M37 41 V22 H39 V41 Z')}
<path d="M10 42 V34 Q11.6 32.6 13.4 34 V42 Z M51 42 V33 Q52.6 31.8 54.4 33 V42 Z" fill="${STONE}" stroke-width="1"/>
<path d="M5 55 V39 H11.6 V55 Z M14.4 55 V39.4 H21 V55 Z M4 39.4 H22 V35.6 H4 Z" fill="${STONE}"/>
${hatch('M9 55 V39 H11.6 V55 Z M18.6 55 V39.4 H21 V55 Z')}
<path d="M43 56 V40 H49.6 V56 Z M52.4 55 V40.4 H59 V55 Z M42 40.4 H60 V36.6 H42 Z" fill="${STONE}"/>
${hatch('M47 56 V40 H49.6 V56 Z M56.6 55 V40.4 H59 V55 Z')}
<path d="M25 57 L27 46 Q30 44.6 33 46 L35.4 57 Z" fill="${STONE}"/>
${hatch('M31.6 57 L31 45.4 Q32.4 45.4 33 46 L35.4 57 Z')}
<path d="M8 59 l-1.4 2 M16 60 l-1.4 2 M38 60 l-1.4 2 M48 59 l-1.4 2 M58 58 l-1.4 2" stroke-width="0.6"/>`),

  // A walled town as on the Tabula Peutingeriana and the woodcut maps: two towers with red roofs,
  // a gate, red-roofed houses and a temple front within the walls.
  walled_city: svg(`${house(10, 30, 9)}
${house(45, 30, 9)}
<path d="M24 25 L32 18 L40 25 Z" fill="${WASH}"/>
<path d="M25 25 H39 V37 H25 Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M27.5 26 V37 M30.5 26 V37 M33.5 26 V37 M36.5 26 V37" stroke-width="0.7"/>
${house(19, 32, 6, 5)}
${house(39, 32, 6, 5)}
<path d="M6 38 H58 V55 H6 Z" fill="${LIGHT}"/>
${merlons(16, 48, 38)}
<path d="M6 44 H58 M6 50 H58" stroke-width="0.35"/>
<path d="M27.6 55 V47 A4.4 4.4 0 0 1 36.4 47 V55 Z" fill="${DARK}"/>
<path d="M3 26 H16 V55 H3 Z M48 26 H61 V55 H48 Z" fill="${LIGHT}"/>
${hatch('M12 26 H16 V55 H12 Z M57 26 H61 V55 H57 Z')}
<path d="M2 26 L9.5 14 L17 26 Z M47 26 L54.5 14 L62 26 Z" fill="${RED}"/>
<path d="M7.6 33 v4 M9.6 33 v4 M52.6 33 v4 M54.6 33 v4 M8.6 43 v3 M53.6 43 v3" stroke-width="1"/>
<path d="M9.5 14 V10 M54.5 14 V10" stroke-width="1"/>
${ground(57, 2, 62)}`),

  // The Apadana of Persepolis: a terrace with reliefs, a double stair, slender columns with
  // double-bull capitals and stepped merlons along the roof.
  apadana: svg(`<path d="M6 19 H58 V44 H6 Z" fill="${SHADE}"/>
${hatch('M6 19 H58 V44 H6 Z')}
${[9, 16, 23, 30, 37, 44, 51, 55].map((x, i) => (i === 7 ? '' : `<path d="M${x - 1.1} 44 V19 H${x + 1.1} V44 Z" fill="${LIGHT}" stroke-width="0.8"/>
<path d="M${x - 3.6} 19 q0 -2.4 2.4 -2.4 h2.4 q2.4 0 2.4 2.4 M${x - 3.6} 19 l-0.9 -1.4 M${x + 3.6} 19 l0.9 -1.4" fill="${LIGHT}" stroke-width="0.8"/>`)).join('\n')}
<path d="M4 12 H60 V16.6 H4 Z" fill="${WASH}"/>
${[5, 10.5, 16, 21.5, 27, 32.5, 38, 43.5, 49, 54.5].map((x) => `<path d="M${x} 12 v-1.6 h1 v-1.4 h1 v-1.4 h1.6 v1.4 h1 v1.4 h1 v1.6" fill="${LIGHT}" stroke-width="0.7"/>`).join('')}
<path d="M3 44 H61 V57 H3 Z" fill="${LIGHT}"/>
<path d="M6 48 h52 M6 52.6 h52" stroke-width="0.4"/>
<path d="M8 50 v-1.6 M10.5 50 v-1.6 M13 50 v-1.6 M15.5 50 v-1.6 M48.5 50 v-1.6 M51 50 v-1.6 M53.5 50 v-1.6 M56 50 v-1.6 M8 55 v-1.6 M10.5 55 v-1.6 M13 55 v-1.6 M15.5 55 v-1.6 M48.5 55 v-1.6 M51 55 v-1.6 M53.5 55 v-1.6 M56 55 v-1.6" stroke-width="0.9"/>
<path d="M18 57 L30 44 H34 L22 57 Z M46 57 L34 44 H30 L42 57 Z" fill="${WASH}"/>
<path d="M20 55 h2.8 M22.4 52.4 h2.8 M24.8 49.8 h2.8 M27.2 47.2 h2.8 M44 55 h-2.8 M41.6 52.4 h-2.8 M39.2 49.8 h-2.8 M36.8 47.2 h-2.8" stroke-width="0.5"/>
${ground(58.5, 2, 62)}`),

  // A Roman amphitheatre (the Colosseum): three tiers of arcades and the attic, the seats inside.
  amphitheatre: svg((() => {
    let arches = '';
    for (const [y, h] of [[45, 5.6], [36.6, 5.6], [28.2, 5.6]]) {
      for (let k = 1; k < 10; k += 1) {
        const t = k / 10;
        const x = 5 + 54 * (0.5 - Math.cos(Math.PI * t) / 2);
        const w = 2.8 * Math.sin(Math.PI * t) + 0.5;
        const yb = y + 4 + 16 * t * (1 - t);
        arches += `M${(x - w / 2).toFixed(2)} ${yb.toFixed(2)} v${(-h + w / 2).toFixed(2)} a${(w / 2).toFixed(2)} ${(w / 2).toFixed(2)} 0 0 1 ${w.toFixed(2)} 0 v${(h - w / 2).toFixed(2)} Z `;
      }
    }
    let windows = '';
    for (let k = 1; k < 10; k += 2) {
      const t = k / 10;
      const x = 5 + 54 * (0.5 - Math.cos(Math.PI * t) / 2);
      windows += `M${x.toFixed(2)} ${(22.4 + 16 * t * (1 - t)).toFixed(2)} h1.6 v-1.8 h-1.6 Z `;
    }
    return `<path d="M5 18 Q32 4 59 18 Q32 26 5 18 Z" fill="${SHADE}"/>
${hatch('M5 18 Q32 4 59 18 Q32 26 5 18 Z')}
<path d="M10 16.4 Q32 6 54 16.4 M15 15.4 Q32 8.4 49 15.4" stroke-width="0.5"/>
<path d="M5 18 Q32 26 59 18 V50 Q32 58 5 50 Z" fill="${LIGHT}"/>
${hatch('M51 21.6 Q56 20 59 18 V50 Q56 52 51 53.4 Z')}
<path d="M5 24.6 Q32 32.6 59 24.6 M5 33 Q32 41 59 33 M5 41.4 Q32 49.4 59 41.4" stroke-width="0.9"/>
<path d="${arches}" fill="${DARK}" stroke-width="0.5"/>
<path d="${windows}" fill="${DARK}" stroke-width="0.4"/>
<path d="M2 54 Q32 62 62 54" stroke-width="1"/>`;
  })()),

  // The rammed-earth wall of Qin and Han along the hill crests, with a beacon tower sending up smoke.
  great_wall: svg((() => {
    const top = [[2, 48], [10, 44], [18, 46], [27, 39], [34, 36], [42, 39], [50, 36], [62, 29]];
    const line = (dy) => top.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y + dy}`).join(' ');
    const wall = `${line(0)} ${[...top].reverse().map(([x, y]) => `L${x} ${y + 6}`).join(' ')} Z`;
    const joints = top.slice(1, -1).map(([x, y]) => `M${x} ${y} v6`).join(' ');
    return `${hummock(22, 40, 22, 12)}
${hummock(44, 36, 18, 9)}
${hummock(2, 45, 18, 9)}
<path d="${wall}" fill="${WASH}" stroke-width="1.5"/>
${hatch(`${line(3.4)} ${[...top].reverse().map(([x, y]) => `L${x} ${y + 6}`).join(' ')} Z`)}
<path d="${joints}" stroke-width="0.7"/>
<path d="${line(1.6)}" stroke-width="0.4"/>
<path d="${line(0)}" stroke-width="2"/>
<path d="M29 37.6 L30.4 19 H39.6 L41 37.6 Z" fill="${LIGHT}" stroke-width="1.4"/>
${hatch('M36.6 37.6 L37 19 H39.6 L41 37.6 Z')}
<path d="M30 25 H40 M29.6 31 H40.4" stroke-width="0.45"/>
<path d="M33.4 37.6 V32 H36.6 V37.6" fill="${DARK}" stroke-width="0.8"/>
<path d="M29 19 H41 V16 H29 Z" fill="${WASH}" stroke-width="1.1"/>
<path d="M35 16 Q32 11.4 35.4 8.4 T34 1.4 Q38 3.4 37 7.4 T39.6 13.4" fill="${LIGHT}" stroke-width="0.9"/>
${ground(58)}`;
  })()),

  // A warrior of the Terracotta Army of the First Emperor, with the ranks behind him in the pit.
  terracotta_warrior: svg(`<path d="M2 30 H62 V58 H2 Z" fill="${WASH}" stroke="none"/>
<path d="M2 30 H62" stroke-width="0.9"/>
${[6, 13, 49, 56].map((x) => `<path d="M${x - 4} 44 Q${x - 4} 37 ${x} 37 Q${x + 4} 37 ${x + 4} 44 Z" fill="${TERRACOTTA}" stroke-width="0.8"/>
<circle cx="${x}" cy="33.6" r="2.6" fill="${TERRACOTTA}" stroke-width="0.8"/>
<path d="M${x + 1} 31.2 q1.6 -1.6 2.4 0" fill="${TERRACOTTA}" stroke-width="0.7"/>`).join('\n')}
<path d="M2 44 H62" stroke-width="0.7"/>
${hatch('M2 44 H24 V58 H2 Z M40 44 H62 V58 H40 Z')}
<path d="M25 30 Q25 25 32 25 Q39 25 39 30 L41 46 H23 Z" fill="${TERRACOTTA}"/>
<path d="M25.6 31 H38.4 M25 34 H39 M24.6 37 H39.4 M24.4 40 H39.6 M28 28.6 V40 M32 28.4 V40 M36 28.6 V40" stroke-width="0.45"/>
<path d="M23 46 L22 55 H42 L41 46 Z" fill="${TERRACOTTA}"/>
<path d="M26 47 V55 M32 47 V55 M38 47 V55" stroke-width="0.45"/>
<path d="M29 37 Q32 39.6 35 37" stroke-width="1"/>
<path d="M27 55 V59 H31 V55 M33 55 V59 H37 V55" fill="${TERRACOTTA}" stroke-width="1"/>
<path d="M28.4 22.5 Q28.4 15.6 32 15.6 Q35.6 15.6 35.6 22.5 Q35 25 32 25 Q29 25 28.4 22.5 Z" fill="${TERRACOTTA}"/>
<path d="M28.2 19 Q32 15.6 35.8 19 M35 16.4 Q37.6 13 35.6 11.6 Q33.4 12.4 34 15.6" fill="${TERRACOTTA}" stroke-width="0.9"/>
<path d="M30 20.6 h1.2 M32.8 20.6 h1.2 M31.6 21.6 v1.4 M30.8 23.6 q1.2 0.6 2.4 0" stroke-width="0.6"/>
<path d="M2 60 H62" stroke-width="0.8"/>`),

  // A Han city gate: a wall of rammed earth, a gate tower with a tiled hip roof and two que pillars.
  chinese_city: svg(`<path d="M2 36 H62 V55 H2 Z" fill="${LIGHT}"/>
<path d="M2 40.6 H62 M2 45.3 H62 M2 50 H62" stroke-width="0.35"/>
<path d="M27 55 V45 A5 5 0 0 1 37 45 V55 Z" fill="${DARK}"/>
<path d="M20 36 V27 H44 V36" fill="${LIGHT}"/>
<path d="M23 27 V36 M28 27 V36 M36 27 V36 M41 27 V36" stroke-width="0.7"/>
${hatch('M38 27 H44 V36 H38 Z')}
<path d="M12 28 Q20 25 24 18 H40 Q44 25 52 28 Q46 26.4 32 27 Q18 26.4 12 28 Z" fill="${WASH}"/>
<path d="M17 26.6 Q22 24 25 19 M47 26.6 Q42 24 39 19 M25 19 V26.6 M32 19 V27 M39 19 V26.6" stroke-width="0.4"/>
<path d="M23 18 H41" stroke-width="1.6"/>
<path d="M6 55 V36 H14 V55 M50 55 V36 H58 V55" fill="${LIGHT}"/>
${hatch('M11.4 36 H14 V55 H11.4 Z M55.4 36 H58 V55 H55.4 Z')}
<path d="M3 36.6 Q8 35 10 31 Q12 35 17 36.6 Z M47 36.6 Q52 35 54 31 Q56 35 61 36.6 Z" fill="${RED}" stroke-width="1"/>
<path d="M7 31 V26 H13 V31 M51 31 V26 H57 V31" fill="${LIGHT}" stroke-width="1"/>
<path d="M4.4 26.4 Q8.6 25 10 21.4 Q11.4 25 15.6 26.4 Z M48.4 26.4 Q52.6 25 54 21.4 Q55.4 25 59.6 26.4 Z" fill="${RED}" stroke-width="1"/>
${ground(57, 2, 62)}`),

  // A stupa (Sanchi): the dome on its drum, the harmika and parasols, the railing and a torana gate.
  stupa: svg(`<path d="M10 45 A22 24 0 0 1 54 45 Z" fill="${LIGHT}"/>
${hatch('M40 23.4 A22 24 0 0 1 54 45 H46 Q47 32 40 23.4 Z')}
<path d="M14.6 35 Q32 31 49.4 35" stroke-width="0.5"/>
<path d="M27 21 H37 V16 H27 Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M29.5 21 V16 M32 21 V16 M34.5 21 V16" stroke-width="0.5"/>
<path d="M32 16 V5 M27 13 H37 M28.4 9.6 H35.6 M29.8 6.4 H34.2" stroke-width="1.1"/>
<path d="M6 45 H58 V50 H6 Z" fill="${WASH}"/>
<path d="M3 51 H61 M3 54 H61 M3 57 H61" stroke-width="0.9"/>
<path d="M5 50 V59 M10 50 V59 M15 50 V59 M20 50 V59 M44 50 V59 M49 50 V59 M54 50 V59 M59 50 V59" stroke-width="1.1"/>
<path d="M24.6 60 V35 H27.4 V60 Z M36.6 60 V35 H39.4 V60 Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M20 37 Q32 35 44 37 V39.6 Q32 37.6 20 39.6 Z M20.6 42.4 Q32 40.4 43.4 42.4 V44.8 Q32 42.8 20.6 44.8 Z M21.2 47.6 Q32 45.6 42.8 47.6 V50 Q32 48 21.2 50 Z" fill="${WASH}" stroke-width="0.9"/>
<path d="M20 37 q-2.4 1.2 0 2.6 M44 37 q2.4 1.2 0 2.6 M20.6 42.4 q-2.4 1.2 0 2.4 M43.4 42.4 q2.4 1.2 0 2.4" stroke-width="0.8"/>
<path d="M26 35 q-1.4 -2.6 0 -4 q1.4 1.4 0 4 M38 35 q-1.4 -2.6 0 -4 q1.4 1.4 0 4" fill="${RED}" stroke-width="0.7"/>`),

  // The stelae of Aksum: tall granite stelae carved as tower houses, with false doors and windows.
  stele: svg(`<path d="M10 54 V25 Q13.5 21 17 25 V54 Z" fill="${STONE}"/>
${hatch('M15 54 V23.4 Q16.4 23.8 17 25 V54 Z')}
<path d="M46 54 V32 Q49.5 28 53 32 V54 Z" fill="${STONE}"/>
${hatch('M51 54 V30.4 Q52.4 30.8 53 32 V54 Z')}
<path d="M24 54 V12 Q24 4 32 4 Q40 4 40 12 V54 Z" fill="${STONE}"/>
${hatch('M36.6 54 V5.4 Q40 7 40 12 V54 Z')}
<path d="M24 44.6 H40 M24 37.4 H40 M24 30.2 H40 M24 23 H40 M24 15.8 H40" stroke-width="0.7"/>
<path d="M27 42.6 h2.4 v-3 h-2.4 Z M34.6 42.6 h2.4 v-3 h-2.4 Z M27 35.4 h2.4 v-3 h-2.4 Z M34.6 35.4 h2.4 v-3 h-2.4 Z M27 28.2 h2.4 v-3 h-2.4 Z M34.6 28.2 h2.4 v-3 h-2.4 Z M27 21 h2.4 v-3 h-2.4 Z M34.6 21 h2.4 v-3 h-2.4 Z" fill="${DARK}" stroke-width="0.4"/>
<path d="M29 54 V47.6 H35 V54" fill="${DARK}" stroke-width="0.8"/>
<circle cx="25.4" cy="16" r="0.8" fill="${INK}" stroke="none"/><circle cx="38.6" cy="16" r="0.8" fill="${INK}" stroke="none"/>
<path d="M4 54 H60 V58 H4 Z" fill="${LIGHT}"/>
${ground(58)}`),

  // An Olmec colossal head of basalt, with its close helmet, broad nose and full lips.
  olmec_head: svg(`<path d="M11 36 Q10 12 32 11 Q54 12 53 36 L52 50 Q50 57 42 57 H22 Q14 57 12 50 Z" fill="${STONE}"/>
${hatch('M45 13.6 Q54 18 53 36 L52 50 Q50 57 42 57 H45 Q50 50 49 36 Q49 22 45 13.6 Z')}
<path d="M10.6 27 Q32 19 53.4 27 L53.4 31 Q32 23.4 10.6 31 Z" fill="${WASH}" stroke-width="1"/>
<path d="M16 25.6 Q14.6 21 18 18 M22 22.6 Q21.6 17.6 25 15.4 M42 22.6 Q42.4 17.6 39 15.4 M48 25.6 Q49.4 21 46 18" stroke-width="0.6"/>
<path d="M11.6 31 Q8 33 9 40 Q9.6 46 12.4 47 M52.4 31 Q56 33 55 40 Q54.4 46 51.6 47" fill="${STONE}" stroke-width="1"/>
<path d="M17 36 Q22 33 28 36 M36 36 Q42 33 47 36" stroke-width="1.2"/>
<path d="M18.6 38.6 Q22.4 36.6 26.4 38.6 Q22.4 40.2 18.6 38.6 Z M37.6 38.6 Q41.6 36.6 45.4 38.6 Q41.6 40.2 37.6 38.6 Z" fill="${LIGHT}" stroke-width="0.9"/>
<circle cx="22.6" cy="38.5" r="0.9" fill="${INK}" stroke="none"/><circle cx="41.4" cy="38.5" r="0.9" fill="${INK}" stroke="none"/>
<path d="M30 37 Q29 42 25.4 44.6 Q26 47.4 29.4 46.6 Q32 48 34.6 46.6 Q38 47.4 38.6 44.6 Q35 42 34 37" fill="${STONE}" stroke-width="1.1"/>
<path d="M22.6 50 Q27 48.4 32 49.4 Q37 48.4 41.4 50 Q37 54.6 32 54 Q27 54.6 22.6 50 Z" fill="${WASH}" stroke-width="1.1"/>
<path d="M23 50.2 Q32 51.6 41 50.2" stroke-width="0.8"/>
<path d="M3 58 Q32 55 61 58 V61 H3 Z" fill="${GRASS}" stroke-width="1"/>`),

  // A Nazca geoglyph (the hummingbird): pale lines cleared on the dark desert floor, and a long line.
  geoglyph: svg(`<path d="M4 34 Q2 14 20 8 Q34 3 48 9 Q62 16 60 34 Q61 52 46 58 Q32 62 18 58 Q4 52 4 34 Z" fill="${SHADE}"/>
<path d="M10 20 h.6 M16 46 h.6 M50 22 h.6 M54 44 h.6 M14 30 h.6 M48 52 h.6 M22 54 h.6 M44 14 h.6 M8 40 h.6" stroke-width="1"/>
<path d="M2 50 L62 26" stroke="${LIGHT}" stroke-width="2"/>
<g stroke="${LIGHT}" stroke-width="1.8">
<path d="M32 6 V17"/>
<path d="M29.4 20 Q29.4 16.6 32 16.6 Q34.6 16.6 34.6 20"/>
<path d="M29.4 20 L28.4 36 Q32 40 35.6 36 L34.6 20"/>
<path d="M29.6 24 L9 26 L10 29 L8 31.4 L11 32.6 L10 35 L29 30 M34.4 24 L55 26 L54 29 L56 31.4 L53 32.6 L54 35 L35 30"/>
<path d="M29.6 38 L24 52 L28 50 L30 55 L32 51 L34 55 L36 50 L40 52 L34.4 38"/>
</g>
<path d="M32 6 V17 M29.4 20 L28.4 36 Q32 40 35.6 36 L34.6 20 M29.6 24 L9 26 L10 29 L8 31.4 L11 32.6 L10 35 L29 30 M34.4 24 L55 26 L54 29 L56 31.4 L53 32.6 L54 35 L35 30 M29.6 38 L24 52 L28 50 L30 55 L32 51 L34 55 L36 50 L40 52 L34.4 38" stroke-width="0.35"/>`),

  // Petra (the Khazneh): a temple front cut into the rose-red cliff, a tholos between two
  // half pediments above a portico.
  rock_tomb: svg(`<path d="M2 60 V14 Q6 6 14 8 Q20 2 30 5 Q40 1 48 6 Q58 4 62 12 V60 Z" fill="${ROSE}"/>
${hatch('M2 60 V14 Q6 6 14 8 L10 20 L8 60 Z M62 12 V60 H56 L54 22 Q58 14 62 12 Z')}
<path d="M14 8 L12 18 M50 6 L53 16 M6 30 l2 8 M58 36 l-2 6" stroke-width="0.6"/>
<path d="M13 58 V38 H51 V58 Z" fill="${LIGHT}" stroke-width="1"/>
${[16, 23, 41, 48].map((x) => column(x, 39.4, 58, 3)).join('\n')}
<path d="M28.6 58 V46 H35.4 V58 Z" fill="${DARK}" stroke-width="0.9"/>
<path d="M12 38 L32 31 L52 38 Z" fill="${ROSE}"/>
<path d="M12 31 H52 V29 H12 Z" fill="${LIGHT}" stroke-width="0.9"/>
<path d="M14 29 V16 H20 V29 M44 29 V16 H50 V29" fill="${LIGHT}" stroke-width="1"/>
<path d="M13 16 L20 12 M51 16 L44 12" stroke-width="1"/>
<path d="M25 29 V15 H39 V29 Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M28.4 15 V29 M32 15 V29 M35.6 15 V29" stroke-width="0.6"/>
<path d="M24 15 Q32 7 40 15 Z" fill="${ROSE}" stroke-width="1"/>
<path d="M32 11 V7.4" stroke-width="1"/>
<path d="M30.4 7.4 Q32 3.4 33.6 7.4 Z" fill="${LIGHT}" stroke-width="0.8"/>`),

  // A Mesoamerican pyramid (Teotihuacan, the Maya): stepped terraces, a broad stair and a temple.
  step_pyramid: svg(`<path d="M3 56 L6 46 H58 L61 56 Z M9 46 L11.4 37 H52.6 L55 46 Z M14 37 L16 29 H48 L50 37 Z M19 29 L20.6 22 H43.4 L45 29 Z" fill="${LIGHT}"/>
${hatch('M47 56 L48 46 H58 L61 56 Z M44 46 L45 37 H52.6 L55 46 Z M41 37 L42 29 H48 L50 37 Z M38.4 29 L39 22 H43.4 L45 29 Z')}
<path d="M6 49 H58 M11.4 40 H52.6 M16 32 H48 M20.6 24.4 H43.4" stroke-width="0.5"/>
<path d="M26.6 56 L28.6 22 H35.4 L37.4 56 Z" fill="${WASH}"/>
<path d="M26.8 53 H37.2 M27 50 H37 M27.2 47 H36.8 M27.4 44 H36.6 M27.5 41 H36.5 M27.7 38 H36.3 M27.9 35 H36.1 M28 32 H36 M28.2 29 H35.8 M28.4 26 H35.6" stroke-width="0.45"/>
<path d="M23 22 V13 H41 V22" fill="${LIGHT}"/>
<path d="M29 22 V16 H35 V22" fill="${DARK}" stroke-width="0.9"/>
<path d="M21 13 H43 L41 9 H23 Z" fill="${RED}" stroke-width="1"/>
<path d="M24 9 v-2.4 M28 9 v-2.4 M32 9 v-2.4 M36 9 v-2.4 M40 9 v-2.4" stroke-width="0.9"/>
${ground(58, 2, 62)}`),

  // A Greek trireme: the bronze ram, the painted eye, three banks of oars, the square sail and the
  // curled stern ornament.
  trireme: svg(`${waves(46)}
<path d="M33 10 V38" stroke-width="1.2"/>
<path d="M22 12 Q33 15 44 12 L44 27 Q33 30 22 27 Z" fill="${LIGHT}"/>
<path d="M22 17 Q33 20 44 17 M22 22 Q33 25 44 22" stroke-width="0.5"/>
<path d="M28 13.6 V28.4 M38 13.6 V28.4" stroke-width="0.5"/>
<path d="M4 31 Q3 25 7 24 Q9 26 7 28 L9 33 Q32 39 52 34 L62 37 L52 41 Q30 44 9 39 Z" fill="${WASH}"/>
${hatch('M9 37 Q30 42 52 39 L52 41 Q30 44 9 39 Z')}
<path d="M9 35.6 Q30 40.6 52 36.2" stroke-width="0.5"/>
<path d="M52 34 L62 37 L52 41" fill="${SHADE}" stroke-width="1"/>
<circle cx="49" cy="36.4" r="1.1" fill="${RED}" stroke-width="0.6"/>
<path d="M13 39.6 l-2.6 7 M18 40.4 l-2.6 7 M23 41 l-2.6 7 M28 41 l-2.6 7 M33 41 l-2.6 7 M38 40.6 l-2.6 7 M43 40 l-2.6 7" stroke-width="0.8"/>
<path d="M15.4 38 l-3.4 8 M20.4 38.8 l-3.4 8 M25.4 39.4 l-3.4 8 M30.4 39.4 l-3.4 8 M35.4 39.2 l-3.4 8 M40.4 38.6 l-3.4 8" stroke-width="0.5"/>`),

  // A Phoenician merchant ship (gaulos): a round hull with a horse-head prow, a square sail,
  // the steering oar and amphorae on deck.
  phoenician_ship: svg(`${waves(46)}
<path d="M30 8 V36" stroke-width="1.2"/>
<path d="M17 10 Q30 13 43 10 L44 30 Q30 33 16 30 Z" fill="${LIGHT}"/>
<path d="M16.6 15 Q30 18 43.4 15 M16.4 20 Q30 23 43.6 20 M16.2 25 Q30 28 43.8 25" stroke-width="0.5"/>
<path d="M30 8 L17 10 M30 8 L43 10" stroke-width="0.6"/>
<path d="M22 33 q1.4 -4 2.8 0 M27 33.4 q1.4 -4 2.8 0 M32 33.4 q1.4 -4 2.8 0" fill="${TERRACOTTA}" stroke-width="0.8"/>
<path d="M6 30 Q7 36 10 39 Q30 46 50 39 Q54 36 55 30 Q56 24 52 21 Q54 25 50 27 L50 33 Q30 37 11 33 Q9 32 8 28 Z" fill="${WASH}"/>
${hatch('M10 38.4 Q30 45 50 38.4 L50.6 37 Q30 43 10 37 Z')}
<path d="M10 35.6 Q30 41 51 35.6" stroke-width="0.5"/>
<path d="M52 21 Q54 18 57 18.6 L58.6 20.6 L56.4 21.6 Q55.6 24 55 30" fill="${WASH}" stroke-width="1.1"/>
<path d="M53.4 19.4 l-0.6 -2 M56 19.6 h.4" stroke-width="0.8"/>
<path d="M8 28 Q5 24 6.6 20 Q8.6 23 9.6 26" stroke-width="1.1"/>
<path d="M10 33 L5 46" stroke-width="1.6"/>
<path d="M5 46 l-1 3.6 l2.4 -0.6 Z" fill="${DARK}" stroke-width="0.7"/>`),

  // An Egyptian boat on the Nile: a papyriform hull with lotus ends, a tall sail, the cabin and the
  // steering oars, reeds on the bank.
  nile_boat: svg(`${waves(46)}
<path d="M30 6 V38" stroke-width="1.2"/>
<path d="M30 6 L22 38 M30 6 L38 38" stroke-width="0.4"/>
<path d="M21 8 H39 V34 H21 Z" fill="${LIGHT}"/>
<path d="M21 14.6 H39 M21 21 H39 M21 27.6 H39" stroke-width="0.5"/>
<path d="M2 26 Q4 34 12 38 Q32 44 52 38 Q60 34 62 26 Q58 33 50 34 Q32 37 14 34 Q6 33 2 26 Z" fill="${WASH}"/>
${hatch('M12 38 Q32 44 52 38 L53 36.4 Q32 42 11 36.4 Z')}
<path d="M2 26 q-1 -2.6 1.4 -3 M62 26 q1 -2.6 -1.4 -3" stroke-width="1"/>
<path d="M5.4 30 l2 -1.4 M8 32.4 l2 -1.4 M56 32.4 l-2 -1.4 M58.6 30 l-2 -1.4" stroke-width="0.5"/>
<path d="M9 33 V28 H17 V34" fill="${LIGHT}" stroke-width="1"/>
<path d="M8 28 H18" stroke="${RED}" stroke-width="1.2"/>
<path d="M12 34 L6 47 M15 34.4 L10 47" stroke-width="1.3"/>
<path d="M44 34 l3.4 13 M48 33.6 l3.4 13 M52 33 l3.4 13" stroke-width="0.7"/>
<path d="M58 47 Q57 40 55 36 M60 47 Q60.4 41 62 37 M61 39 q1 -1.6 2 -0.6" stroke-width="0.8"/>`),

  // A Roman road: the paved way with its kerbs, a milestone, an arch and cypresses beyond.
  milestone: svg(`<path d="M3 34 Q20 30 34 32 T61 31" stroke-width="0.7"/>
<path d="M22 44 V24 H42 V44 H37 V33 A5 5 0 0 0 27 33 V44 Z" fill="${LIGHT}"/>
${hatch('M38 44 V24 H42 V44 Z')}
<path d="M21 24 H43 V20 H21 Z" fill="${WASH}"/>
<path d="M24 22 H40" stroke="${RED}" stroke-width="0.8"/>
<path d="M50 46 Q46 36 50 18 Q54 36 50 46 Z M57 45 Q54 38 57 26 Q60 38 57 45 Z" fill="${GRASS}" stroke-width="1"/>
${hatch('M50 46 Q54 36 50 18 Q51.6 34 50 46 Z')}
<path d="M2 60 L8 46 H58 L62 60 Z" fill="${STONE}"/>
<path d="M2 60 L8 46 M62 60 L58 46" stroke-width="2.2"/>
<path d="M6 51 H59.6 M4 56 H61" stroke-width="0.5"/>
<path d="M12 46 l-1 5 M20 46 l-0.6 5 M29 46 l-0.4 5 M38 46 l0 5 M47 46 l0.4 5 M54 46 l0.6 5 M9 51 l-1.4 5 M17 51 l-1 5 M25 51 l-0.6 5 M34 51 l-0.2 5 M43 51 l0.2 5 M51 51 l0.6 5 M57 51 l1 5 M13 56 l-1 4 M22 56 l-0.6 4 M31 56 l-0.2 4 M40 56 l0.2 4 M49 56 l0.6 4" stroke-width="0.5"/>
<path d="M6 45 V25 Q6 22.6 10.5 22.6 Q15 22.6 15 25 V45 Q15 47.4 10.5 47.4 Q6 47.4 6 45 Z" fill="${LIGHT}"/>
${hatch('M12.4 22.8 Q15 23.4 15 25 V45 Q15 47.2 12.4 47.4 Z')}
<path d="M6 25 Q10.5 27.4 15 25" stroke-width="0.8"/>
<path d="M7.6 31 H13 M8 34 H12.6 M7.6 37 H13 M8.4 40 H12" stroke="${RED}" stroke-width="0.9"/>`),

  // A war elephant with its driver (Hannibal, the Hellenistic kings, Indian armies).
  elephant: svg(`<path d="M18 30 Q22 17 38 17 Q52 17 55 29 Q57 37 54 42 L55 55 H49 L48 45 H31 L30 55 H24 L23 44 Q19 41 18 36 Z" fill="${STONE}"/>
${hatch('M23 44 Q30 47 48 45 L48 43 Q34 45 22 41 Z M49 45 L49.4 55 H55 L54 42 Q52 44 49 45 Z M24 46 V55 H26 V46 Z')}
<path d="M24 55 V44 M30 55 V46 M49 55 V45 M55 55 V42" stroke-width="1.2"/>
<path d="M18 30 Q12 28 10 33 Q8 40 9 48 Q9.4 52 6 52 Q7 55 10.6 53 Q13 50 13 43 Q13.6 37 18 36" fill="${STONE}"/>
<path d="M10 39 h2.4 M9.6 43 h2.6 M9.6 47 h2.6" stroke-width="0.5"/>
<path d="M21 26 Q26 22 30 28 Q31 36 26 40 Q21 40 20 35" fill="${LIGHT}" stroke-width="1"/>
<circle cx="17.6" cy="28.6" r="0.9" fill="${INK}" stroke="none"/>
<path d="M14.6 36.4 Q11 40 8 38.6" stroke="${LIGHT}" stroke-width="2"/>
<path d="M14.6 36.4 Q11 40 8 38.6" stroke-width="0.6"/>
<path d="M55 29 Q59 31 59 40" stroke-width="1"/>
<path d="M25 17.6 Q26 11 30 11 Q33 11 33 15 L34 18" fill="${WASH}" stroke-width="1"/>
<circle cx="29.6" cy="8.6" r="2.4" fill="${WASH}" stroke-width="0.9"/>
<path d="M27 13 L20 16" stroke-width="0.9"/>
<path d="M36 18 Q36 26 40 28 Q46 28 48 20" fill="${RED}" stroke-width="0.9"/>
${ground(56)}`),

  // A dromedary with its load and a driver leading it on a rope.
  camel: svg(`<path d="M20 34 Q20 24 30 20 Q34 13 40 20 Q48 22 50 32 Q51 37 48 39 L49 55 H46 L45 41 H43 L44 55 H41 L39.6 40 H28 L28.6 55 H25.6 L24.6 40 L22.4 55 H19.6 L21 38 Z" fill="${WASH}"/>
${hatch('M24.6 40 L22.4 55 H24 L25.6 41 Z M45 41 L46 55 H47.4 L47 41 Z M28 40 Q35 42 39.6 40 V38.6 Q34 40.6 28 38.6 Z')}
<path d="M20 34 Q16 26 15 20 Q14 16 10 16 Q6 16 5 19 Q8 20.6 9 20 Q12 21 12 26 Q13 33 17 38 Z" fill="${WASH}"/>
<circle cx="9" cy="17.6" r="0.6" fill="${INK}" stroke="none"/>
<path d="M50 32 Q53 34 52 44" stroke-width="0.9"/>
<path d="M27 22 L42 22 L44 32 L25 32 Z" fill="${LIGHT}" stroke-width="1"/>
<path d="M26 27 H43 M33 22 V32" stroke-width="0.5"/>
<path d="M25 32 Q24 38 27 38 Q29 37 29 32 M40 32 Q39 38 42 38 Q44 37 44 32" fill="${RED}" stroke-width="0.9"/>
<path d="M30 17.6 Q34 14.6 38 17.6 L37 22 H31 Z" fill="${LIGHT}" stroke-width="0.9"/>
<path d="M7 20 Q4 30 6 38" stroke-width="0.6"/>
<path d="M3.6 41 Q3 37.6 6 36.6 Q9 37.6 8.4 41 L9 55 H7 L6 47 L5 55 H3 Z" fill="${LIGHT}" stroke-width="1"/>
<circle cx="6" cy="34" r="2.2" fill="${LIGHT}" stroke-width="0.9"/>
<path d="M3.6 33 Q6 30 8.4 33" fill="${RED}" stroke-width="0.8"/>
${ground(56)}`),

  // An Austronesian (Lapita) voyaging canoe: the hull, the outrigger float and a crab-claw sail.
  outrigger: svg(`${waves(46)}
<path d="M31 40 L25 10 M31 40 L48 16" stroke-width="1.3"/>
<path d="M25 10 Q30 30 31 40 Q40 26 48 16 Q38 20 34 28 Q30 18 25 10 Z" fill="${LIGHT}"/>
<path d="M27 20 L36 25 M29 28 L39 24 M28.4 14.6 Q31 24 32 30" stroke-width="0.5"/>
${hatch('M34 28 Q38 20 48 16 Q40 26 31 40 Z')}
<path d="M6 36 Q8 40 14 41 H50 Q56 40 58 36 L60 33 Q54 37 48 37 H16 Q10 37 4 33 Z" fill="${WASH}"/>
${hatch('M14 41 H50 Q56 40 58 36 L56.4 37.4 Q52 39 48 39.4 H16 Q10 39 7.6 37.4 Z')}
<path d="M4 33 l-1.4 -2 M60 33 l1.4 -2" stroke-width="1"/>
<path d="M18 38 L13 49 M42 38 L37 49" stroke-width="1"/>
<path d="M8 48.6 Q9 50.6 12 50.6 H40 Q44 50.6 45 48.6" fill="${WASH}" stroke-width="1"/>
<path d="M14 49 v-2.6 M38 49 v-2.6" stroke-width="0.7"/>
<path d="M16 37 V34 M20 37 V34 M44 37 V34" stroke="${RED}" stroke-width="0.8"/>`),

  // A wind head in a cloud, as round the Renaissance Ptolemy world maps: curly hair, a puffed cheek,
  // pursed lips blowing three blasts.
  wind_head: svg(`${breath(37.6, 34.6)}
<path d="M22 11 Q26 8 30 11 Q35 10 37 15 Q42 17 40 22 Q44 28 39 31 L37 40 Q36 47 30 47 Q26 52 21 48 Q15 50 13 45 Q7 43 8 37 Q3 33 7 28 Q5 22 10 20 Q11 13 17 13 Q19 9 22 11 Z" fill="${LIGHT}"/>
${hatch('M8 37 Q3 33 7 28 Q5 22 10 20 Q11 13 17 13 L14 24 Q11 31 13 40 Z')}
<path d="M15 21 Q23 14 30 20 Q31 23 33 25 L35.6 29 Q34 30.6 32.6 30.6 Q38.4 32.6 37.4 37 Q36 41.4 31.4 41 Q30.6 45 25.6 45.4 Q19 45.4 15.4 40 Q12 33 15 21 Z" fill="${LIGHT}" stroke-width="1.1"/>
<path d="M15 21 Q14 15 20 15.6 Q22 12.4 26 14.4 Q29 13 30.6 16.6 Q32 18 30 20 Q27 17.6 24 19.6 Q21 18 19 21 Q19 25 17 27 Q15.6 30 16.6 34 Q13.4 30 15 21 Z" fill="${WASH}" stroke-width="0.9"/>
<path d="M18.6 17.6 q1.4 -2 3 -0.6 M24 16 q1.8 -1.4 3.2 0.4 M16.4 23 q-1.6 1.6 0 3 M20.6 21 q1.4 1 0.4 2.4" stroke-width="0.6"/>
<path d="M25 24.4 q2.4 -1.6 4.6 0" stroke-width="0.9"/>
<path d="M26.4 26.6 Q28 25.6 29.4 26.8 Q28 27.8 26.4 26.6 Z" fill="${INK}" stroke-width="0.5"/>
<path d="M20 31 q-2 1.4 -0.6 3.4 q1.6 0.6 1.6 -1" stroke-width="0.8"/>
<path d="M28 36 Q30 31 34 33.6 Q35.6 37 32 39.6 Q28.6 40 28 36 Z" stroke-width="0.6"/>
<circle cx="31.4" cy="36.2" r="2.6" fill="${RED}" stroke="none" opacity="0.3"/>
<ellipse cx="37.4" cy="34.8" rx="1.3" ry="1.5" fill="${RED}" stroke-width="0.7"/>`),

  // Ptolemy's mountains: rows of shaded hummocks.
  mountains: svg(`${hummock(16, 36, 18, 15)}
${hummock(32, 34, 20, 17)}
${hummock(2, 44, 20, 14)}
${hummock(20, 47, 22, 17)}
${hummock(40, 46, 22, 15)}
<path d="M2 50 Q32 46 62 50" stroke-width="0.8"/>
<path d="M8 54 l-1.4 2 M16 53 l-1.4 2 M30 54 l-1.4 2 M44 53 l-1.4 2 M56 54 l-1.4 2" stroke-width="0.6"/>`),

  // Rock art: hand stencils in red ochre, dancing figures and a spiral on a rock face.
  rock_art: svg(`<path d="M3 56 Q2 30 8 18 Q16 6 34 7 Q52 6 59 20 Q63 34 61 56 Z" fill="${STONE}"/>
${hatch('M3 56 Q2 30 8 18 L12 22 Q8 34 9 56 Z M59 20 Q63 34 61 56 H56 Q58 36 55 24 Z')}
<path d="M12 22 Q20 14 30 14 M44 12 Q50 14 54 20" stroke-width="0.5"/>
<g fill="${STONE}" stroke="${RED}" stroke-width="1.3" stroke-linejoin="round" opacity="0.85">${hand(20, 40, 1, -12)}${hand(31, 35, 0.9, 6)}</g>
<g fill="none" stroke="${RED}" stroke-width="1.1">
<path d="M43 26 a1.8 1.8 0 1 1 0.1 0 M43 27.8 V33 M43 30 L39.6 27.6 M43 30 L46.6 28 M43 33 L40.6 37.6 M43 33 L45.6 37.6"/>
<path d="M51 30 a1.8 1.8 0 1 1 0.1 0 M51 31.8 V37 M51 34 L47.6 32.4 M51 34 L54.4 31.4 M51 37 L48.6 41.6 M51 37 L53.6 41.6"/>
<path d="M47 49 a1 1 0 1 1 1.6 1 a2.8 2.8 0 1 1 -4.4 -2.8 a4.6 4.6 0 1 1 6.6 5.4"/>
<path d="M14 50 H34 M17 47 v6 M22 47 v6 M27 47 v6 M32 47 v6" stroke-width="0.9"/>
</g>
${ground(57)}`),

  // A Nok terracotta head: a tall head with an elaborate crest of hair buns, triangular eyes with
  // pierced pupils, and open lips.
  nok_head: svg(`<path d="M24 26 Q22 50 26 54 Q32 58 38 54 Q42 50 40 26 Z" fill="${TERRACOTTA}"/>
${hatch('M36 26 H40 Q42 50 38 54 Q36 55.6 34 56 Q38 46 36 26 Z')}
<path d="M22 27 Q20 14 26 10 Q32 4 38 10 Q44 14 42 27 Z" fill="${TERRACOTTA}"/>
<circle cx="25" cy="10.4" r="4" fill="${TERRACOTTA}" stroke-width="1"/>
<circle cx="39" cy="10.4" r="4" fill="${TERRACOTTA}" stroke-width="1"/>
<circle cx="32" cy="6" r="4.2" fill="${TERRACOTTA}" stroke-width="1"/>
<path d="M22 19 H42 M22.6 23 H41.4" stroke-width="0.6"/>
<path d="M23.6 15 l1.6 4 M27 13 l1.2 6 M31 12 l0.6 7 M35 13 l-0.6 6 M38.6 14.6 l-1 4.4" stroke-width="0.5"/>
<path d="M22 27 H42" stroke-width="1"/>
<path d="M25 31 Q28 29.4 31 31 M33 31 Q36 29.4 39 31" stroke-width="1"/>
<path d="M25.4 33 L30.6 33 Q29 37 25.4 33 Z M33.4 33 L38.6 33 Q35 37 33.4 33 Z" fill="${LIGHT}" stroke-width="0.9"/>
<circle cx="28.4" cy="34" r="0.8" fill="${INK}" stroke="none"/><circle cx="35.6" cy="34" r="0.8" fill="${INK}" stroke="none"/>
<path d="M32 33 L30.4 41 Q32 42.6 33.6 41 Z" fill="${TERRACOTTA}" stroke-width="0.9"/>
<circle cx="30.8" cy="41" r="0.6" fill="${INK}" stroke="none"/><circle cx="33.2" cy="41" r="0.6" fill="${INK}" stroke="none"/>
<path d="M28.6 46 Q32 44 35.4 46 Q32 49.6 28.6 46 Z" fill="${DARK}" stroke-width="0.9"/>
<path d="M22.6 33 Q20.4 34 21 38 Q22 40 24 39.4 M41.4 33 Q43.6 34 43 38 Q42 40 40 39.4" fill="${TERRACOTTA}" stroke-width="0.9"/>
<path d="M20 60 L24 54 H40 L44 60 Z" fill="${WASH}"/>
<path d="M18 60 H46" stroke-width="1"/>`),

  // Earthworks of the Eastern Woodlands (Poverty Point, Adena, Hopewell): a great conical mound, a
  // ring embankment and trees.
  mound_city: svg(`<path d="M3 46 Q32 34 61 46 Q32 58 3 46 Z" fill="${GRASS}" stroke-width="0.8"/>
<path d="M14 45 Q32 38 50 45 Q32 52 14 45 Z" fill="none" stroke-width="3.4"/>
<path d="M14 45 Q32 38 50 45 Q32 52 14 45 Z" stroke="${LIGHT}" stroke-width="1.8"/>
<path d="M17 37 Q20 20 32 19 Q44 20 47 37 Q32 41 17 37 Z" fill="${GRASS}"/>
${hatch('M36 19.8 Q44 21 47 37 Q42 39 37 39.6 Q40 30 36 19.8 Z')}
<path d="M24 26 l-1 2 M28 23 l-1 2 M31 31 l-1 2 M22 34 l-1 2" stroke-width="0.6"/>
<path d="M8 40 V30 M8 30 Q3 30 3.6 25 Q2.6 19 8 18 Q13.4 19 12.4 25 Q13 30 8 30 Z M56 42 V33 M56 33 Q51 33 51.6 28 Q50.6 22 56 21 Q61.4 22 60.4 28 Q61 33 56 33 Z" fill="${GRASS}" stroke-width="1"/>
<path d="M50 52 Q52 48 56 50 Q58 46 61 49" stroke-width="0.8"/>
<path d="M4 56 l-1.4 2 M14 57 l-1.4 2 M26 58 l-1.4 2 M40 58 l-1.4 2 M54 57 l-1.4 2" stroke-width="0.6"/>`),
};

/**
 * The sea pattern: a pale faded sea with a few short pen ripples, as on the woodcut maps. The
 * ripples keep clear of the tile edges, so the tile repeats without seams.
 */
export const SEA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#a9ad92" stroke-width="0.8" stroke-linecap="round">
<rect width="64" height="64" fill="#d3d6bd" stroke="none"/>
<path d="M6 10 q2 -1.6 4 0 t4 0 M38 6 q2 -1.6 4 0 M24 24 q2 -1.6 4 0 t4 0 M50 30 q2 -1.6 4 0 t4 0 M8 40 q2 -1.6 4 0 M30 48 q2 -1.6 4 0 t4 0 M48 56 q2 -1.6 4 0"/>
</svg>`;
