// Mappa mundi motifs (era-styles spec 5.2): the Hereford and Ebstorf maps and the Catalan Atlas.
// Flat red, blue, green and gold, strong black outlines, no perspective: towers and walled cities
// seen from the front (Jerusalem from above, as at the centre of the Hereford map), enthroned
// kings, beasts of the bestiaries, ships of the period, sea monsters and wind heads. Gold has a
// burnished gradient (gold leaf), and a light mottle makes the colours look like pigment on vellum.

const INK = '#1b130d';
const RED = '#b8292a';
const DARK_RED = '#7c1b1b';
const BLUE = '#27509a';
const PALE_BLUE = '#7f9fd0';
const GREEN = '#3e7a4c';
const PALE_GREEN = '#8fb27a';
const GILT = 'url(#gilt)';
const GOLD = '#d4a43a';
const WHITE = '#f6efdc';
const STONE = '#e3d5b4';
const GREY = '#9c968a';
const OCHRE = '#d2a95e';
const BROWN = '#8a5a2e';
const DARK_SKIN = '#6e4429';
const SKIN = '#e6bf98';
const SEA_GREEN = '#5f8f86';

/**
 * Gold leaf (a burnished gradient), gold and white dots for painted cloth, and `pigment`: a slight
 * waver of the pen line and a light mottle, like ink and paint on vellum.
 */
const DEFS = `<defs><linearGradient id="gilt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7de8c"/><stop offset=".45" stop-color="#d9aa3e"/><stop offset=".6" stop-color="#b9862a"/><stop offset="1" stop-color="#eccb68"/></linearGradient><pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.55" fill="#f2d27a"/><circle cx="3" cy="3" r="0.55" fill="#f2d27a"/></pattern><pattern id="wdots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.5" fill="#f6efdc"/><circle cx="3" cy="3" r="0.5" fill="#f6efdc"/></pattern><filter id="pigment" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" result="waver"/><feDisplacementMap in="SourceGraphic" in2="waver" scale="1.3" xChannelSelector="R" yChannelSelector="G" result="drawn"/><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="7"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.5" result="mottle"/><feComposite in="drawn" in2="mottle" operator="arithmetic" k1="0.22" k2="0.9" k3="0" k4="0"/></filter></defs>`;

/** An SVG document on a `size`×`size` view box with the strong black outline defaults. */
const svg = (body, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
${DEFS}
<g filter="url(#pigment)">
${body}
</g>
</svg>`;

/** A wall from x1 to x2 (top `top`, bottom `bottom`) with merlons `m` wide and high along its top. */
function wall(x1, x2, top, bottom, m = 3) {
  let d = `M${x1} ${bottom} V${top - m}`;
  let high = true;
  for (let x = x1 + m; x < x2 - 0.01; x += m) {
    d += ` H${+x.toFixed(2)} V${high ? top : top - m}`;
    high = !high;
  }
  return `${d} H${x2} V${bottom} Z`;
}

/** Thin masonry courses (staggered joints) over a stone face from x1 to x2, y1 to y2. */
function courses(x1, x2, y1, y2, colour = '#00000040') {
  let d = '';
  for (let y = y1 + 4, row = 0; y < y2; y += 4, row += 1) {
    d += `M${x1} ${y} H${x2} `;
    for (let x = x1 + (row % 2 ? 2 : 4.5); x < x2 - 1; x += 5) d += `M${+x.toFixed(2)} ${y} v-4 `;
  }
  return `<path d="${d}" stroke="${colour}" stroke-width="0.6"/>`;
}

/** A stylised green hill (rock and grass, as in medieval painting) under a building, top at `y`. */
const hill = (y, colour = GREEN) => `<path d="M3 ${y + 5} Q4 ${y - 1} 12 ${y - 1} Q18 ${y - 3} 24 ${y - 1} Q32 ${y - 3} 40 ${y - 1} Q46 ${y - 3} 52 ${y - 1} Q60 ${y - 1} 61 ${y + 5} Z" fill="${colour}"/>
<path d="M10 ${y + 2.5} q2 -1.6 4 0 M27 ${y + 2} q2 -1.6 4 0 M46 ${y + 2.5} q2 -1.6 4 0" stroke="${PALE_GREEN}" stroke-width="1.1"/>`;

/** A band of sea with the regular curling wave lines of the Catalan Atlas, top at `y`. */
const sea = (y, x1 = 2, x2 = 62) => {
  let top = `M${x1} ${y}`;
  for (let x = x1; x < x2; x += 6) top += ` q1.5 -2 3 0 t3 0`;
  let lines = '';
  for (let x = x1 + 3; x < x2 - 6; x += 7) lines += `M${x} ${y + 4} q1.7 -1.8 3.4 0 `;
  return `<path d="${top} V${y + 8} H${x1} Z" fill="${BLUE}"/>
<path d="${lines}" stroke="${WHITE}" stroke-width="1"/>`;
};

/** A cone or spire roof from x1 to x2 standing on `y`, `h` high, with a gold ball. */
const spire = (x1, x2, y, h, colour = BLUE) => `<path d="M${x1 - 1} ${y} L${(x1 + x2) / 2} ${y - h} L${x2 + 1} ${y} Z" fill="${colour}"/>
<circle cx="${(x1 + x2) / 2}" cy="${y - h - 1.4}" r="1.6" fill="${GILT}" stroke-width="1"/>`;

/** A small red pennant on a pole from (x, y) up to y - 10. */
const pennant = (x, y, colour = RED) => `<path d="M${x} ${y} V${y - 10}"/>
<path d="M${x} ${y - 10} L${x + 8} ${y - 8} L${x} ${y - 6} Z" fill="${colour}" stroke-width="1.3"/>`;

/** A round-headed black window or door at (x, y), `w` wide and `h` high. */
const arch = (x, y, w, h) => `<path d="M${x} ${y + h} V${y + w / 2} Q${x} ${y} ${x + w / 2} ${y} Q${x + w} ${y} ${x + w} ${y + w / 2} V${y + h} Z" fill="${INK}" stroke="none"/>`;

/** A pagoda-like roof with upturned eaves: bottom edge from x1 to x2 at `y`, `h` high. */
const eaves = (x1, x2, y, h, colour = GREEN) => `<path d="M${x1 - 5} ${y - 4} Q${x1} ${y + 1} ${x1 + 3} ${y} H${x2 - 3} Q${x2} ${y + 1} ${x2 + 5} ${y - 4} L${x2 - 3} ${y - h} H${x1 + 3} Z" fill="${colour}"/>`;

/** A ruler enthroned, frontal (the kings of the Catalan Atlas): robe, mantle and skin colours, a backdrop and the hands with their attributes. */
const ruler = ({ robe, mantle, skin, behind = '', hands = '' }) => `${behind}
<path d="M12 46 H52 V52 H12 Z" fill="${GILT}"/>
<path d="M14 52 V58 M50 52 V58" stroke-width="2.4"/>
<path d="M8 58 H56 V62 H8 Z" fill="${RED}"/>
<path d="M22 54 L24 33 Q32 27 40 33 L42 54 Z" fill="${robe}"/>
<path d="M27 54 L30 29.6 Q32 29 34 29.6 L37 54 Z" fill="url(#${robe === WHITE ? 'dots' : 'wdots'})" stroke="none"/>
<path d="M22 54 L24 33 Q27 30.5 30 29.6 L27 54 Z M42 54 L40 33 Q37 30.5 34 29.6 L37 54 Z" fill="${mantle}"/>
<path d="M22 54 L24 33 Q27 30.5 30 29.6 L27 54 Z M42 54 L40 33 Q37 30.5 34 29.6 L37 54 Z" fill="url(#dots)" stroke="none"/>
<path d="M24 54 H40" stroke="${GOLD}" stroke-width="1.6"/>
<path d="M27 54 V57 H31 M37 54 V57 H33" stroke-width="1.6"/>
<path d="M29 29 V27 H35 V29" fill="${skin}"/>
<ellipse cx="32" cy="22" rx="5" ry="5.6" fill="${skin}"/>
<path d="M30 21.4 h0.6 M33.6 21.4 h0.6" stroke-width="1.4"/>
<path d="M30.6 25 Q32 25.8 33.4 25" stroke-width="1"/>
<path d="M26.4 17.4 L26 10 L29 14 L32 8.6 L35 14 L38 10 L37.6 17.4 Z" fill="${GILT}" stroke-width="1.4"/>
${hands}`;

/** A Chinese junk: high stern, painted eye, battened lug sails (the treasure ship uses it larger). */
const JUNK = svg(`${sea(50)}
<path d="M3 30 L10 32 L50 36 L60 31 Q57 46 44 50 H18 Q7 47 3 30 Z" fill="${DARK_RED}"/>
<path d="M8 38 L54 40 M12 44 H50" stroke="${GOLD}" stroke-width="1.2"/>
<circle cx="53" cy="40.5" r="2.2" fill="${WHITE}" stroke-width="1.1"/><circle cx="53.6" cy="40.5" r="0.9" fill="${INK}" stroke="none"/>
<path d="M3 30 L2 25 H10 L10 32" fill="${RED}" stroke-width="1.4"/>
<path d="M20 34 V4 M36 35.4 V8 M50 35.4 V18" stroke-width="1.6"/>
<path d="M12 6 Q20 2 28 6 V30 H12 Z" fill="${OCHRE}"/>
<path d="M29 10 Q36 6 43 10 V31 H29 Z" fill="${OCHRE}"/>
<path d="M45 19 Q50 16 56 19 V32 H45 Z" fill="${OCHRE}"/>
<path d="M12 11 H28 M12 16 H28 M12 21 H28 M12 26 H28 M29 15 H43 M29 20 H43 M29 25 H43 M45 23 H56 M45 27.6 H56" stroke-width="1.1"/>
<path d="M20 4 L26 2.6 L20 1.4" fill="${RED}" stroke-width="1.1"/>`);

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  // A castle: two red towers with blue roofs, a white curtain wall and a gilt keep with a pennant.
  castle: svg(`${hill(55)}
<path d="${wall(17, 47, 34, 57, 3.75)}" fill="${WHITE}"/>
<path d="${wall(25, 39, 18, 34, 3.5)}" fill="${GILT}"/>
${pennant(32, 15)}
<path d="M7 57 V24 H21 V57 Z M43 57 V24 H57 V57 Z" fill="${RED}"/>
${courses(7, 21, 24, 57, '#5a0e0e80')}${courses(43, 57, 24, 57, '#5a0e0e80')}${courses(21, 43, 35, 57)}
${spire(7, 21, 24, 15)}${spire(43, 57, 24, 15)}
${arch(12, 31, 4, 8)}${arch(48, 31, 4, 8)}${arch(30, 23, 4, 7)}
<path d="M27 57 V48 Q27 42 32 42 Q37 42 37 48 V57 Z" fill="${INK}"/>
<path d="M29 45 V57 M32 43 V57 M35 45 V57 M27.5 49 H36.5 M27 53 H37" stroke="${GOLD}" stroke-width="1"/>`),

  // A walled city of the Catalan Atlas: a crenellated wall with round towers and a gate, and
  // behind it a church spire, red-roofed houses and a pennant.
  walled_city: svg(`${hill(57)}
<path d="M20 40 V14 H28 V40 Z" fill="${WHITE}"/>
${spire(20, 28, 14, 11, BLUE)}
${arch(22.4, 19, 3.2, 6)}
<path d="M30 40 V26 L36 19 L42 26 V40 Z" fill="${WHITE}"/>
<path d="M29 27 L36 18 L43 27" stroke="${INK}" stroke-width="3.4"/><path d="M29 27 L36 18 L43 27" stroke="${RED}" stroke-width="1.8"/>
<path d="M42 40 V30 L47.5 24 L53 30 V40 Z" fill="${PALE_BLUE}"/>
<path d="M41 31 L47.5 23 L54 31" stroke="${INK}" stroke-width="3.4"/><path d="M41 31 L47.5 23 L54 31" stroke="${RED}" stroke-width="1.8"/>
<path d="M12 40 V30 H19 V40 Z" fill="${RED}"/>
<path d="${wall(5, 59, 40, 58, 3.6)}" fill="${STONE}"/>
${courses(13, 51, 40, 58)}
<path d="M4 58 V30 H13 V58 Z M51 58 V30 H60 V58 Z" fill="${RED}"/>
${courses(4, 13, 30, 58, '#5a0e0e80')}${courses(51, 60, 30, 58, '#5a0e0e80')}
<path d="M3 30 L8.5 19 L14 30 Z M50 30 L55.5 19 L61 30 Z" fill="${GILT}"/>
${pennant(8.5, 19)}
${arch(7, 36, 3, 6)}${arch(54, 36, 3, 6)}
<path d="M27 58 V50 Q27 45 32 45 Q37 45 37 50 V58 Z" fill="${INK}"/>
<path d="M28.6 58 V51 Q28.6 47 32 47 Q35.4 47 35.4 51 V58" fill="${GILT}" stroke-width="1"/>
<path d="M32 47 V58" stroke-width="1"/>`),

  // Jerusalem from above, as at the centre of the Hereford map: a round wall with eight towers
  // and four gates, and the gilt dome of the Temple inside.
  jerusalem: svg(`<circle cx="32" cy="32" r="25" fill="${STONE}"/>
<circle cx="32" cy="32" r="19.5" fill="${PALE_GREEN}"/>
<circle cx="32" cy="32" r="22.2" stroke="${INK}" stroke-width="0.9" stroke-dasharray="2.4 2.2"/>
<path d="M32 7 V12.5 M32 51.5 V57 M7 32 H12.5 M51.5 32 H57" stroke="${INK}" stroke-width="4.4"/>
<path d="M32 7 V12.5 M32 51.5 V57 M7 32 H12.5 M51.5 32 H57" stroke="${GOLD}" stroke-width="2.4"/>
${[45, 135, 225, 315, 22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((a, i) => {
    const r = (a * Math.PI) / 180;
    const big = i < 4;
    return `<circle cx="${(32 + 23 * Math.cos(r)).toFixed(2)}" cy="${(32 + 23 * Math.sin(r)).toFixed(2)}" r="${big ? 5 : 3}" fill="${big ? RED : WHITE}"/>`;
  }).join('')}
<path d="M17 41 V36 L21 33 L25 36 V41 Z M39 41 V36 L43 33 L47 36 V41 Z M27 47 V43 L32 39.6 L37 43 V47 Z" fill="${RED}" stroke-width="1.3"/>
<path d="M23 36 V27 L26 24 H38 L41 27 V36 Z" fill="${BLUE}"/>
${arch(26.6, 28, 2.4, 5)}${arch(30.8, 28, 2.4, 5)}${arch(35, 28, 2.4, 5)}
<path d="M24.6 24.4 Q24.6 15.6 32 15 Q39.4 15.6 39.4 24.4 Z" fill="${GILT}"/>
<path d="M32 15 V11.6" stroke-width="1.3"/><circle cx="32" cy="10.6" r="1.4" fill="${GILT}" stroke-width="1"/>
`),

  // An Islamic city (Baghdad, Cairo, Cordoba, Delhi, Kilwa): a sandy wall with a horseshoe gate,
  // a great gilt dome on a blue drum, a banded minaret and a small green dome.
  domed_city: svg(`${hill(57, '#a3a35a')}
<path d="M7 40 V12 H12 V40 Z" fill="${WHITE}"/>
<path d="M7 18 H12 M7 26 H12 M7 33 H12" stroke="${RED}" stroke-width="2"/>
<path d="M5.4 14 H13.6 V16 H5.4 Z" fill="${GILT}" stroke-width="1.2"/>
${spire(7, 12, 12, 7, GREEN)}
<path d="M20 42 V30 H44 V42 Z" fill="${BLUE}"/>
${arch(23, 33, 3, 5)}${arch(30.5, 33, 3, 5)}${arch(38, 33, 3, 5)}
<path d="M19 30 C18 18 29 16 32 7 C35 16 46 18 45 30 Z" fill="${GILT}"/>
<path d="M32 7 V3.4" stroke-width="1.3"/>
<path d="M46 42 V32 H58 V42 Z" fill="${RED}"/>
<path d="M46.6 32 Q46.6 24 52 23 Q57.4 24 57.4 32 Z" fill="${GREEN}"/>
<path d="${wall(3, 61, 42, 58, 3.6)}" fill="${OCHRE}"/>
<path d="M27 58 V51 A5 5 0 1 1 37 51 V58 Z" fill="${INK}"/>
<path d="M26 58 V50.6 A6 6 0 1 1 38 50.6 V58" stroke="${GOLD}" stroke-width="1.4"/>
<path d="M10 49 h4 M50 49 h4" stroke-width="2.2"/>`),

  // A Gothic cathedral front: two towers with blue spires, a gilt rose window and a deep portal.
  cathedral: svg(`${hill(57)}
<path d="M21 57 V24 L32 13 L43 24 V57 Z" fill="${STONE}"/>
<path d="M20.4 25 L32 13 L43.6 25" stroke="${INK}" stroke-width="3.6"/><path d="M20.4 25 L32 13 L43.6 25" stroke="${RED}" stroke-width="2"/>
<circle cx="32" cy="31.5" r="6" fill="${GILT}"/>
<path d="M32 25.5 V37.5 M26 31.5 H38 M27.8 27.3 L36.2 35.7 M36.2 27.3 L27.8 35.7" stroke-width="0.9"/>
<circle cx="32" cy="31.5" r="2.2" fill="${RED}" stroke-width="1"/>
<path d="M26 57 V47 Q26 40 32 39 Q38 40 38 47 V57 Z" fill="${INK}"/>
<path d="M28 57 V47.6 Q28 42.4 32 41.6 Q36 42.4 36 47.6 V57" stroke="${GOLD}" stroke-width="1.2"/>
<path d="M9 57 V22 H21 V57 Z M43 57 V22 H55 V57 Z" fill="${WHITE}"/>
${courses(9, 21, 22, 57)}${courses(43, 55, 22, 57)}
${spire(9, 21, 22, 18)}${spire(43, 55, 22, 18)}
${arch(13, 27, 4, 9)}${arch(47, 27, 4, 9)}${arch(13, 42, 4, 9)}${arch(47, 42, 4, 9)}
<path d="M9 38 H21 M43 38 H55" stroke="${RED}" stroke-width="1.6"/>`),

  // A monastery church: a Romanesque nave with an apse and a bell tower with a gilt cross.
  church: svg(`${hill(56)}
<path d="M12 56 V36 H44 V56 Z" fill="${WHITE}"/>
<path d="M10 37 L15 28 H43 L46 37 Z" fill="${RED}"/>
<path d="M12 56 V40 Q6 40 6 48 V56 Z" fill="${STONE}"/>
<path d="M5 41 Q6 38 12 37" stroke-width="1.6"/>
${arch(18, 41, 4, 8)}${arch(27, 41, 4, 8)}
<path d="M36 56 V47 Q36 43 39 43 Q42 43 42 47 V56 Z" fill="${INK}"/>
<path d="M44 56 V20 H56 V56 Z" fill="${STONE}"/>
${courses(44, 56, 20, 56)}
${arch(48, 25, 4, 7)}
<path d="M44 37 H56" stroke="${RED}" stroke-width="1.6"/>
<path d="M43 20 L50 9 L57 20 Z" fill="${BLUE}"/>
<path d="M50 9 V1.6 M47 4.4 H53" stroke="${INK}" stroke-width="3.2"/><path d="M50 9 V1.6 M47 4.4 H53" stroke="${GOLD}" stroke-width="1.6"/>`),

  // A pagoda: four red storeys under green roofs with upturned eaves and a gilt finial.
  pagoda: svg(`${hill(57)}
<path d="M21 57 V48 H43 V57 Z" fill="${RED}"/>
${arch(29.5, 49.5, 5, 7.5)}
${eaves(19, 45, 48, 7)}
<path d="M23.5 41 V35 H40.5 V41 Z" fill="${RED}"/>
${eaves(21.5, 42.5, 35, 6)}
<path d="M26 29 V23.4 H38 V29 Z" fill="${RED}"/>
${eaves(24, 40, 23.4, 5.4)}
<path d="M28 18 V13.4 H36 V18 Z" fill="${RED}"/>
${eaves(26.6, 37.4, 13.4, 4.6)}
<path d="M32 8.8 V1.4" stroke="${INK}" stroke-width="3.2"/><path d="M32 8.8 V1.4" stroke="${GOLD}" stroke-width="1.6"/>
<path d="M30 6.4 H34 M30.4 4 H33.6" stroke-width="1.2"/>
<path d="M26 44 h12 M28 32 h8 M29.6 20.6 h4.8" stroke="${GOLD}" stroke-width="1.4"/>`),

  // A Chinese city (Chang'an, Kaifeng, Hangzhou, Khanbaliq): a long grey wall and a two-storey
  // gate tower with red pillars and green upturned roofs.
  chinese_city: svg(`${hill(58, '#8f9e5e')}
<path d="${wall(2, 62, 42, 58, 3)}" fill="#b9b3a1"/>
<path d="M2 50 H25 M39 50 H62" stroke-width="0.9"/>
<path d="M27 58 V50 Q27 46 32 46 Q37 46 37 50 V58 Z" fill="${INK}"/>
<path d="M17 42 V30 H47 V42 Z" fill="${WHITE}"/>
<path d="M20 30 V42 M26 30 V42 M38 30 V42 M44 30 V42" stroke="${RED}" stroke-width="2.6"/>
<path d="M29 32 H35 V40 H29 Z" fill="${GILT}" stroke-width="1.2"/>
${eaves(15, 49, 30, 7)}
<path d="M22 23 V16 H42 V23 Z" fill="${RED}"/>
<path d="M27 18 h3 M34 18 h3" stroke="${GOLD}" stroke-width="1.8"/>
${eaves(20, 44, 16, 6)}
<path d="M24 9.6 Q22 6.6 20.6 7.4 M40 9.6 Q42 6.6 43.4 7.4" stroke-width="1.4"/>
<circle cx="32" cy="8.4" r="1.8" fill="${GILT}" stroke-width="1"/>`),

  // A temple of curved towers (shikhara, prasat): Angkor, Khajuraho, Prambanan, the Cham towers.
  hindu_temple: svg(`<path d="M2 58 H62 V62 H2 Z" fill="${BLUE}"/>
<path d="M5 58 V51 H59 V58 Z" fill="${OCHRE}"/>
<path d="M11 51 V45 H53 V51 Z" fill="${OCHRE}"/>
<path d="M5 54.5 H59 M11 48 H53" stroke-width="0.9"/>
${[[11, 4, 31], [53, 4, 31], [21, 5, 22], [43, 5, 22], [32, 7, 7]].map(([x, w, top]) => `<path d="M${x - w} 45 V${top + 14} Q${x - w} ${top + 4} ${x} ${top} Q${x + w} ${top + 4} ${x + w} ${top + 14} V45 Z" fill="${x === 32 ? GILT : OCHRE}"/>
<path d="M${x - w + 0.6} ${top + 16} H${x + w - 0.6} M${x - w + 0.4} ${top + 22} H${x + w - 0.4} M${x - w * 0.6} ${top + 8} H${x + w * 0.6}" stroke-width="1"/>
<path d="M${x} ${top} V${top - 3}" stroke-width="1.4"/>`).join('\n')}
${arch(29.6, 36, 4.8, 9)}
<path d="M15 51 V46.6 M20 51 V46.6 M44 51 V46.6 M49 51 V46.6" stroke="${RED}" stroke-width="1.6"/>`),

  // Great Zimbabwe: the curved Great Enclosure wall with its chevron frieze, the conical tower
  // and a soapstone bird on a pillar.
  stone_enclosure: svg(`${hill(57, '#a3a35a')}
<path d="M41 34 L43 11 Q47 7 51 11 L53 34 Z" fill="${GREY}"/>
<path d="M42 28 H52 M42.6 22 H51.4 M43 16 H51" stroke-width="0.9"/>
<path d="M15 34 V15 H18 V34 Z" fill="${GREY}"/>
<path d="M12 15 Q12 10 16 8.6 L18 6 L19 8.6 Q22 9.6 21.6 12 L19 12.4 L18 15 Z" fill="${GILT}" stroke-width="1.3"/>
<path d="M4 58 V36 Q32 27 60 36 V58 Z" fill="#b3aa94"/>
<path d="M4 40 Q32 31 60 40" stroke-width="1"/>
<path d="M6 39.4 L9 36.6 L12 38.6 L15 35.9 L18 37.9 L21 35.4 L24 37.4 L27 35 L30 37 L33 35 L36 37 L39 35.2 L42 37.4 L45 35.6 L48 37.8 L51 36.2 L54 38.4 L57 37" stroke="${INK}" stroke-width="1.3"/>
<path d="M4 46 Q32 38 60 46 M4 52 Q32 45 60 52" stroke-width="0.9"/>
<path d="M30 58 V45 H35 V58 Z" fill="${INK}"/>`),

  // Cahokia: Monks Mound with a thatched temple on its top, and a palisade of pointed logs.
  mound_city: svg(`<path d="M6 46 L17 26 H47 L58 46 Z" fill="${GREEN}"/>
<path d="M17 26 L13 33 H51 L47 26" stroke-width="1.2"/>
<path d="M29 46 V26 M35 46 V26 M29 31 H35 M29 36 H35 M29 41 H35" stroke-width="1.2"/>
<path d="M23 26 V18 H41 V26 Z" fill="${BROWN}"/>
<path d="M20 18 L32 6 L44 18 Z" fill="${GOLD}"/>
<path d="M26 13 L24 18 M30 9 L28 18 M34 9 L36 18 M38 13 L40 18" stroke-width="0.9"/>
<path d="M30 26 V21 H34 V26 Z" fill="${INK}"/>
<path d="M2 60 V50 L4 47 L6 50 V60 M6 60 V50 L8 47 L10 50 V60 M10 60 V50 L12 47 L14 50 V60 M14 60 V50 L16 47 L18 50 V60 M18 60 V50 L20 47 L22 50 V60 M22 60 V50 L24 47 L26 50 V60 M38 60 V50 L40 47 L42 50 V60 M42 60 V50 L44 47 L46 50 V60 M46 60 V50 L48 47 L50 50 V60 M50 60 V50 L52 47 L54 50 V60 M54 60 V50 L56 47 L58 50 V60 M58 60 V50 L60 47 L62 50 V60" fill="${OCHRE}" stroke-width="1.2"/>
<path d="M26 60 V44 H38 V60" fill="${OCHRE}" stroke-width="1.2"/>
<path d="M26 44 L29 41 L32 44 L35 41 L38 44" fill="${OCHRE}" stroke-width="1.2"/>
<path d="M30 60 V51 H34 V60 Z" fill="${INK}"/>`),

  // A Mesoamerican stepped pyramid (Tenochtitlan, Chichen Itza, Tikal): white terraces with red
  // bands, a red stair and a shrine with a blue roof comb.
  step_pyramid: svg(`${hill(58, '#a3a35a')}
<path d="M6 58 L9 49 H55 L58 58 Z" fill="${WHITE}"/>
<path d="M10 49 L13 40 H51 L54 49 Z" fill="${WHITE}"/>
<path d="M14 40 L17 31 H47 L50 40 Z" fill="${WHITE}"/>
<path d="M18 31 L21 23 H43 L46 31 Z" fill="${WHITE}"/>
<path d="M8 55 H56 M12 46 H52 M16 37 H48 M20 28.6 H44" stroke="${RED}" stroke-width="1.8"/>
<path d="M27 58 L28 23 H36 L37 58 Z" fill="${RED}"/>
<path d="M27.3 52 H36.7 M27.5 46 H36.5 M27.6 40 H36.4 M27.8 34 H36.2 M27.9 28 H36.1" stroke-width="0.9"/>
<path d="M23 23 V13 H41 V23 Z" fill="${RED}"/>
<path d="M29 23 V17 H35 V23 Z" fill="${INK}"/>
<path d="M22 13 L25 4 H39 L42 13 Z" fill="${BLUE}"/>
<path d="M26 7 h3 M31 7 h2 M35 7 h3" stroke="${GOLD}" stroke-width="1.6"/>`),

  // An Andean city (Cusco, Tiwanaku, Chan Chan): fitted polygonal stone walls, a trapezoid door,
  // steep thatched roofs and the gilt sun of the sun temple.
  andean_city: svg(`${hill(58, '#a3a35a')}
<circle cx="32" cy="14" r="6.4" fill="${GILT}"/>
<path d="M32 4.4 V2 M32 23.6 V26 M22.4 14 H20 M41.6 14 H44 M25.2 7.2 L23.4 5.4 M38.8 7.2 L40.6 5.4 M25.2 20.8 L23.4 22.6 M38.8 20.8 L40.6 22.6" stroke="${GOLD}" stroke-width="1.8"/>
<path d="M6 38 L16 22 L26 38 Z M38 38 L48 22 L58 38 Z" fill="${GOLD}"/>
<path d="M12 33 L16 26 M16 33 L18 28 M20 33 L19 30 M44 33 L48 26 M48 33 L50 28 M52 33 L51 30" stroke-width="0.9"/>
<path d="M4 58 V38 H60 V58 Z" fill="${GREY}"/>
<path d="M4 44 L12 45 L19 43 L26 45 M38 44 L46 43 L53 45 L60 44 M4 51 L9 50 L16 52 L24 50 M40 50 L47 52 L54 50 L60 51 M12 38 L12 45 M19 43 L18 50 M9 50 L10 58 M16 52 L17 58 M46 38 L46 43 M53 45 L54 50 M47 52 L46 58 M54 50 L55 58" stroke-width="0.9"/>
<path d="M27 58 L28.4 44 H35.6 L37 58 Z" fill="${INK}"/>
<path d="M26 44 H38" stroke-width="2"/>`),

  // Moai of Rapa Nui on their ahu, with red topknots (pukao).
  moai: svg(`<path d="M2 60 H62 V63 H2 Z" fill="${BLUE}"/>
<path d="M3 60 V52 H61 V60 Z" fill="${GREY}"/>
<path d="M3 56 H61 M14 52 V56 M28 56 V60 M42 52 V56 M54 56 V60" stroke-width="0.9"/>
${[[13, 0.85], [32, 1], [51, 0.85]].map(([x, k]) => {
    const t = 52 - 38 * k;
    return `<path d="M${x - 5.6 * k} 52 V${t + 12 * k} Q${x - 6 * k} ${t + 3 * k} ${x - 4 * k} ${t} H${x + 4.4 * k} Q${x + 6 * k} ${t + 3 * k} ${x + 5.6 * k} ${t + 12 * k} V52 Z" fill="#7d7366"/>
<path d="M${x - 4.4 * k} ${t - 5 * k} H${x + 4.4 * k} V${t} H${x - 4.4 * k} Z" fill="${DARK_RED}" stroke-width="1.4"/>
<path d="M${x - 3.6 * k} ${t + 6 * k} H${x + 3.6 * k} M${x + 0.8 * k} ${t + 6 * k} L${x + 2.6 * k} ${t + 15 * k} H${x - 0.4 * k} M${x - 2 * k} ${t + 19 * k} H${x + 2.6 * k} M${x - 5.6 * k} ${t + 26 * k} Q${x} ${t + 24 * k} ${x + 5.6 * k} ${t + 26 * k}" stroke-width="1.2"/>`;
  }).join('\n')}`),

  // A king of Africa enthroned (Mansa Musa of Mali in the Catalan Atlas): gilt crown, gilt
  // sceptre and a nugget of gold held up.
  enthroned_king: svg(ruler({
    robe: BLUE,
    mantle: RED,
    skin: DARK_SKIN,
    hands: `<path d="M24.6 36 Q19 40 18 43" stroke-width="1.6"/>
<path d="M17 47 L19 8" stroke="${INK}" stroke-width="3.2"/><path d="M17 47 L19 8" stroke="${GOLD}" stroke-width="1.6"/>
<path d="M19 9 Q15.6 7 16.4 3.6 Q19 5 19 1.6 Q19.4 5 22 3.6 Q22.8 7 19 9 Z" fill="${GILT}" stroke-width="1.1"/>
<circle cx="18" cy="43" r="2" fill="${DARK_SKIN}" stroke-width="1.1"/>
<path d="M39.4 36 Q44 33 47 29" stroke-width="1.6"/>
<circle cx="47.6" cy="28.6" r="2" fill="${DARK_SKIN}" stroke-width="1.1"/>
<circle cx="49" cy="24" r="4" fill="${GILT}"/>
<path d="M47.4 22.6 q1 -1 2.4 -0.4" stroke="${WHITE}" stroke-width="1"/>`,
  })),

  // Prester John (the Christian king of Ethiopia on the late medieval maps): enthroned under a
  // blue canopy with gilt stars, holding a cross-staff and a book.
  prester_john: svg(ruler({
    robe: GREEN,
    mantle: WHITE,
    skin: DARK_SKIN,
    behind: `<path d="M10 46 V22 Q10 6 32 4 Q54 6 54 22 V46 Z" fill="${BLUE}"/>
<path d="M17 14 l1 1 M47 14 l1 1 M14 26 l1 1 M50 26 l1 1 M14 38 l1 1 M50 38 l1 1 M24 8.4 l1 1 M40 8.4 l1 1" stroke="${GOLD}" stroke-width="2.6"/>`,
    hands: `<path d="M24.6 36 Q20 40 19 43" stroke-width="1.6"/>
<path d="M18.4 50 V6 M14 12 H22.8" stroke="${INK}" stroke-width="3.4"/><path d="M18.4 50 V6 M14 12 H22.8" stroke="${GOLD}" stroke-width="1.8"/>
<circle cx="19" cy="43" r="2" fill="${DARK_SKIN}" stroke-width="1.1"/>
<path d="M39.4 36 L44 40" stroke-width="1.6"/>
<path d="M41 37 L48 35 L49 43 L42 45 Z" fill="${RED}" stroke-width="1.3"/>
<path d="M44.6 37.2 L45.4 43.8" stroke="${GOLD}" stroke-width="1"/>
<path d="M32 8.6 V4.6 M30.4 6.2 H33.6" stroke-width="1.3"/>`,
  })),

  // A Mongol horse archer: a dun horse at the gallop, a red coat, a fur hat and a drawn bow.
  mongol_rider: svg(`<path d="M2 58 Q32 54 62 58 V62 H2 Z" fill="${GREEN}"/>
<path d="M15 34 C9 36 6 42 6 49 C9 45 12 41 16 38" fill="${INK}"/>
<path d="M21 41 L15 55 H19 L25 43 Z M27 42 L25 57 H29 L31 42 Z M42 40 L48 54 H52 L46 39 Z M38 41 L41 57 H45 L43 41 Z" fill="${OCHRE}"/>
<path d="M14.4 55 H19.4 M24.6 57 H29.4 M47.6 54 H52.6 M40.6 57 H45.6" stroke-width="2.6"/>
<path d="M14 35 C14 29 20 28 26 29 L40 29 C43 25 45 21 48 18 L51 15 L53 17 L57 22 C58.4 24 57.4 26 55.4 26 L51.6 25.6 C50 29 49 33 48 37 C47.4 41 45 43 41 43 L22 43 C17 43 14 40 14 35 Z" fill="${OCHRE}"/>
<path d="M40 29 C43 25 45 21 48 18 L51 15 C49 20 47 25 46 30" fill="${INK}" stroke-width="1"/>
<circle cx="52.4" cy="20" r="0.9" fill="${INK}" stroke="none"/>
<path d="M22 31 H36 V37 H22 Z" fill="${RED}" stroke-width="1.3"/>
<path d="M30 37 L31 46 H35" stroke-width="2.6"/>
<path d="M26 31 L27 17 H35 L36 31 Z" fill="${RED}"/>
<path d="M27 25 H35" stroke="${GOLD}" stroke-width="1.4"/>
<circle cx="31" cy="13" r="3.6" fill="${SKIN}"/>
<path d="M27 12 Q31 2 35 12 Z" fill="${BROWN}"/>
<path d="M26.6 12 H35.4" stroke="${WHITE}" stroke-width="2.2"/>
<path d="M33 19 L42 15" stroke-width="1.6"/>
<path d="M42 4 Q50 14 42 26" stroke="${INK}" stroke-width="3.2"/><path d="M42 4 Q50 14 42 26" stroke="${GOLD}" stroke-width="1.6"/>
<path d="M42 4 L36 15 L42 26" stroke-width="0.8"/>
<path d="M34 15 H50 M48 13.4 L50 15 L48 16.6" stroke-width="1"/>
<path d="M8 32 V8" stroke-width="1.4"/>
<path d="M8 8 Q4 14 7 22 Q9 15 8 8 Z" fill="${WHITE}" stroke-width="1.1"/>`),

  // A camel of the caravans (Saharan gold, the Silk Road): a turbaned rider and a bale of goods.
  camel: svg(`<path d="M2 58 Q32 54 62 58 V62 H2 Z" fill="${OCHRE}"/>
<path d="M22 40 L19 56 H23 L26 41 Z M28 41 L27 57 H31 L32 41 Z M44 40 L47 56 H51 L48 39 Z M40 41 L41 57 H45 L44 41 Z" fill="#c99a5b"/>
<path d="M18.6 56 H23.4 M26.6 57 H31.4 M46.6 56 H51.4 M40.6 57 H45.4" stroke-width="2.4"/>
<path d="M52 34 C55 36 56 41 55 47 C54 42 53 39 50 37" fill="#c99a5b" stroke-width="1.2"/>
<path d="M18 38 C14 34 12 28 11 22 L6 21 C3.6 20.6 3 18 5 16.6 L11 14 C14 14 15.6 16 16 19 C17 24 18.6 28 22 30 C26 21 34 18 38 22 C41 18 46 19 48 24 C52 26 53 31 52 36 C51 40 47 43 42 43 H24 C21 43 19 41 18 38 Z" fill="#c99a5b"/>
<circle cx="9.6" cy="17.4" r="0.9" fill="${INK}" stroke="none"/>
<path d="M38 22 C40 28 44 30 48 30 V38 H40 C38 34 37 28 38 22 Z" fill="${RED}" stroke-width="1.3"/>
<path d="M40 25 L47 37 M42 30 L45 30" stroke="${GOLD}" stroke-width="1.2"/>
<path d="M26 26 L28 13 H35 L36 25 Z" fill="${BLUE}"/>
<path d="M30 25 L28 33 L33 33" stroke-width="2.4"/>
<circle cx="31.6" cy="9.6" r="3.4" fill="${DARK_SKIN}"/>
<path d="M27.6 8.4 Q31.6 2 35.6 8.4 Q31.6 6.6 27.6 8.4 Z" fill="${WHITE}" stroke-width="1.2"/>
<path d="M28 16 L19 18" stroke-width="1.6"/>
<path d="M19 18 L12 15" stroke-width="0.8"/>`),

  // The elephant of the bestiaries: a grey beast with a red castle (howdah) of armed men.
  elephant: svg(`${hill(58, '#a3a35a')}
<path d="M14 42 V57 H20 V44 Z M42 44 V57 H48 V42 Z M24 44 V58 H30 V44 Z M36 44 V58 H42 V44 Z" fill="#9a9aa3"/>
<path d="M14 57 H20 M24 58 H30 M36 58 H42 M42 57 H48" stroke-width="2.4"/>
<path d="M10 38 C10 30 16 27 26 27 H40 C46 27 49 29 51 33 C54 28 61 31 60 38 C59.6 44 58 48 59 54 C59.4 57 56 57.4 55.6 54.4 C55 49 55 45 52 43 C50 45 47 46 44 46 H20 C14 46 10 44 10 38 Z" fill="#9a9aa3"/>
<path d="M10 37 C7 38 6 42 6 46" stroke-width="1.6"/>
<path d="M44 32 C42 37 44 42 49 42 C51 38 50 33 47 31 Z" fill="#7f7f8a" stroke-width="1.4"/>
<path d="M53 42 Q55 46 52 48" stroke="${WHITE}" stroke-width="3.2"/><path d="M53 42 Q55 46 52 48" stroke-width="0.8"/>
<circle cx="53.6" cy="35" r="0.9" fill="${INK}" stroke="none"/>
<path d="M18 30 Q32 33 44 30 V27 H18 Z" fill="${GREEN}" stroke-width="1.3"/>
<path d="${wall(19, 43, 14, 28, 3)}" fill="${RED}"/>
${arch(24, 19, 3, 5)}${arch(37, 19, 3, 5)}
<path d="M30 11 h2 M30 11 L31 7 L32 11" stroke-width="1"/>
${pennant(31, 11, BLUE)}
<path d="M19 24 H43" stroke="${GOLD}" stroke-width="1.4"/>`),

  // A Viking longship: dragon prow, striped square sail and a row of painted shields.
  longship: svg(`${sea(50)}
<path d="M9 40 C11 47 17 50 24 50 H42 C49 50 54 47 56 40 Z" fill="${BROWN}"/>
<path d="M12 44 H53 M16 47.4 H48" stroke-width="0.9"/>
<path d="M56 40 C58 34 58 30 57 25 C56.6 22 58 19.4 61 20 L62.6 21.6 L60.4 22.6 L61.6 25 C60.4 25.4 59.6 26 59.6 28 C60 33 59 38 56 43 Z" fill="${GREEN}"/>
<circle cx="60.6" cy="20.8" r="0.7" fill="${INK}" stroke="none"/>
<path d="M9 40 C6 36 5 32 6 28 C7 25 10 25 10 28 C10 30 8 30 8.4 28.4" stroke-width="2.4"/>
<path d="M32 40 V6"/>
<path d="M14 9 H50 V33 Q32 37 14 33 Z" fill="${WHITE}"/>
<path d="M18.5 9 V33.9 M27.5 9 V35.6 M36.5 9 V35.6 M45.5 9 V33.9" stroke="${RED}" stroke-width="4.5" stroke-linecap="butt"/>
<path d="M14 9 H50 V33 Q32 37 14 33 Z"/>
<path d="M12 9 H52" stroke-width="2.4"/>
${[[15, RED], [21, GOLD], [27, BLUE], [33, RED], [39, GOLD], [45, BLUE], [51, RED]].map(([x, c]) => `<circle cx="${x}" cy="41.6" r="2.8" fill="${c}" stroke-width="1.2"/>`).join('')}`),

  // A cog of the Hanse: clinker hull, fore and aft castles, a square sail with a red cross.
  cog: svg(`${sea(50)}
<path d="M5 36 H59 Q56 50 32 50 Q8 50 5 36 Z" fill="${BROWN}"/>
<path d="M7 41 H57 M10 45.6 H54" stroke-width="0.9"/>
<path d="${wall(4, 16, 31, 37, 2.4)}" fill="${RED}" stroke-width="1.4"/>
<path d="${wall(48, 60, 31, 37, 2.4)}" fill="${RED}" stroke-width="1.4"/>
<path d="M32 36 V3"/>
<path d="M19 9 H45 V31 Q32 33 19 31 Z" fill="${WHITE}"/>
<path d="M32 9 V32.4 M19 19.6 H45" stroke="${RED}" stroke-width="4.4" stroke-linecap="butt"/>
<path d="M19 9 H45 V31 Q32 33 19 31 Z"/>
<path d="M17 9 H47" stroke-width="2.4"/>
<path d="M32 3 L42 5 L32 7 Z" fill="${GILT}" stroke-width="1.2"/>`),

  // A dhow of the Indian Ocean: a great lateen sail on a raked yard and a sewn hull.
  dhow: svg(`${sea(50)}
<path d="M4 37 L58 35 Q55 49 40 50 H20 Q9 49 4 37 Z" fill="${BROWN}"/>
<path d="M8 42 H55 M13 46.4 H50" stroke-width="0.9"/>
<path d="M58 35 L62 29" stroke-width="2"/>
<path d="M30 37 L33 10"/>
<path d="M8 32 L52 2 Q50 22 36 36 Q22 33 8 32 Z" fill="${WHITE}"/>
<path d="M18 30 L44 7.6 M27 33 L49 6 M38 34.4 L51 12" stroke="${OCHRE}" stroke-width="1"/>
<path d="M8 32 L52 2 Q50 22 36 36 Q22 33 8 32 Z"/>
<path d="M5 34 L54 0.6" stroke-width="2.4"/>
<path d="M52 2 L59 3.6 L53 6" fill="${RED}" stroke-width="1.1"/>`),

  // A Chinese junk (Song to Ming): the same drawing as the treasure ship.
  junk: JUNK,

  // Zheng He's treasure ships (1405-1433); placed larger than a common junk.
  junk_treasure: JUNK,

  // A Polynesian voyaging canoe: twin hulls joined by a deck, and a crab-claw sail.
  outrigger: svg(`${sea(50)}
<path d="M4 41 Q32 47 60 41 L58 46 Q32 51 6 46 Z" fill="${BROWN}"/>
<path d="M10 37 Q32 42 54 37 L53 40 Q32 45 11 40 Z" fill="${DARK_RED}" stroke-width="1.4"/>
<path d="M14 41 V38 M24 42.6 V40 M40 42.6 V40 M50 41 V38" stroke-width="1.6"/>
<path d="M4 41 L1 36 M60 41 L63 36" stroke-width="2"/>
<path d="M32 40 L20 6 Q30 14 46 6 Z" fill="${OCHRE}"/>
<path d="M32 40 L26 12 M32 40 L32 11.4 M32 40 L39 10" stroke="${BROWN}" stroke-width="0.9"/>
<path d="M32 40 L20 6 Q30 14 46 6 Z"/>
<path d="M32 40 L19 4 M32 40 L47 4" stroke-width="2.2"/>
<path d="M20 26 Q22 24 24 26" stroke="${RED}" stroke-width="1.6"/>`),

  // A sea monster: a green scaled serpent in coils with red fins, a gilt eye and a forked tongue.
  sea_monster: svg(`<g transform="translate(1.6 0) scale(0.97 1)">
<path d="M14 34 C17 20 27 18 30 30 C32 40 38 42 41 32 C43 24 51 22 54 32 C55 37 58 39 62 36" stroke="${INK}" stroke-width="10"/>
<path d="M14 34 C17 20 27 18 30 30 C32 40 38 42 41 32 C43 24 51 22 54 32 C55 37 58 39 62 36" stroke="${GREEN}" stroke-width="6.8"/>
<path d="M17 27 C19 23 23 22 26 24 M44 27 C46 25 50 25 52 28" stroke="${PALE_GREEN}" stroke-width="1.6"/>
<path d="M18 21 L19 15 L22 20 L24 14 L26 20 L29 17 L28.6 23 M42 23 L43 17 L46 22 L48 16 L50 22 L53 20 L52.6 26" fill="${RED}" stroke-width="1.3"/>
<path d="M61 34 L64 30 L62 37 L64 41 L60 38 Z" fill="${RED}" stroke-width="1.2"/>
<path d="M16 30 L10 22 L3 22 L1 25 L7 27 L2 30 L8 33 L15 37 Z" fill="${GREEN}"/>
<path d="M10 22 L12 17 L14 23" fill="${RED}" stroke-width="1.2"/>
<circle cx="9.4" cy="24.6" r="1.6" fill="${GILT}" stroke-width="0.9"/>
<path d="M2 28 Q-0.6 28 0.2 30 M2 28 Q-0.6 27 0 25.6" stroke="${RED}" stroke-width="1.2"/>
<path d="M4 25.4 L5 27 M6 25.6 L7 27.2" stroke="${WHITE}" stroke-width="1"/>
</g>
${sea(40)}`),

  // A wind head in a red and gilt roundel: curly hair, cheeks puffed out, blowing three blasts.
  wind_head: svg(`<path d="M37 26 Q45 22 51 25 T62 22 M40 32 Q48 30 54 33 T63 32 M37 38 Q45 41 51 38 T62 42" stroke="${INK}" stroke-width="3.6"/>
<path d="M37 26 Q45 22 51 25 T62 22 M40 32 Q48 30 54 33 T63 32 M37 38 Q45 41 51 38 T62 42" stroke="${PALE_BLUE}" stroke-width="2"/>
<circle cx="22" cy="32" r="19" fill="${RED}"/>
<circle cx="22" cy="32" r="15.4" fill="${GILT}" stroke-width="1.2"/>
<path d="M12 30 Q9 37 13 42 Q17 47 22 47 Q27 47 31 42 Q35 37 32 30 Q31 20 22 19.6 Q13 20 12 30 Z" fill="${SKIN}"/>
<path d="M11.6 29 Q8.6 26 11 22.6 Q10.6 18 15 17.4 Q17 13.6 22 14.6 Q27 13.6 29 17.4 Q33.4 18 33 22.6 Q35.4 26 32.4 29 Q31 24 27 23.4 Q22 25.6 17 23.4 Q13 24 11.6 29 Z" fill="${BROWN}" stroke-width="1.3"/>
<path d="M14 21 q1.6 -1.6 3 0 M20 18.6 q1.6 -1.6 3 0 M26.4 19.6 q1.6 -1.6 3 0" stroke="${GOLD}" stroke-width="1"/>
<path d="M15 28.4 Q17 27 19 28.4 M25 28.4 Q27 27 29 28.4" stroke-width="1.3"/>
<path d="M15.6 30.6 h2.4 M26 30.6 h2.4" stroke-width="1.5"/>
<path d="M22 30 L20.6 35.6 H23" stroke-width="1.1"/>
<path d="M13.4 36 Q15 40.4 19 40.6 M30.6 36 Q29 40.4 25 40.6" stroke="#a0603e" stroke-width="1.1"/>
<ellipse cx="22" cy="40.4" rx="2" ry="1.6" fill="${DARK_RED}" stroke-width="1.1"/>
<path d="M24.6 40.4 H35" stroke="${PALE_BLUE}" stroke-width="1.8"/>`),
};

/** The sea pattern: the regular rows of curling wave lines of the Catalan Atlas on a green-blue sea. */
export const SEA = (() => {
  let rows = '';
  for (let y = 4; y < 64; y += 8) {
    const shift = ((y - 4) / 8) % 2 ? 8 : 0;
    let d = `M${-16 + shift} ${y}`;
    for (let x = -16 + shift; x < 80; x += 16) d += ' q4 -3 8 0 t8 0';
    rows += `<path d="${d}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#86b0a5" stroke-width="1.1" stroke-linecap="round">
<rect width="64" height="64" fill="${SEA_GREEN}" stroke="none"/>
${rows}
</svg>`;
})();
