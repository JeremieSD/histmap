// Pictorial motifs (era-styles spec 5.2): the small, bright pictograms of the 1940s pictorial maps
// ("La Carta del Atlantico", MacDonald Gill). Flat poster colours, a firm dark outline, a lighter
// tone on the lit (top left) side, and a small patch of ground or water under each picture.

const INK = '#1d2433';
const RED = '#c0352b';
const DARK_RED = '#8c2219';
const CREAM = '#fdf6e3';
const YELLOW = '#f2c14e';
const ORANGE = '#e98a3b';
const GREEN = '#5e9c4a';
const DARK_GREEN = '#3b6e35';
const BLUE = '#2f5d8a';
const SKY = '#9ccbe4';
const BROWN = '#8a5a32';
const TAN = '#d9a86c';
const GREY = '#9aa3ab';
const STEEL = '#5d6670';
const WHITE = '#ffffff';
const WATER = '#5f97c2';

/** `print`: a light lithographic grain, so the flat colours look printed on paper. */
const GRAIN = `<defs><filter id="print" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.5"/><feComposite in="SourceGraphic" operator="arithmetic" k1="0.25" k2="0.88" k3="0" k4="0"/></filter></defs>`;

/** An SVG document on a `size`×`size` view box with the ink outline defaults. */
const svg = (body, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
${GRAIN}
<g filter="url(#print)">
${body}
</g>
</svg>`;

/** A flat oval of ground (grass or sand) under a land picture, centred on x = 32 at height `y`. */
const ground = (y, colour = '#b8cf8a', rx = 26) => `<path d="M${32 - rx} ${y + 1} Q${32 - rx} ${y - 3.5} ${32 - rx * 0.55} ${y - 3.6} Q${32 - rx * 0.2} ${y - 5} ${32 + rx * 0.2} ${y - 4} Q${32 + rx * 0.7} ${y - 4.6} ${32 + rx} ${y - 0.5} Q${32 + rx * 0.9} ${y + 3.6} ${32 + rx * 0.3} ${y + 3.4} Q${32 - rx * 0.3} ${y + 4.6} ${32 - rx * 0.8} ${y + 3.6} Q${32 - rx - 1} ${y + 3} ${32 - rx} ${y + 1} Z" fill="${colour}" stroke-width="1.1"/>
<path d="M${32 - rx * 0.8} ${y + 1.5} l-1 -2.6 m1 2.6 l0.4 -3 m-0.4 3 l1.6 -2.4 M${32 + rx * 0.75} ${y + 1} l-1 -2.6 m1 2.6 l0.4 -3 m-0.4 3 l1.6 -2.4" stroke-width="0.8"/>`;
/** A short band of sea with white wave crests under a ship at height `y`. */
const waves = (y) => `<path d="M3 ${y} Q32 ${y - 4} 61 ${y} Q32 ${y + 6} 3 ${y} Z" fill="${WATER}" stroke-width="1.1"/>
<path d="M10 ${y + 0.5} q3 -2 6 0 t6 0 M30 ${y - 0.5} q3 -2 6 0 t6 0 M46 ${y + 0.8} q3 -2 6 0" stroke="${WHITE}" stroke-width="1.3"/>`;
/** A deciduous tree crown (three bumps) at (x, y) with radius `r`. */
const crown = (x, y, r, colour = GREEN) => `<path d="M${x - r} ${y + r * 0.4} a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.3} -${r * 1.1} a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 1.4} 0 a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.3} ${r * 1.1} a${r} ${r * 0.5} 0 0 1 -${r * 2} 0 Z" fill="${colour}"/>`;

/** A canal cut through sand banks with a steamer in it (Suez, Panama). */
const CANAL = svg(`<path d="M2 34 L20 22 H62 V36 L44 48 H2 Z" fill="${TAN}"/>
<path d="M2 41 L22 28 H62 V31 L42 44 H2 Z" fill="${WATER}"/>
<path d="M2 41 L22 28 H62 M2 44 H42 L62 31" stroke-width="1.2"/>
<path d="M8 41 q3 -1.6 6 0 M44 31 q3 -1.6 6 0" stroke="${WHITE}" stroke-width="1.1"/>
<path d="M20 38 L46 32 L44 35.6 L22 40.4 Z" fill="${INK}"/>
<path d="M26 36.4 L40 33.2 V30.6 L26 33.8 Z" fill="${CREAM}" stroke-width="1.1"/>
<rect x="31" y="25.6" width="3.4" height="6" fill="${RED}" stroke-width="1.1"/>
<path d="M31 27.2 h3.4" stroke-width="1.6"/>
<path d="M33 24 q-2 -4 2 -6 q4 -2 3 -6" stroke="${GREY}" stroke-width="2"/>
<path d="M50 22 V12 M50 12 L56 14.5 L50 17" fill="${RED}" stroke-width="1.2"/>
<path d="M8 32 L14 28 M12 32 l-1 -6 M56 46 l2 -6" stroke="${DARK_GREEN}" stroke-width="1.4"/>
<path d="M9.5 26 q1.6 -3 4 -2 M9.5 26 q-2.6 -2 -4.6 0 M57.5 39.5 q1.6 -3 4 -2 M57.5 39.5 q-2.6 -2 -4.6 0" stroke="${DARK_GREEN}" stroke-width="1.6"/>`);

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  // An ocean liner (Cunard, Normandie): black hull, red boot-topping, white decks, three funnels.
  steamship: svg(`${waves(50)}
<path d="M3 34 H61 L55 49 H9 Z" fill="${INK}"/>
<path d="M7 45 H57 L55 49 H9 Z" fill="${RED}"/>
<path d="M3 34 L1 30 H6 L8 34 M61 34 L63 30 H58 L56 34" fill="${INK}" stroke-width="1.2"/>
<path d="M10 28 H54 V34 H10 Z" fill="${CREAM}"/>
<path d="M16 23 H48 V28 H16 Z" fill="${CREAM}"/>
<path d="M14 31 h2 M20 31 h2 M26 31 h2 M32 31 h2 M38 31 h2 M44 31 h2 M50 31 h2 M20 25.6 h2 M26 25.6 h2 M32 25.6 h2 M38 25.6 h2 M44 25.6 h2" stroke-width="1.8"/>
<path d="M19 23 L20 10 H27 L27.6 23 Z M29.6 23 L30.4 10 H37.4 L37.8 23 Z M40 23 L40.6 10 H47.6 L48 23 Z" fill="${RED}"/>
<path d="M20 10 H27 L26.8 14 H19.7 Z M30.4 10 H37.4 L37.3 14 H30.2 Z M40.6 10 H47.6 L47.5 14 H40.5 Z" fill="${INK}"/>
<path d="M24 8 q-3 -3 1 -5 M34 8 q-3 -3 1 -5" stroke="${GREY}" stroke-width="2.2"/>
<path d="M12 40 H52" stroke="${CREAM}" stroke-width="1"/>`),

  // A 1930s twin-engine airliner seen from above, with a dashed route line behind it.
  plane: svg(`<path d="M2 50 Q14 46 22 38" stroke="${RED}" stroke-width="1.6" stroke-dasharray="3 3"/>
<path d="M14 36 L50 22 Q58 19 60 22 Q59 25 52 27 L18 40 Z" fill="${GREY}"/>
<path d="M26 18 L34 16 L44 34 L36 37 Z" fill="${YELLOW}"/>
<path d="M28.6 17.4 L34 16 L36 19.6 L30.6 21.4 Z M40 26.6 L44 34 L36 37 L33.6 32.4 Z" fill="${RED}"/>
<path d="M14 36 L10 30 L14.6 29 L19 34 Z M14 36 L13 43 L17.6 42 L19 38.6 Z" fill="${RED}"/>
<path d="M28.4 22.4 l6 -2.4 M33.4 31.6 l6 -2.4" stroke-width="3" stroke="${INK}"/>
<path d="M36 20.6 l-1.4 -4 M41.4 30.4 l-1.4 -4" stroke="${INK}" stroke-width="1.2"/>
<path d="M54 21 Q57.6 20.6 58 22.2 Q56.6 23.4 54 23.8 Z" fill="${SKY}" stroke-width="1"/>
<path d="M22 34 l22 -8.6" stroke="${CREAM}" stroke-width="1"/>`),

  // An oil derrick: steel lattice tower, a pump house and a storage tank.
  oil_derrick: svg(`${ground(56, '#d8c08a')}
<path d="M18 55 L28 8 H34 L44 55" fill="none" stroke-width="2"/>
<path d="M28 8 H34 M26.4 16 H35.6 M24.6 25 H37.4 M22.6 35 H39.4 M20.4 45 H41.6 M28 8 L35.6 16 M34 8 L26.4 16 M26.4 16 L37.4 25 M35.6 16 L24.6 25 M24.6 25 L39.4 35 M37.4 25 L22.6 35 M22.6 35 L41.6 45 M39.4 35 L20.4 45" stroke-width="1.1"/>
<path d="M27 8 L31 3 L35 8 Z" fill="${RED}" stroke-width="1.2"/>
<path d="M4 54 V44 L9 40 L14 44 V54 Z" fill="${RED}" stroke-width="1.3"/>
<rect x="7" y="47" width="4" height="7" fill="${INK}" stroke="none"/>
<path d="M46 54 V42 Q53 39 60 42 V54 Z" fill="${GREY}" stroke-width="1.3"/>
<path d="M46 42 Q53 45 60 42 M46 48 Q53 51 60 48" stroke-width="1"/>
<path d="M14 50 H20 M42 50 H46" stroke-width="1.4"/>
<path d="M31 3 q-6 -1 -9 3 q-4 3 -10 1" stroke="${INK}" stroke-width="2.4" stroke-opacity="0.7"/>`),

  // A steam express: black boiler, red wheels and buffer beam, a tender, smoke, on a track.
  railway: svg(`<path d="M2 49 H62" stroke-width="1.4"/>
<path d="M4 52 v-3 M10 52 v-3 M16 52 v-3 M22 52 v-3 M28 52 v-3 M34 52 v-3 M40 52 v-3 M46 52 v-3 M52 52 v-3 M58 52 v-3" stroke="${BROWN}" stroke-width="2"/>
<path d="M4 30 H20 V42 H4 Z" fill="${GREEN}"/>
<path d="M6 30 V27 H18 V30" fill="${INK}" stroke-width="1.2"/>
<path d="M22 24 H33 V42 H22 Z" fill="${GREEN}"/>
<path d="M21 22 H34 V25 H21 Z" fill="${INK}" stroke-width="1.2"/>
<rect x="25" y="27.4" width="5" height="5" fill="${YELLOW}" stroke-width="1.2"/>
<path d="M33 28 H54 Q58 28 58 32.5 V40 H33 Z" fill="${INK}"/>
<path d="M33 30.6 H57" stroke="${YELLOW}" stroke-width="1"/>
<path d="M41 28 V21 H46 V28 Z M50 28 V18 H55 L54 28 Z" fill="${INK}"/>
<path d="M49 18 H56" stroke-width="2.4"/>
<path d="M57 40 H62 L60 44 H55 Z" fill="${RED}" stroke-width="1.2"/>
<path d="M4 42 H58 V44 H4 Z" fill="${INK}" stroke-width="1"/>
<circle cx="9" cy="45.5" r="3.2" fill="${RED}"/><circle cx="16" cy="45.5" r="3.2" fill="${RED}"/>
<circle cx="27" cy="43.4" r="5.4" fill="${RED}"/><circle cx="39" cy="43.4" r="5.4" fill="${RED}"/><circle cx="51" cy="45.5" r="3.2" fill="${RED}"/>
<path d="M27 43.4 H39" stroke-width="1.8"/>
<circle cx="27" cy="43.4" r="1.2" fill="${INK}"/><circle cx="39" cy="43.4" r="1.2" fill="${INK}"/>
<path d="M52 16 q-4 -6 4 -8 q7 -2 4 -7 M46 12 q-6 -4 -12 -2" stroke="${GREY}" stroke-width="3.2"/>`),

  // A 1930s saloon car (Detroit): upright grille, long bonnet, flowing black wings, spare wheel.
  car: svg(`${ground(54, '#c9c2b0', 28)}
<path d="M6 41 V33 Q7 25 16 25 H29 Q33 25 35.5 30 L37 33 H55 Q59 33 59 36 V41 Z" fill="${RED}"/>
<path d="M12 32.4 V28.6 Q12 27.6 14 27.6 H21 V32.4 Z M24 32.4 V27.6 H29 Q31 27.6 32 29.4 L33.4 32.4 Z" fill="${SKY}" stroke-width="1.3"/>
<path d="M37 33 L36 29.6" stroke-width="1.3"/>
<path d="M58 33 V42 H62 V33 Z" fill="${GREY}" stroke-width="1.2"/>
<path d="M59.4 35 V40 M60.8 35 V40" stroke-width="0.7"/>
<circle cx="4.6" cy="36" r="4" fill="${INK}"/><circle cx="4.6" cy="36" r="1.6" fill="${CREAM}" stroke-width="0.8"/>
<path d="M4 46 Q6 36 15 36 Q24 36 26 44 H40 Q42 36 50 36 Q58 36 60 46 Z" fill="${INK}"/>
<circle cx="15" cy="46" r="5.6" fill="${INK}"/><circle cx="50" cy="46" r="5.6" fill="${INK}"/>
<circle cx="15" cy="46" r="2.8" fill="${CREAM}" stroke-width="1.1"/><circle cx="50" cy="46" r="2.8" fill="${CREAM}" stroke-width="1.1"/>
<circle cx="56" cy="36.4" r="1.8" fill="${YELLOW}" stroke-width="1"/>
<path d="M9 35 H36" stroke="${CREAM}" stroke-width="0.9"/>`),

  // An Art Deco skyscraper (Empire State, Chrysler) between two smaller blocks.
  skyscraper: svg(`${ground(58, '#c9c2b0', 28)}
<path d="M23 57 V22 H26 V16 H28 V11 H30 L32 2 L34 11 H36 V16 H38 V22 H41 V57 Z" fill="${CREAM}"/>
<path d="M33.5 57 V22 H38 V22 H41 V57 Z M34 11 H36 V16 H38 V22 H33.5 Z" fill="#d9cdb0" stroke="none"/>
<path d="M26.4 26 V54 M29.8 26 V54 M33.2 26 V54 M36.6 26 V54 M30.2 18 V21 M33.8 18 V21" stroke="${BLUE}" stroke-width="1.5"/>
<path d="M23 57 V22 H26 V16 H28 V11 H30 L32 2 L34 11 H36 V16 H38 V22 H41 V57" fill="none"/>
<path d="M6 57 V34 H20 V57 Z" fill="${ORANGE}"/>
<path d="M9 38 h3 M15 38 h2 M9 43 h3 M15 43 h2 M9 48 h3 M15 48 h2" stroke="${INK}" stroke-width="1.6"/>
<path d="M44 57 V28 L51 25 L58 28 V57 Z" fill="${SKY}"/>
<path d="M47 32 V54 M51 31 V54 M55 32 V54" stroke="${BLUE}" stroke-width="1.4"/>
<path d="M2 57 H62" stroke-width="1.4"/>`),

  // A works: sawtooth north-light roofs, brick walls, two tall chimneys with dark smoke.
  factory: svg(`${ground(56, '#c9c2b0', 28)}
<path d="M10 55 V12 H15 V55 M47 55 V18 H52 V55" fill="${RED}"/>
<path d="M10 16 H15 M10 20 H15 M47 22 H52 M47 26 H52" stroke="${CREAM}" stroke-width="1.2"/>
<path d="M4 55 V36 L14 28 V36 L24 28 V36 L34 28 V36 L44 28 V36 L54 28 V36 L60 32 V55 Z" fill="${RED}"/>
<path d="M14 28 V36 M24 28 V36 M34 28 V36 M44 28 V36 M54 28 V36" stroke-width="1.2"/>
<path d="M14 29.4 L5 36.6 M24 29.4 L15 36.6 M34 29.4 L25 36.6 M44 29.4 L35 36.6 M54 29.4 L45 36.6" stroke="${SKY}" stroke-width="1.6"/>
<path d="M4 36 H60" stroke-width="1.4"/>
<path d="M8 40 h6 v6 h-6 z M18 40 h6 v6 h-6 z M28 40 h6 v6 h-6 z M38 40 h6 v6 h-6 z M48 40 h6 v6 h-6 z" fill="${YELLOW}" stroke-width="1.1"/>
<path d="M28 55 V49 H34 V55" fill="${INK}" stroke-width="1.1"/>
<path d="M12.5 12 q-2 -5 4 -6 q6 -1 9 -4 M49.5 18 q-3 -5 3 -7 q5 -2 9 -1" stroke="${INK}" stroke-width="3.6" stroke-opacity="0.75"/>`),

  // A Hereford steer: red-brown body, white face, belly and tail tip.
  cattle: svg(`${ground(53)}
<path d="M12 40 V51 M18 41 V51 M40 41 V51 M46 40 V51" stroke-width="3.6"/>
<path d="M12 40 V51 M18 41 V51 M40 41 V51 M46 40 V51" stroke="${BROWN}" stroke-width="1.6"/>
<path d="M8 30 Q9 23 18 23 H40 Q47 22 50 26 Q52 32 50 38 Q48 42 44 42 H14 Q8 41 8 30 Z" fill="${BROWN}"/>
<path d="M48 25 Q53 23 58 26 Q61 30 60 36 Q59 40 55 40 Q51 40 50 36 Q48 31 48 25 Z" fill="${CREAM}"/>
<path d="M55 40 Q51 40 50 36 Q53 37 58.6 37.6 Q58 40 55 40 Z" fill="#e7b8a8" stroke-width="1"/>
<path d="M49 26 Q44 24 43 27 Q46 28 49 28 Z" fill="${BROWN}" stroke-width="1.1"/>
<path d="M52 24 Q50 19 46 19 M56 24.4 Q59 20 62 21" stroke="${CREAM}" stroke-width="2.4"/>
<path d="M52 24 Q50 19 46 19 M56 24.4 Q59 20 62 21" stroke-width="0.7"/>
<circle cx="53" cy="29.6" r="1" fill="${INK}"/><circle cx="58" cy="29.6" r="1" fill="${INK}"/>
<path d="M16 42 Q28 38 42 42 Z" fill="${CREAM}" stroke-width="1.1"/>
<path d="M8 30 Q4 35 5 44" stroke-width="1.4"/>
<path d="M5 44 l-1.4 3 l3 -0.4 Z" fill="${CREAM}" stroke-width="1"/>`),

  // A merino sheep: a scalloped white fleece, black face and legs.
  sheep: svg(`${ground(53)}
<path d="M17 42 V51 M23 43 V51 M37 43 V51 M43 42 V51" stroke-width="2.6"/>
<path d="M10 34 a5 5 0 0 1 5 -9 a6 6 0 0 1 10 -4 a6 6 0 0 1 11 0 a6 6 0 0 1 10 4 a5 5 0 0 1 3 9 a5 5 0 0 1 -5 8 a6 6 0 0 1 -10 2 a6 6 0 0 1 -12 0 a6 6 0 0 1 -10 -2 a5 5 0 0 1 -2 -8 Z" fill="${CREAM}"/>
<path d="M20 30 q2 -2 4 0 M30 27 q2 -2 4 0 M38 32 q2 -2 4 0 M25 36 q2 -2 4 0" stroke-width="1"/>
<path d="M47 27 Q53 23 57 27 Q60 31 57 35 Q53 37 50 34 Z" fill="${INK}"/>
<path d="M50 27 l-3 -3" stroke-width="2.4"/>
<circle cx="54.6" cy="29" r="1" fill="${WHITE}" stroke="none"/>`),

  // A wheat sheaf tied with a red band, ears fanned out at the top.
  wheat: svg(`${ground(56, '#e6cf86')}
<path d="M24 55 L29 36 M28 55 L30.6 36 M32 55 V36 M36 55 L33.4 36 M40 55 L35 36" stroke="${ORANGE}" stroke-width="2.6"/>
<path d="M24 55 L29 36 M40 55 L35 36" stroke-width="1.2"/>
<path d="M29 36 L18 14 M30.6 36 L25 10 M32 36 V8 M33.4 36 L39 10 M35 36 L46 14 M30 36 L13 22 M34 36 L51 22" stroke="${ORANGE}" stroke-width="1.6"/>
${[[18, 14, -26], [25, 10, -13], [32, 8, 0], [39, 10, 13], [46, 14, 26], [13, 22, -50], [51, 22, 50]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="6.4" transform="rotate(${a} ${x} ${y})" fill="${YELLOW}" stroke-width="1.2"/>
<path d="M${x} ${y - 4} v8" transform="rotate(${a} ${x} ${y})" stroke-width="0.8"/>`).join('\n')}
<path d="M26 39 Q32 42 38 39 L38.4 43 Q32 46 25.6 43 Z" fill="${RED}" stroke-width="1.3"/>`),

  // Coffee: a bush with red cherries and a jute sack of beans.
  coffee: svg(`${ground(57)}
<path d="M18 56 V36" stroke="${BROWN}" stroke-width="3"/>
${crown(18, 26, 15, DARK_GREEN)}
<path d="M8 22 q4 -3 8 0 M20 18 q4 -3 8 0 M12 30 q4 -3 8 0" stroke="${GREEN}" stroke-width="1.6"/>
${[[10, 27], [14, 33], [22, 24], [26, 31], [17, 18], [8, 34], [28, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${RED}" stroke-width="1"/>`).join('')}
<path d="M34 56 Q31 42 37 30 L41 33 L45 29 L50 33 L55 30 Q61 42 58 56 Z" fill="${TAN}"/>
<path d="M37 30 Q46 36 55 30" stroke-width="1.2"/>
<path d="M40 41 h12 M40 45 h12 M41 49 h10" stroke="${BROWN}" stroke-width="1.6"/>
<ellipse cx="38" cy="31" rx="2" ry="1.4" fill="${BROWN}" stroke-width="0.8"/><ellipse cx="44" cy="30" rx="2" ry="1.4" fill="${BROWN}" stroke-width="0.8"/><ellipse cx="51" cy="31" rx="2" ry="1.4" fill="${BROWN}" stroke-width="0.8"/>`),

  // A tapped rubber tree: a spiral cut in the bark and white latex running into a cup.
  rubber: svg(`${ground(58)}
<path d="M26 57 Q28 38 27 20 H37 Q36 38 38 57 Z" fill="${BROWN}"/>
${crown(32, 14, 18, DARK_GREEN)}
<path d="M18 10 q5 -3 10 0 M34 6 q5 -3 10 0 M24 16 q4 -3 8 0" stroke="${GREEN}" stroke-width="1.8"/>
<path d="M27.6 30 L36.6 35 M27.6 36 L36.8 41" stroke="${CREAM}" stroke-width="1.6"/>
<path d="M36.8 41 Q38 44 38 46" stroke="${WHITE}" stroke-width="1.6"/>
<path d="M36 46 H44 L43 52 H37 Z" fill="${CREAM}" stroke-width="1.2"/>
<path d="M37.4 47.6 H42.6" stroke="${WHITE}" stroke-width="1.4"/>
<path d="M10 57 V42 M10 42 q-4 -2 -6 0 M10 42 q4 -2 6 0 M50 57 V44 M50 44 q-4 -2 -6 0 M50 44 q4 -2 6 0" stroke="${DARK_GREEN}" stroke-width="1.8"/>`),

  // A tea garden: rows of clipped bushes on a hill and a tea chest.
  tea: svg(`<path d="M2 56 Q18 26 40 30 Q54 32 62 44 V58 H2 Z" fill="#b8cf8a" stroke-width="1.3"/>
<path d="M8 50 a5 4 0 0 1 10 0 Z M18 46 a5 4 0 0 1 10 0 Z M28 43 a5 4 0 0 1 10 0 Z M14 40 a5 4 0 0 1 10 0 Z M24 36 a5 4 0 0 1 10 0 Z M34 37 a5 4 0 0 1 10 0 Z M44 41 a5 4 0 0 1 10 0 Z M20 32 a4 3 0 0 1 8 0 Z M30 30 a4 3 0 0 1 8 0 Z" fill="${DARK_GREEN}" stroke-width="1.2"/>
<path d="M36 46 H58 V60 H36 Z" fill="${TAN}"/>
<path d="M36 46 L40 42 H62 L58 46 M58 60 L62 56 V42" fill="#c08d52"/>
<path d="M40 50 H54 V56 H40 Z" fill="${RED}" stroke-width="1.1"/>
<path d="M44 53 H50" stroke="${CREAM}" stroke-width="1.4"/>
<path d="M10 30 V18 M10 18 q-4 -2 -6 1 M10 18 q4 -2 6 1 M10 18 q-1 -4 -4 -5 M10 18 q1 -4 4 -5" stroke="${DARK_GREEN}" stroke-width="1.6"/>`),

  // Cotton: an open boll plant and a pressed bale with iron bands.
  cotton: svg(`${ground(57)}
<path d="M16 56 V22 M16 40 L8 32 M16 34 L24 26 M16 46 L24 40" stroke="${BROWN}" stroke-width="2"/>
${[[16, 18], [8, 29], [24, 23], [25, 37]].map(([x, y]) => `<path d="M${x - 3} ${y + 3} l-1.4 2.4 M${x + 3} ${y + 3} l1.4 2.4" stroke="${BROWN}" stroke-width="1.6"/>
<path d="M${x - 5} ${y} a3 3 0 0 1 3 -4 a3 3 0 0 1 4 0 a3 3 0 0 1 3 4 a3 3 0 0 1 -2 4 a3 3 0 0 1 -6 0 a3 3 0 0 1 -2 -4 Z" fill="${WHITE}" stroke-width="1.1"/>`).join('')}
<path d="M32 56 V30 Q32 27 35 27 H55 Q58 27 58 30 V56 Z" fill="${CREAM}"/>
<path d="M32 34 H58 M32 42 H58 M32 50 H58" stroke="${STEEL}" stroke-width="2"/>
<path d="M38 30 q2 2 0 3 M48 37 q2 2 0 3 M42 45 q2 2 0 3" stroke="${GREY}" stroke-width="1"/>`),

  // A mine: a headframe with its winding wheel and a tub of ore (gold, diamonds, copper).
  mine: svg(`${ground(57, '#d8c08a')}
<path d="M14 56 L24 12 L34 56 M24 12 L44 56" stroke-width="2.4"/>
<path d="M14 56 L24 12 L34 56 M24 12 L44 56" stroke="${RED}" stroke-width="1"/>
<path d="M18 38 H30.8 M21 25 H27.4 M27 25 L38 44" stroke-width="1.3"/>
<circle cx="24" cy="12" r="6" fill="${CREAM}" stroke-width="1.6"/>
<path d="M18 12 H30 M24 6 V18 M19.8 7.8 L28.2 16.2 M28.2 7.8 L19.8 16.2" stroke-width="0.9"/>
<path d="M24 12 V36" stroke-width="1"/>
<path d="M4 51 H24 M42 51 H62" stroke="${STEEL}" stroke-width="1.6"/>
<path d="M42 42 H60 L58 51 H44 Z" fill="${STEEL}"/>
<circle cx="47" cy="40" r="3" fill="${YELLOW}" stroke-width="1.1"/><circle cx="53" cy="39" r="3.4" fill="${YELLOW}" stroke-width="1.1"/><circle cx="50" cy="35.6" r="2.6" fill="${YELLOW}" stroke-width="1.1"/>
<path d="M51.6 38 l1 -1 M48.6 34.6 l1 -1" stroke="${WHITE}" stroke-width="1"/>
<circle cx="46.6" cy="52.4" r="2" fill="${INK}"/><circle cx="55.4" cy="52.4" r="2" fill="${INK}"/>`),

  // A red kangaroo, upright on its tail.
  kangaroo: svg(`${ground(57, '#e6cf86')}
<path d="M30 52 Q20 56 6 55 Q4 53 8 52 Q18 50 26 46 Z" fill="${ORANGE}"/>
<path d="M28 30 Q20 38 24 48 Q28 56 40 55 L46 55 Q48 52 42 51 Q38 48 40 42 Q42 34 40 26 Z" fill="${ORANGE}"/>
<path d="M40 26 Q38 18 42 12 L44 6 Q46 6 46 10 L48 6 Q50 7 49 11 Q54 13 55 17 Q54 19 49 19 Q46 22 44 30 Z" fill="${ORANGE}"/>
<path d="M44 30 Q48 32 50 30 M41 33 Q46 37 49 34" stroke-width="1.6"/>
<circle cx="49" cy="14" r="1" fill="${INK}"/>
<path d="M32 40 Q34 47 38 48" stroke-width="1"/>
<path d="M30 30 Q34 32 38 40" stroke="${CREAM}" stroke-width="1.4"/>`),

  // An elephant with white tusks and its trunk raised.
  elephant: svg(`${ground(56)}
<path d="M14 40 V54 H20 V42 M36 42 V54 H42 V40" fill="${GREY}"/>
<path d="M8 34 Q8 18 26 17 H38 Q46 17 49 24 Q53 28 54 36 Q56 42 60 40 Q62 38 61 34 L63 34 Q64 42 58 45 Q51 47 49 40 Q47 44 42 44 H14 Q8 42 8 34 Z" fill="${GREY}"/>
<path d="M34 20 Q44 20 44 30 Q44 38 36 38 Q32 30 34 20 Z" fill="#b6bdc3" stroke-width="1.3"/>
<path d="M50 38 Q54 42 58 40" stroke="${WHITE}" stroke-width="2.4"/>
<path d="M50 38 Q54 42 58 40" stroke-width="0.6"/>
<circle cx="48" cy="28" r="1.1" fill="${INK}"/>
<path d="M8 30 Q4 34 5 40" stroke-width="1.4"/>
<path d="M20 50 H14 M42 50 H36" stroke-width="1"/>`),

  // A polar bear on an ice floe.
  polar_bear: svg(`<path d="M2 50 Q32 44 62 50 Q32 58 2 50 Z" fill="${WATER}" stroke-width="1.1"/>
<path d="M6 48 L10 42 H52 L58 48 L50 52 H12 Z" fill="${WHITE}"/>
<path d="M12 52 L6 48 H58 L50 52 Z" fill="#cfe3ef" stroke-width="1.1"/>
<path d="M14 42 V36 M20 42 V37 M38 42 V37 M44 42 V36" stroke-width="5"/>
<path d="M14 42 V36 M20 42 V37 M38 42 V37 M44 42 V36" stroke="${CREAM}" stroke-width="3"/>
<path d="M10 30 Q10 20 22 20 H38 Q44 20 47 24 L54 25 Q59 27 58 30 Q56 32 51 32 Q47 36 42 37 H16 Q10 36 10 30 Z" fill="${CREAM}"/>
<path d="M47 22 l1 -3 l2 3.2" fill="${CREAM}" stroke-width="1.2"/>
<circle cx="58" cy="28.4" r="1.2" fill="${INK}"/><circle cx="51.6" cy="26" r="0.9" fill="${INK}"/>
<path d="M16 26 Q26 22 36 26" stroke="${SKY}" stroke-width="1.2"/>`),

  // An emperor penguin and its chick on the ice.
  penguin: svg(`<path d="M2 54 Q32 46 62 54 Q32 62 2 54 Z" fill="${WHITE}" stroke-width="1.2"/>
<path d="M22 52 Q14 40 18 22 Q20 10 28 9 Q35 9 36 18 Q42 30 38 52 Z" fill="${INK}"/>
<path d="M24 50 Q19 38 23 24 Q27 20 31 24 Q36 36 33 50 Z" fill="${WHITE}" stroke-width="1"/>
<path d="M23 24 Q27 20 31 24 Q30 19 28 18 Q24 19 23 24 Z" fill="${YELLOW}" stroke-width="0.8"/>
<path d="M35 14 L41 16 L35 17 Z" fill="${ORANGE}" stroke-width="1"/>
<circle cx="31.6" cy="13.4" r="0.9" fill="${WHITE}" stroke="none"/>
<path d="M20 30 Q14 38 16 44" stroke-width="2.4"/>
<path d="M24 52 H29 M32 52 H37" stroke="${ORANGE}" stroke-width="2"/>
<path d="M46 53 Q42 46 45 39 Q48 35 52 38 Q55 44 52 53 Z" fill="${GREY}"/>
<circle cx="49" cy="37" r="3.6" fill="${INK}"/>
<circle cx="50" cy="37" r="1.3" fill="${WHITE}" stroke="none"/>`),

  // A dromedary with a red saddle cloth.
  camel: svg(`${ground(56, '#e6cf86')}
<path d="M16 38 L14 54 M22 39 L22 54 M38 39 L38 54 M44 38 L46 54" stroke-width="3.6"/>
<path d="M16 38 L14 54 M22 39 L22 54 M38 39 L38 54 M44 38 L46 54" stroke="${TAN}" stroke-width="1.6"/>
<path d="M10 36 Q10 28 16 27 Q22 14 32 16 Q40 18 44 28 Q48 30 50 26 L51 16 Q52 10 58 11 Q62 12 61 15 L57 17 L54 30 Q52 38 46 40 H16 Q10 40 10 36 Z" fill="${TAN}"/>
<path d="M24 20 Q32 16 40 22 L42 30 H22 Z" fill="${RED}" stroke-width="1.3"/>
<path d="M24 30 H42 M28 30 v4 M34 30 v4 M40 30 v4" stroke="${YELLOW}" stroke-width="1.4"/>
<circle cx="57" cy="13.2" r="0.9" fill="${INK}"/>
<path d="M10 34 Q6 38 7 44" stroke-width="1.4"/>`),

  // The Eiffel Tower in bronze, with a tricolour.
  eiffel_tower: svg(`${ground(57, '#b8cf8a', 24)}
<path d="M12 56 Q24 40 27 22 L30 8 H34 L37 22 Q40 40 52 56 H42 Q38 46 32 46 Q26 46 22 56 Z" fill="${BROWN}"/>
<path d="M20 44 H44 M25 30 H39 M28 18 H36" stroke-width="2.2"/>
<path d="M20 44 H44 M25 30 H39 M28 18 H36" stroke="${YELLOW}" stroke-width="0.8"/>
<path d="M24 41 L30 32 M40 41 L34 32 M27 28 L31 20 M37 28 L33 20" stroke="${TAN}" stroke-width="1"/>
<path d="M32 8 V2" stroke-width="1.2"/>
<path d="M32 2 H36 V6 H32 Z" fill="${WHITE}" stroke-width="0.8"/>
<path d="M32 2 H33.4 V6 H32 Z" fill="${BLUE}" stroke="none"/><path d="M34.6 2 H36 V6 H34.6 Z" fill="${RED}" stroke="none"/>`),

  // A forest: tall firs and round broadleaf trees (the taiga, the Amazon, the Congo).
  forest: svg(`${ground(57, '#b8cf8a', 28)}
${crown(14, 40, 9)}
<path d="M14 56 V46" stroke="${BROWN}" stroke-width="2.4"/>
${[[30, 8, 13], [44, 16, 11], [22, 22, 9]].map(([x, top, w]) => `<path d="M${x} 56 V${top + 30}" stroke="${BROWN}" stroke-width="2.6"/>
<path d="M${x} ${top} L${x + w * 0.6} ${top + 10} H${x + w * 0.3} L${x + w * 0.85} ${top + 20} H${x + w * 0.5} L${x + w} ${top + 31} H${x - w} L${x - w * 0.5} ${top + 20} H${x - w * 0.85} L${x - w * 0.3} ${top + 10} H${x - w * 0.6} Z" fill="${DARK_GREEN}"/>
<path d="M${x - w * 0.15} ${top + 4} L${x - w * 0.4} ${top + 9} M${x - w * 0.3} ${top + 14} L${x - w * 0.65} ${top + 19} M${x - w * 0.45} ${top + 24} L${x - w * 0.8} ${top + 29}" stroke="${GREEN}" stroke-width="1.4"/>`).join('')}
${crown(52, 42, 8, GREEN)}
<path d="M52 56 V48" stroke="${BROWN}" stroke-width="2.4"/>`),

  // Sugar cane: tall jointed stalks with long leaves and a cut bundle tied in red.
  sugar_cane: svg(`${ground(56)}
${[[20, 54, 10], [28, 54, 4], [36, 54, 8], [44, 54, 14]].map(([x, y, top]) => `<path d="M${x} ${y} V${top}" stroke="${INK}" stroke-width="3.6"/>
<path d="M${x} ${y} V${top}" stroke="#b9c95a" stroke-width="2"/>
<path d="M${x - 1.6} ${top + 10} h3.2 M${x - 1.6} ${top + 20} h3.2 M${x - 1.6} ${top + 30} h3.2" stroke-width="1"/>
<path d="M${x} ${top + 4} Q${x - 8} ${top} ${x - 13} ${top + 8} M${x} ${top + 2} Q${x + 8} ${top - 2} ${x + 12} ${top + 6} M${x} ${top + 14} Q${x + 7} ${top + 11} ${x + 11} ${top + 18}" stroke="${GREEN}" stroke-width="2"/>`).join('')}
<path d="M14 54 L50 47 M15 56 L51 49 M16 58 L52 51" stroke="${INK}" stroke-width="3.4"/>
<path d="M14 54 L50 47 M15 56 L51 49 M16 58 L52 51" stroke="#b9c95a" stroke-width="1.8"/>
<path d="M31 49 L33 56" stroke="${RED}" stroke-width="2.6"/>`),

  suez_canal: CANAL,
  panama_canal: CANAL,

  // The pyramids of Giza with a palm.
  pyramid: svg(`${ground(56, '#e6cf86', 28)}
<path d="M6 54 L26 20 L46 54 Z" fill="${YELLOW}"/>
<path d="M26 20 L46 54 H32 Z" fill="${ORANGE}" stroke-width="1.2"/>
<path d="M36 54 L48 34 L60 54 Z" fill="${YELLOW}"/>
<path d="M48 34 L60 54 H52 Z" fill="${ORANGE}" stroke-width="1.2"/>
<path d="M14 54 V34" stroke="${BROWN}" stroke-width="2.4"/>
<path d="M14 34 q-6 -4 -11 1 M14 34 q6 -4 11 1 M14 34 q-3 -6 -9 -6 M14 34 q3 -6 9 -6 M14 34 q0 -6 0 -8" stroke="${DARK_GREEN}" stroke-width="2.6"/>`),

  // A five-storey pagoda with upturned green roofs.
  pagoda: svg(`${ground(58, '#b8cf8a', 24)}
<path d="M32 2 V10" stroke-width="2"/>
${[[10, 12, 20], [19, 15, 24], [28, 18, 28], [37, 21, 32], [46, 24, 36]].map(([y, w, roof]) => `<path d="M${32 - w / 2} ${y + 9} V${y + 2} H${32 + w / 2} V${y + 9}" fill="${RED}" stroke-width="1.3"/>
<path d="M${32 - roof / 2 - 3} ${y + 1} Q${32 - roof / 2} ${y + 3} ${32 - roof / 2 + 2} ${y + 2} L32 ${y - 3} L${32 + roof / 2 - 2} ${y + 2} Q${32 + roof / 2} ${y + 3} ${32 + roof / 2 + 3} ${y + 1} L${32 + roof / 2} ${y + 4} H${32 - roof / 2} Z" fill="${DARK_GREEN}" stroke-width="1.3"/>`).join('\n')}
<path d="M29 57 V51 H35 V57" fill="${INK}" stroke-width="1.1"/>`),
};

/**
 * The name ribbon behind the country names: a red band with folded, swallow-tailed ends, on a
 * 60×20 view box. `stretchX`, `stretchY` and `content` are in view box units (MapLibre addImage options).
 */
export const RIBBON = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 20" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round">
<path d="M0.5 6 H10 V18.5 H0.5 L3.5 12.25 Z" fill="${DARK_RED}"/>
<path d="M59.5 6 H50 V18.5 H59.5 L56.5 12.25 Z" fill="${DARK_RED}"/>
<path d="M7 15 L10 18.5 V15 Z M53 15 L50 18.5 V15 Z" fill="#5e140e"/>
<path d="M7 1.5 H53 V15 H7 Z" fill="${RED}"/>
<path d="M7.6 3 H52.4" stroke="#e36a5c" stroke-width="0.8"/>
</svg>`,
  stretchX: [[12, 48]],
  stretchY: [[5, 11]],
  content: [9, 3, 51, 13.5],
};

/** The sea pattern: short wave strokes in two blues on the pictorial sea, a 64×64 tile. */
export const SEA = (() => {
  // Rows of waves, each offset so the tile repeats without a seam (marks stay inside the tile).
  const marks = [];
  const rows = [[6, 4], [17, 22], [28, 8], [39, 30], [50, 14], [60, 40]];
  for (const [y, x0] of rows) {
    for (const dx of [0, 32]) {
      const x = (x0 + dx) % 64;
      if (x > 54) continue;
      marks.push(`<path d="M${x} ${y} q2.5 -2.6 5 0 t5 0" />`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" fill="${WATER}"/>
<g fill="none" stroke="#3f74a6" stroke-width="1.1" stroke-linecap="round">${marks.join('')}</g>
</svg>`;
})();
