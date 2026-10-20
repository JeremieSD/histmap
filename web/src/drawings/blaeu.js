// Blaeu motifs (era-styles spec 5.2): Dutch and French atlas engravings of the 1600s (Blaeu,
// Visscher, Danckerts). Fine ink lines, hatched shade on the side away from the light (top left),
// and a light hand-coloured watercolour wash.

const INK = '#2b2118';
/** Watercolour washes of the period: rose madder, gamboge, verdigris, indigo, ochre, umber, grey. */
const ROSE = '#cf6f62';
const GOLD = '#e2b850';
const GREEN = '#7fa564';
const BLUE = '#7c9fbd';
const OCHRE = '#cfa868';
const UMBER = '#a07650';
const GREY = '#a3a493';
const PAPER = '#f7f0de';
const ORANGE = '#e0955a';

/** Hatch fills (`h` diagonal, `x` cross-hatch, in view box units) and `hand`, a mottled watercolour-on-paper texture. */
const DEFS = `<defs>
<pattern id="h" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2" stroke="${INK}" stroke-width="0.4"/></pattern>
<pattern id="x" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.2M0 0H2.2" stroke="${INK}" stroke-width="0.35"/></pattern>
<filter id="hand" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="3" seed="4"/><feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.5"/><feComposite in="SourceGraphic" operator="arithmetic" k1="0.4" k2="0.82" k3="0" k4="0"/></filter>
</defs>`;

/** An SVG document on a `size`×`size` view box with the ink defaults, the hatch fills and the paper texture. */
const svg = (size, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${INK}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round">
${DEFS}
<g filter="url(#hand)">
${body}
</g>
</svg>`;

/** A wash fill (colour at watercolour opacity). */
const wash = (c, o = 0.6) => `fill="${c}" fill-opacity="${o}"`;
/** Engraved water under a ship or animal at `y`: a wave line and broken hatch lines below. */
const water = (y) => `<path d="M2 ${y} q3 -1.4 6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0" stroke-width="0.55"/>
<path d="M7 ${y + 3} h11 M23 ${y + 3} h15 M44 ${y + 3} h12 M12 ${y + 6} h9 M28 ${y + 6} h14 M48 ${y + 6} h6" stroke-width="0.4"/>`;

/** A path through the points `[angle in degrees from north, radius]` around (cx, cy). */
const polar = (cx, cy, list) => list.map(([a, r], i) => {
  const t = ((a - 90) * Math.PI) / 180;
  return `${i ? 'L' : 'M'}${(cx + r * Math.cos(t)).toFixed(2)} ${(cy + r * Math.sin(t)).toFixed(2)}`;
}).join(' ');

/** A 32-wind compass rose on 128×128: 8 long winds, 8 half winds, 16 quarter winds, a fleur-de-lis north. */
function compassRose() {
  const c = 64;
  const ring = [];
  for (let i = 0; i < 64; i++) {
    const t = ((i * 360) / 64 - 90) * Math.PI / 180;
    const r0 = 41;
    const r1 = i % 2 ? 43 : 45;
    ring.push(`M${(c + r0 * Math.cos(t)).toFixed(2)} ${(c + r0 * Math.sin(t)).toFixed(2)}L${(c + r1 * Math.cos(t)).toFixed(2)} ${(c + r1 * Math.sin(t)).toFixed(2)}`);
  }
  /** One wind point: the left half washed, the right half hatched (light from the left). */
  const point = (a, len, half, base, colour) => {
    const left = polar(c, c, [[0, 0], [a - half, base], [a, len]]);
    const right = polar(c, c, [[0, 0], [a + half, base], [a, len]]);
    return `<path d="${left} Z" ${wash(colour, 0.75)}/><path d="${right} Z" fill="${PAPER}"/><path d="${right} Z" fill="url(#h)"/>`;
  };
  const quarter = [];
  const half = [];
  const main = [];
  for (let i = 0; i < 32; i++) {
    const a = i * 11.25;
    if (i % 2) quarter.push(point(a, 34, 5.6, 6, GREEN));
    else if (i % 4) half.push(point(a, 42, 11.25, 8, ROSE));
    else if (i % 8) main.push(point(a, 50, 22.5, 9, GOLD));
    else main.push(point(a, 58, 22.5, 10, GOLD));
  }
  const lis = `<path d="M64 0.5 C61 3 60.5 6 64 9 C67.5 6 67 3 64 0.5 Z" ${wash(ROSE, 0.8)}/>
<path d="M63 8 C58 4 55 7 57.5 10 C59 11.5 61.5 10.5 62.5 9.5 M65 8 C70 4 73 7 70.5 10 C69 11.5 66.5 10.5 65.5 9.5" ${wash(ROSE, 0.8)}/>
<path d="M58.5 10.5 H69.5" stroke-width="1.4"/>`;
  return svg(128, `<circle cx="64" cy="64" r="45" ${wash(GOLD, 0.18)}/>
<circle cx="64" cy="64" r="45" stroke-width="0.9"/><circle cx="64" cy="64" r="41" stroke-width="0.6"/>
<path d="${ring.join('')}" stroke-width="0.5"/>
<circle cx="64" cy="64" r="28" stroke-width="0.4"/>
${quarter.join('')}${half.join('')}${main.join('')}
<circle cx="64" cy="64" r="3.2" fill="${PAPER}"/><circle cx="64" cy="64" r="1.2" fill="${INK}" stroke="none"/>
${lis}`);
}

/** A bastioned trading fort on 64×64, seen from the sea: two bastions, a curtain wall, a church and a flag. */
function starFort() {
  return svg(64, `<path d="M2 50 Q8 46 16 48 H50 Q56 46 62 50 V52 H2 Z" ${wash(OCHRE, 0.45)} stroke-width="0.6"/>
<path d="M27 37 V22 H35 V37 M27 22 L31 15 L35 22 M31 15 V11 M29.6 12.4 H32.4" fill="${PAPER}" stroke-width="0.7"/>
<path d="M27 22 L31 15 L35 22 Z" ${wash(BLUE, 0.6)} stroke-width="0.7"/>
<path d="M32.6 22 H35 V37 H32.6 Z M31 15 L35 22 H33 Z" fill="url(#h)" stroke="none"/>
<path d="M18 37 V30 H26 V37 M37 37 V29 H46 V37" fill="${PAPER}" stroke-width="0.6"/>
<path d="M17 30.4 L19.6 26.4 H24.4 L27 30.4 Z M36 29.4 L38.8 25.4 H44.2 L47 29.4 Z" ${wash(ROSE, 0.75)} stroke-width="0.6"/>
<path d="M20 33 h1.6 v1.8 h-1.6 z M39.4 32 h1.6 v1.8 h-1.6 z M30 26 h2 v2.4 h-2 z" fill="${INK}" stroke="none"/>
<path d="M17 48 L18 37 H46 L47 48 Z" fill="${PAPER}"/>
<path d="M17 48 L18 37 H46 L47 48 Z" ${wash(OCHRE, 0.45)}/>
<path d="M18.4 40 H45.6 M18.2 43 H45.8 M17.8 46 H46.2" stroke-width="0.3"/>
<path d="M18 37 v-1.8 h3 v1.8 m3 0 v-1.8 h3 v1.8 m3 0 v-1.8 h3 v1.8 m3 0 v-1.8 h3 v1.8 m3 0 v-1.8 h3" stroke-width="0.5"/>
<path d="M28.6 48 V43 Q32 40 35.4 43 V48" fill="${INK}" fill-opacity="0.8" stroke-width="0.5"/>
<path d="M3 49 L8 34 H17 L19 49 Z M45 49 L47 34 H56 L61 49 Z" fill="${PAPER}"/>
<path d="M3 49 L8 34 H17 L19 49 Z M45 49 L47 34 H56 L61 49 Z" ${wash(OCHRE, 0.55)}/>
<path d="M12.4 34 H17 L19 49 H12 Z M51.6 34 H56 L61 49 H53 Z" fill="url(#h)" stroke="none"/>
<path d="M12.4 34 L12 49 M51.6 34 L53 49" stroke-width="0.5"/>
<path d="M8 34 v-2 h2.6 v2 m2.4 0 v-2 h2.6 v2 M47 34 v-2 h2.6 v2 m2.4 0 v-2 h2.6 v2" stroke-width="0.5"/>
<path d="M9.4 38.4 h2 M14 38.4 h2 M49 38.4 h2 M53.4 38.4 h2" stroke-width="0.9"/>
<path d="M10 32 V14" stroke-width="0.8"/>
<path d="M10 14.4 Q14.6 13.4 19 15 Q14.6 16.6 10 17.6 Z M10 17.6 Q14.6 16.6 19 18.2 Q14.6 19.8 10 20.8 Z" ${wash(ROSE, 0.85)} stroke-width="0.5"/>
${water(54)}`);
}

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  galleon: svg(64, `<path d="M8 25 L5 17" stroke-width="0.6"/>
<path d="M5 17 L0.8 17.8 L1.4 21.2 L5.6 20.4 Z" fill="${PAPER}"/><path d="M3.2 17.4 L3.6 20.8 M1 19.4 L5.3 18.7" stroke="${ROSE}" stroke-width="1"/>
<path d="M31 33.5 V4.5 M45 31 V8.5 M18.5 32.5 V12 M52 31 L63 25.5" stroke-width="0.9"/>
<path d="M31 5 L9 25.5 M31 5 L53 31 M45 9 L61 26.5 M18.5 12 L8 25.5 M31 12 L18.5 13 M31 12 L45 10" stroke-width="0.3"/>
<path d="M11 39 L31 33.5 M13 39 L45 31 M41 38.5 L55 33" stroke-width="0.25"/>
<path d="M7 25 L15 25 L17 32 L41 33.5 L44 30.5 L52 30.5 L53.5 33.5 L60 32.5 L57 37.5 Q52 46 33 46.5 Q17 46.5 12 41 Q8.5 34 7 25 Z" ${wash(UMBER, 0.6)}/>
<path d="M11.5 39.5 Q30 42 57 37.5 Q52 46 33 46.5 Q17 46.5 12 41 Z" fill="url(#h)" stroke="none"/>
<path d="M9 33 Q30 36.6 54.5 34.4 M10.5 37 Q30 40 56.5 37.2" stroke-width="0.6"/>
<path d="M20 35.1h2v1.6h-2z M26 35.6h2v1.6h-2z M32 35.8h2v1.6h-2z M38 35.7h2v1.6h-2z M44 35.3h2v1.6h-2z" fill="${INK}" stroke="none"/>
<path d="M8 28 H14.6 M8.8 30.6 H15.4 M10.4 25.4 V30.6 M12.8 25.4 V30.6" stroke-width="0.45"/>
<path d="M44 30.5 V28.4 H52 V30.5 M46.7 28.4 V30.5 M49.4 28.4 V30.5" stroke-width="0.45"/>
<path d="M13 30 L24 11 L22.5 31 Q17 32 13 30 Z" fill="${PAPER}"/><path d="M12 31.5 L25 9.5" stroke-width="0.7"/>
<path d="M17 28 L23.3 16 M19.5 29.5 L23 22" stroke-width="0.3"/>
<path d="M24.5 11 Q23.2 15 24.2 19.4 Q30.5 21.4 37 19.4 Q38 15 36.6 11 Z" fill="${PAPER}"/>
<path d="M22.5 21 Q21 26 23 30.6 Q31 33 38.5 30.6 Q40.5 26 39 21 Z" fill="${PAPER}"/>
<path d="M39.6 13.8 Q38.8 17 39.6 20.4 Q44.5 21.8 49 20.4 Q49.8 17 49 13.8 Z" fill="${PAPER}"/>
<path d="M38.2 22.4 Q37.3 26 38.8 29.6 Q44.5 31.2 50 29.6 Q51.2 26 49.8 22.4 Z" fill="${PAPER}"/>
<path d="M33 11.5 Q34.6 15 34 19.6 Q35.8 19.5 37 19.4 Q38 15 36.6 11 Z M35 21 Q36.6 26 35.6 32 Q37.4 31.4 38.5 30.6 Q40.5 26 39 21 Z M46.5 14 Q47.8 17 47.2 20.8 L49 20.4 Q49.8 17 49 13.8 Z M46.8 22.6 Q48.2 26 47.4 30.2 L50 29.6 Q51.2 26 49.8 22.4 Z" fill="url(#h)" stroke="none"/>
<path d="M24 11 H37.2 M22 21 H39.6 M39 13.8 H49.6 M37.6 22.4 H50.4" stroke-width="0.8"/>
<path d="M25 24.5 Q31 26.6 37.5 24.5 M24.5 27.5 Q31 29.6 38 27.5 M25 15 Q30.5 16.8 36 15" stroke-width="0.3"/>
<path d="M31 4.8 Q36.5 3.6 42 5.6 Q36.5 6.3 31 7.4 Z" ${wash(ROSE, 0.8)}/>
<path d="M45 8.7 Q48.5 8 52 9.2 Q48.5 9.8 45 10.6 Z" ${wash(GOLD, 0.85)}/>
${water(48)}`),

  caravel: svg(64, `<path d="M32 37 V10 M44.5 37 V16 M20 36 V17" stroke-width="0.8"/>
<path d="M41 31.5 L23.2 6.5 Q21.8 20 26 33.4 Q33.5 33.6 41 31.5 Z" fill="${PAPER}"/>
<path d="M53 33.5 L40.4 13.4 Q39.4 24 42 34 Q47.6 34.4 53 33.5 Z" fill="${PAPER}"/>
<path d="M26 34 L12.4 15.6 Q11 25 13.6 34.6 Q20 35.2 26 34 Z" fill="${PAPER}"/>
<path d="M23.2 6.5 Q21.8 20 26 33.4 L29 33.6 Q25.6 20 26 9.6 Z M40.4 13.4 Q39.4 24 42 34 L44.4 34.2 Q42 24 42.4 16.2 Z M12.4 15.6 Q11 25 13.6 34.6 L16 34.8 Q13.8 25 14.4 18.4 Z" fill="url(#h)" stroke="none"/>
<path d="M42 32.6 L22.4 5 M54 34.6 L39.6 11.8 M27 35 L11.6 14" stroke-width="0.75"/>
<path d="M31 18.2 V28.4 M26.4 23.2 H35.6 M45.2 23.4 V30 M42.2 26.6 H48.2" stroke="${ROSE}" stroke-width="1.8" stroke-linecap="butt"/>
<path d="M8 32 L14 32 L16 37 L46 37 L57 32.5 L54.5 38.5 Q48 45.5 32 45.5 Q16 45.5 11.4 40.5 Q8.6 36 8 32 Z" ${wash(UMBER, 0.6)}/>
<path d="M10.8 39.6 Q30 42 55.6 37.4 L54.5 38.5 Q48 45.5 32 45.5 Q16 45.5 11.4 40.5 Z" fill="url(#h)" stroke="none"/>
<path d="M9.4 36 Q30 39.6 56 35" stroke-width="0.55"/>
<path d="M14 32 V30 H8 M46 37 L54 33.8" stroke-width="0.45"/>
<path d="M32 9.8 Q36 8.8 40 10.2 Q36 10.8 32 11.8 Z" ${wash(ROSE, 0.8)}/>
${water(47)}`),

  fluyt: svg(64, `<path d="M9 21.5 L6.5 13" stroke-width="0.6"/>
<path d="M6.5 13 L1 13.6 L1.3 15.2 L6.8 14.6 Z" ${wash(ORANGE, 0.9)}/><path d="M6.8 14.6 L1.3 15.2 L1.6 16.8 L7.1 16.2 Z" fill="${PAPER}"/><path d="M7.1 16.2 L1.6 16.8 L1.9 18.4 L7.4 17.8 Z" ${wash(BLUE, 0.9)}/>
<path d="M30 34 V5.5 M44 33.5 V9.5 M19 33 V13 M51 31.5 L62 26" stroke-width="0.9"/>
<path d="M30 6 L10 22 M30 6 L51 31.5 M44 10 L60 26.8 M19 13 L9 22" stroke-width="0.3"/>
<path d="M14 30.5 L24.5 13 L23 32 Q18 32.6 14 30.5 Z" fill="${PAPER}"/><path d="M13 32 L25.5 11.4" stroke-width="0.7"/>
<path d="M24.4 10 Q23.4 14 24.2 18 Q30 19.8 35.8 18 Q36.6 14 35.6 10 Z" fill="${PAPER}"/>
<path d="M22.6 19.6 Q21.4 24.5 23 29.4 Q30 31.6 37 29.4 Q38.6 24.5 37.4 19.6 Z" fill="${PAPER}"/>
<path d="M39.2 13.2 Q38.5 16.5 39.2 19.6 Q44 21 48.8 19.6 Q49.5 16.5 48.8 13.2 Z" fill="${PAPER}"/>
<path d="M37.8 21.2 Q36.9 25 38.4 28.6 Q44 30.2 49.6 28.6 Q50.8 25 49.6 21.2 Z" fill="${PAPER}"/>
<path d="M32.4 10.4 Q33.8 14 33.2 18.6 L35.8 18 Q36.6 14 35.6 10 Z M34.4 19.8 Q35.8 24.5 34.8 30.2 L37 29.4 Q38.6 24.5 37.4 19.6 Z M46.6 13.4 Q47.6 16.5 47 20 L48.8 19.6 Q49.5 16.5 48.8 13.2 Z M47.2 21.4 Q48.4 25 47.6 29.1 L49.6 28.6 Q50.8 25 49.6 21.2 Z" fill="url(#h)" stroke="none"/>
<path d="M24 10 H36 M22.2 19.6 H37.8 M38.8 13.2 H49.2 M37.4 21.2 H50" stroke-width="0.8"/>
<path d="M24.5 23.5 Q30 25.4 35.6 23.5 M24.4 26.4 Q30 28.3 36 26.4" stroke-width="0.3"/>
<path d="M8 21.5 L13.6 21.5 Q16.4 27.5 18.5 33 L43 34 L51.5 31.2 L58.4 31.6 Q54.6 43.6 34 46 Q16.4 46 12.2 40 Q8.8 32 8 21.5 Z" ${wash(UMBER, 0.6)}/>
<path d="M11.2 37.6 Q30 40.4 57 36.4 Q54.6 43.6 34 46 Q16.4 46 12.2 40 Z" fill="url(#h)" stroke="none"/>
<path d="M9.2 30 Q12 31.4 18.5 33 M10.4 35 Q30 38.4 57.6 34.6" stroke-width="0.55"/>
<path d="M9 24.4 H13.8 M9.4 27 H15 M11.4 21.5 V27" stroke-width="0.45"/>
<path d="M30 5.4 Q35 4.4 40 6 Q35 6.6 30 7.6 Z" ${wash(ORANGE, 0.85)}/>
${water(48)}`),

  whale: svg(64, `<path d="M19 25 C17 17 12.5 13 7.5 13.5 M19 25 C19 17 23 12.5 28 12 M17.6 18 C15 15 12 15.5 10.5 17 M20 18 C22.4 15.2 25 15.4 26.4 16.6" stroke="${BLUE}" stroke-width="0.9"/>
<path d="M8 13 l-1.4 -1 M7 15.4 l-1.8 0 M28.6 11.6 l1.2 -1.2 M29.2 14 l1.8 -0.2" stroke="${BLUE}" stroke-width="0.6"/>
<path d="M5 36 C5 28 13 24 24 25 C36 26 44 32 52 31 L57 22 Q58.6 21.4 58.8 23 L60 28 L63 30 Q63.6 31.6 62 32 L56 33.4 C50 41 38 44.5 24 44.5 C12 44.5 5 42 5 36 Z" ${wash(GREY, 0.75)}/>
<path d="M6.2 39.6 C14 41 30 42 52 35 L56 33.4 C50 41 38 44.5 24 44.5 C12 44.5 6.4 42.4 6.2 39.6 Z" fill="url(#h)" stroke="none"/>
<path d="M5 36.4 Q13 38.6 23 37 M8 39.6 Q14 41.4 20 40.4 M10.8 41.8 Q16 43 21 42.4" stroke-width="0.5"/>
<path d="M13.4 31.6 a1.3 1.3 0 1 0 0.1 0" fill="${INK}"/>
<path d="M30 34 Q36 37 40 34.6" stroke-width="0.6"/><path d="M30 34 Q32 38.8 36.8 36.4" ${wash(GREY, 0.9)} stroke-width="0.6"/>
<path d="M17.6 26.4 Q19 25 20.6 26.4" stroke-width="0.5"/>
<path d="M2 45 q4 -2.6 8 0 q4 2 8 0 q4 -2.4 8 0 M40 41 q4 -2.4 8 0 q4 2 8 0 q3 -1.6 6 0" stroke-width="0.55"/>
<path d="M6 49 h12 M24 48 h14 M44 46 h12 M14 52 h10 M34 51.5 h12" stroke-width="0.4"/>`),

  sea_monster: svg(128, `<path d="M28 43 C27 35 22 29 14 28 M28.6 43 C28 33 25 26 20 22 M30 43 C31 34 36 28 45 26 M29.6 43 C30.4 33 33.6 26 38 22" stroke="${BLUE}" stroke-width="0.8"/>
<path d="M14 28 q-2 0.4 -2.6 2.4 M20 22 q-2 -0.4 -3 1.4 M45 26 q2 0.2 2.8 2.2 M38 22 q2 -0.6 3 1.2 M12 33 v1.6 M17 31 v1.4 M46 31 v1.6 M42 29 v1.4" stroke="${BLUE}" stroke-width="0.6"/>
<path d="M54 92 C55 72 48 54 37 46 C31 42 24 41 17 44 L5 46.5 L15 50 L19 51 L9 56.5 L22 57.5 C31 59.5 38 68 40 92 Z" ${wash(GREEN, 0.7)}/>
<path d="M54 92 C55 72 48 54 37 46 C33 44 31 44 30 45 C40 52 46 70 46 92 Z" fill="url(#h)" stroke="none"/>
<path d="M22 57.5 C30 59.5 37 68 39 80 L43 80 C41 68 35 59 26 56 Z" ${wash(GOLD, 0.7)} stroke-width="0.5"/>
<path d="M24 60 l2 -1.4 M28 62.6 l2.2 -1 M31.6 66 l2.2 -0.8 M34.4 70 l2.2 -0.6 M36.6 74.4 l2.2 -0.4" stroke-width="0.4"/>
<path d="M37 46 L40 39 L42 48.4 L47 42 L47.6 52.6 L53 48.6 L52 59.6 L57.6 57 L55.4 67.4" ${wash(ROSE, 0.8)}/>
<path d="M6 46.6 l2 1.6 l1.6 -1.2 l1.6 1.6 l1.6 -1.2 l1.6 1.6 M10 56.2 l1.8 -1.4 l1.6 1.2 l1.6 -1.4 l1.6 1.2" fill="${PAPER}" stroke-width="0.5"/>
<circle cx="25" cy="47.2" r="1.7" fill="${PAPER}" stroke-width="0.6"/><circle cx="25.4" cy="47.2" r="0.8" fill="${INK}" stroke="none"/>
<path d="M21 44 Q25 41.6 29 44.2" stroke-width="0.6"/>
<path d="M30 49 Q34 46 37 50 Q33 54 30 49 Z" ${wash(ROSE, 0.7)} stroke-width="0.5"/>
<path d="M40 56 q2 2 4 0 M42 62 q2 2 4 0 M43.4 68 q2 2 4 0 M44.4 74 q2 2 4 0 M45 80 q2 2 4 0 M38 51 q2 2 4 0" stroke-width="0.45"/>
<path d="M60 92 C59 70 84 66 84 92 L78 92 C78 76 66 76 66 92 Z" ${wash(GREEN, 0.7)}/>
<path d="M60 92 C59 70 84 66 84 92 L80.6 92 C79.6 74 64 72 62.6 92 Z" fill="url(#h)" stroke="none"/>
<path d="M62 78 L60 71 L66 74 L66 66 L71 71 L73 63.6 L76 71 L80.4 66.4 L80.6 74 L85 72" ${wash(ROSE, 0.8)}/>
<path d="M68 82 q2 2 4 0 M74 82 q2 2 4 0 M66 87 q2 2 4 0 M78 87 q2 2 4 0" stroke-width="0.45"/>
<path d="M89 92 C88 76 104 74 104 92 L99 92 C99 82 93 82 93.6 92 Z" ${wash(GREEN, 0.7)}/>
<path d="M89 92 C88 76 104 74 104 92 L101.4 92 C100.6 79 91 78 90.6 92 Z" fill="url(#h)" stroke="none"/>
<path d="M90 84 L89.6 78 L94 80.4 L95.6 74.6 L98.6 79.6 L102.6 76.6 L102 83" ${wash(ROSE, 0.8)}/>
<path d="M109 92 C111 80 114 72 116 66 L109 58 L119 63.6 L125 55 L121.6 67.6 C119.6 76 117 84 115 92 Z" ${wash(GREEN, 0.7)}/>
<path d="M114 72 l3 1 M112.6 77 l3 1 M111.4 82 l3 1 M110.4 87 l3 1" stroke-width="0.45"/>
<path d="M2 93 q4 -3 8 0 t8 0 M30 93 q4 -3 8 0 q4 3 8 0 q3 -2 6 0 M54 92.4 q3 -2.4 6 0 M84 92.4 q2.5 -2 5 0 M104 92.4 q2.5 -2 5 0 M115 92.4 q3 -2.4 6 0 t6 0" stroke-width="0.7"/>
<path d="M6 98 h18 M32 97 h20 M60 98 h22 M90 97 h18 M112 98 h12 M14 103 h16 M40 102 h26 M76 103 h20 M102 102 h14 M26 108 h14 M58 108 h18 M90 107.6 h10" stroke-width="0.45"/>`),

  compass_rose: compassRose(),

  windmill: svg(64, `<path d="M20 54 L25 30 H39 L44 54 Z" ${wash(UMBER, 0.55)}/>
<path d="M33 30 H39 L44 54 H35 Z" fill="url(#h)" stroke="none"/>
<path d="M22.5 42 H41.5" stroke-width="0.5"/>
<path d="M18 42 H46 V44 H18 Z" fill="${PAPER}" stroke-width="0.5"/>
<path d="M29.5 54 V48.5 Q32 46.5 34.5 48.5 V54" fill="${INK}" fill-opacity="0.75"/>
<path d="M30.4 36 h2.6 v3 h-2.6 z" fill="${INK}" stroke="none"/>
<path d="M24 30.4 Q24.6 22.6 32 21 Q39.4 22.6 40 30.4 Z" fill="${PAPER}"/>
<path d="M33 21.2 Q38.8 23 40 30.4 H34 Q34 25 33 21.2 Z" fill="url(#h)" stroke="none"/>
<g transform="rotate(22 32 24.5)">
<path d="M32 24.5 V3 M32 24.5 V46 M32 24.5 H10.5 M32 24.5 H53.5" stroke-width="1"/>
<path d="M32.6 4 H37.4 V21.5 H32.6 M31.4 27.5 H26.6 V45 H31.4 M11.5 25.1 V29.9 H29 V25.1 M52.5 23.9 V19.1 H35 V23.9" fill="${PAPER}" fill-opacity="0.7" stroke-width="0.55"/>
<path d="M32.6 7 H37.4 M32.6 10.5 H37.4 M32.6 14 H37.4 M32.6 17.5 H37.4 M26.6 31 H31.4 M26.6 34.5 H31.4 M26.6 38 H31.4 M26.6 41.5 H31.4 M14.5 25.1 V29.9 M18 25.1 V29.9 M21.5 25.1 V29.9 M25 25.1 V29.9 M49.5 23.9 V19.1 M46 23.9 V19.1 M42.5 23.9 V19.1 M39 23.9 V19.1 M35 7 V21.5 M29 31 V45 M14 27.5 H29 M50 21.5 H35" stroke-width="0.3"/>
</g>
<circle cx="32" cy="24.5" r="1.4" fill="${INK}" stroke="none"/>
<path d="M4 54 H60" stroke-width="0.6"/>
<path d="M4 54 Q20 52.6 30 54 M44 54 Q52 52.8 60 54" ${wash(GREEN, 0.6)} stroke="none"/>
<path d="M8 57 h10 M24 57 h8 M42 57 h14 M14 60 h20 M40 60 h10" stroke="${INK}" stroke-width="0.4"/>
<path d="M2 58.5 q2 -1 4 0 t4 0 M50 61 q2 -1 4 0 t4 0" stroke="${BLUE}" stroke-width="0.6"/>`),

  castle: svg(64, `<path d="M4 54 Q12 44 22 43 H44 Q54 44 60 54 Z" ${wash(GREEN, 0.55)}/>
<path d="M44 43 Q54 44 60 54 H48 Q47 48 44 43 Z" fill="url(#h)" stroke="none"/>
<path d="M12 46 V30 H20 V46 M44 46 V30 H52 V46 M20 44 V34 H26 V44 M38 44 V34 H44 V44 M26 44 V22 H38 V44" fill="${PAPER}"/>
<path d="M17.5 30 H20 V46 H17.5 Z M49.5 30 H52 V46 H49.5 Z M35 22 H38 V44 H35 Z" fill="url(#h)" stroke="none"/>
<path d="M12 30 v-2 h2 v2 m2 0 v-2 h2 v2 m2 0 v-2 h2 v2 M44 30 v-2 h2 v2 m2 0 v-2 h2 v2 m2 0 v-2 h2 v2 M20 34 v-1.6 h2 v1.6 m2 0 v-1.6 h2 M38 34 v-1.6 h2 v1.6 m2 0 v-1.6 h2" stroke-width="0.55"/>
<path d="M12 28 L16 18 L20 28 Z M44 28 L48 18 L52 28 Z M25 22 L32 9 L39 22 Z" ${wash(ROSE, 0.7)}/>
<path d="M32 9 L39 22 H35 Z M16 18 L20 28 H18 Z M48 18 L52 28 H50 Z" fill="url(#h)" stroke="none"/>
<path d="M32 9 V4 M16 18 V14.5 M48 18 V14.5" stroke-width="0.6"/>
<path d="M32 4 Q35 3.2 38 4.4 Q35 5 32 5.8 Z" ${wash(GOLD, 0.9)} stroke-width="0.5"/>
<path d="M29 44 V38.5 Q32 35.6 35 38.5 V44" fill="${INK}" fill-opacity="0.8"/>
<path d="M30.6 27 v3.6 M33.4 27 v3.6 M15.6 35 v3 M47.6 35 v3" stroke-width="0.9"/>
<path d="M10 50 h8 M46 50 h8 M24 49 h16 M18 52.4 h28" stroke-width="0.4"/>`),

  japanese_castle: svg(64, `<path d="M8 56 L14 40 H50 L56 56 Z" ${wash(GREY, 0.55)}/>
<path d="M44 40 H50 L56 56 H47 Z" fill="url(#h)" stroke="none"/>
<path d="M12 46 H52 M10 51 H54 M18 40 L16 46 M26 40 V46 M34 40 V46 M42 40 L44 46 M14 46 L13 51 M22 46 V51 M30 46 V51 M38 46 V51 M46 46 L47 51 M18 51 L17 56 M27 51 V56 M36 51 V56 M45 51 L46 56" stroke-width="0.4"/>
<path d="M18 40 V32 H46 V40 Z M22 29 V22 H42 V29 Z M26 19 V13 H38 V19 Z" fill="${PAPER}"/>
<path d="M41 32 H46 V40 H41 Z M38.5 22 H42 V29 H38.5 Z M35 13 H38 V19 H35 Z" fill="url(#h)" stroke="none"/>
<path d="M11 33.6 Q16 32.6 18 30 H46 Q48 32.6 53 33.6 Q47 33.4 45 32 H19 Q17 33.4 11 33.6 Z M15 23.6 Q20 22.6 22 20 H42 Q44 22.6 49 23.6 Q43 23.4 41 22 H23 Q21 23.4 15 23.6 Z M19 14.6 Q24 13.6 26 11 H38 Q40 13.6 45 14.6 Q39 14.4 37 13 H27 Q25 14.4 19 14.6 Z" ${wash(BLUE, 0.7)} stroke-width="0.6"/>
<path d="M28 30 L32 26 L36 30 Z M28.6 20 L32 16.6 L35.4 20 Z" ${wash(BLUE, 0.7)} stroke-width="0.5"/>
<path d="M26 11 Q32 6 38 11" ${wash(BLUE, 0.7)} stroke-width="0.6"/>
<path d="M27.4 9 l-1.6 -2.4 l2.2 0.6 M36.6 9 l1.6 -2.4 l-2.2 0.6" ${wash(GOLD, 0.95)} stroke-width="0.5"/>
<path d="M21 35 h3 v2.4 h-3 z M28 35 h3 v2.4 h-3 z M35 35 h3 v2.4 h-3 z M25 24.6 h2.6 v2 h-2.6 z M31 24.6 h2.6 v2 h-2.6 z M29 15 h2.4 v2 h-2.4 z" fill="${INK}" stroke="none"/>
<path d="M4 56 H60" stroke-width="0.6"/><path d="M8 59 h12 M28 59 h14 M46 59 h10" stroke-width="0.4"/>`),

  cathedral: svg(64, `<path d="M4 54 H60" stroke-width="0.6"/>
<path d="M18 54 V32 H52 V54 Z" fill="${PAPER}"/>
<path d="M18 32 L22 25 H48 L52 32 Z" ${wash(BLUE, 0.6)}/>
<path d="M18 32 H52 L50 34 H20 Z" fill="url(#h)" stroke="none"/>
<path d="M24 54 V36 M31 54 V36 M38 54 V36 M45 54 V36" stroke-width="0.7"/>
<path d="M26 50 V41 Q27.5 38.4 29 41 V50 M33 50 V41 Q34.5 38.4 36 41 V50 M40 50 V41 Q41.5 38.4 43 41 V50 M47 50 V41 Q48.5 38.4 50 41 V50" fill="${INK}" fill-opacity="0.55" stroke-width="0.45"/>
<path d="M38.5 25 V19 H42.5 V25 M38.5 19 L40.5 11 L42.5 19 Z" fill="${PAPER}" stroke-width="0.6"/>
<path d="M40.5 11 V8" stroke-width="0.5"/>
<path d="M6 54 V22 H18 V54 Z" fill="${PAPER}"/>
<path d="M14.5 22 H18 V54 H14.5 Z" fill="url(#h)" stroke="none"/>
<path d="M6 22 L12 1.5 L18 22 Z" ${wash(BLUE, 0.6)}/>
<path d="M12 1.5 L18 22 H14.6 Z" fill="url(#h)" stroke="none"/>
<path d="M7.6 16 H16.4 M9 11 H15 M10.4 6 H13.6" stroke-width="0.35"/>
<path d="M6 22 v-2 h2 v2 m2 0 v-2 h2 v2 m2 0 v-2 h2 v2" stroke-width="0.5"/>
<circle cx="12" cy="31" r="2.6" fill="${PAPER}"/><path d="M12 28.4 V33.6 M9.4 31 H14.6 M10.2 29.2 L13.8 32.8 M13.8 29.2 L10.2 32.8" stroke-width="0.35"/>
<path d="M9.5 54 V44 Q12 40 14.5 44 V54" fill="${INK}" fill-opacity="0.8"/>
<path d="M8.4 37 V40 M15.6 37 V40" stroke-width="0.9"/>
<path d="M10 58 h12 M30 57.4 h16 M20 61 h14 M44 60.6 h10" stroke-width="0.4"/>`),

  mosque: svg(64, `<path d="M4 54 H60" stroke-width="0.6"/>
<path d="M14 54 V40 H50 V54 Z" fill="${PAPER}"/>
<path d="M42 40 H50 V54 H42 Z" fill="url(#h)" stroke="none"/>
<path d="M16 40 Q16 33 22 33 Q28 33 28 40 Z M36 40 Q36 33 42 33 Q48 33 48 40 Z" ${wash(BLUE, 0.55)}/>
<path d="M22 33 Q28 33 28 40 H25 Q25 35 22 33 Z M42 33 Q48 33 48 40 H45 Q45 35 42 33 Z" fill="url(#h)" stroke="none"/>
<path d="M22 40 V36 H42 V40" fill="${PAPER}" stroke-width="0.6"/>
<path d="M21 36 Q21 18 32 18 Q43 18 43 36 Z" ${wash(BLUE, 0.6)}/>
<path d="M32 18 Q43 18 43 36 H38 Q38.6 23 32 18 Z" fill="url(#h)" stroke="none"/>
<path d="M24.6 36 V34 M28 36 V33.8 M31.4 36 V33.8 M34.8 36 V33.8 M38.2 36 V33.8" stroke-width="0.45"/>
<path d="M32 18 V13" stroke-width="0.6"/><path d="M33.6 10.4 A2.4 2.4 0 1 0 33.6 14 A1.8 1.8 0 1 1 33.6 10.4 Z" ${wash(GOLD, 0.95)} stroke-width="0.45"/>
<path d="M18 54 V46 Q20 43.6 22 46 V54 M42 54 V46 Q44 43.6 46 46 V54 M29 54 V45 Q32 41.6 35 45 V54" fill="${INK}" fill-opacity="0.7" stroke-width="0.5"/>
<path d="M7 54 V18 H11 V54 Z M53 54 V18 H57 V54 Z" fill="${PAPER}"/>
<path d="M9.6 18 H11 V54 H9.6 Z M55.6 18 H57 V54 H55.6 Z" fill="url(#h)" stroke="none"/>
<path d="M6 38 H12 M6 27 H12 M52 38 H58 M52 27 H58" stroke-width="0.9"/>
<path d="M7 18 L9 4 L11 18 Z M53 18 L55 4 L57 18 Z" ${wash(BLUE, 0.65)}/>
<path d="M9 4 V1.5 M55 4 V1.5" stroke-width="0.5"/>
<path d="M10 58 h12 M30 57.4 h16 M20 61 h14 M44 60.6 h10" stroke-width="0.4"/>`),

  pagoda: svg(64, (() => {
    const tiers = [];
    for (let i = 0; i < 6; i++) {
      const y = 54 - i * 7.4;
      const w = 12 - i * 1.5;
      const top = y - 5.2;
      tiers.push(`<path d="M${32 - w + 2} ${y} V${top} H${32 + w - 2} V${y} Z" fill="${PAPER}" stroke-width="0.6"/>
<path d="M${32 + w - 5} ${top} H${32 + w - 2} V${y} H${32 + w - 5} Z" fill="url(#h)" stroke="none"/>
<path d="M${31} ${y} V${y - 3} Q32 ${y - 4.2} 33 ${y - 3} V${y}" fill="${INK}" fill-opacity="0.7" stroke-width="0.4"/>
<path d="M${32 - w - 4} ${top + 0.6} Q${32 - w} ${top - 0.6} ${32 - w + 3} ${top - 2.2} H${32 + w - 3} Q${32 + w} ${top - 0.6} ${32 + w + 4} ${top + 0.6} Q${32 + w} ${top + 0.8} ${32 + w - 2} ${top} H${32 - w + 2} Q${32 - w} ${top + 0.8} ${32 - w - 4} ${top + 0.6} Z" ${wash(GREEN, 0.75)} stroke-width="0.6"/>`);
    }
    return `${tiers.reverse().join('\n')}
<path d="M32 9.2 V2 M30.6 6 H33.4 M31 4 H33" stroke-width="0.7"/><circle cx="32" cy="7.6" r="1.1" ${wash(GOLD, 0.95)} stroke-width="0.4"/>
<path d="M6 54 H58" stroke-width="0.6"/>
<path d="M10 57 h12 M30 57 h14 M20 60 h12 M42 60 h10" stroke-width="0.4"/>`;
  })()),

  pyramid: svg(64, `<path d="M22 12 L2 48 H42 Z" ${wash(GOLD, 0.55)}/>
<path d="M22 12 L42 48 H30 Z" ${wash(OCHRE, 0.7)}/><path d="M22 12 L42 48 H30 Z" fill="url(#h)" stroke="none"/>
<path d="M18.6 18 H25.4 M15.2 24 H28.6 M11.9 30 H32 M8.6 36 H35.4 M5.3 42 H38.8" stroke-width="0.35"/>
<path d="M45 26 L32 48 H58 Z" ${wash(GOLD, 0.55)}/>
<path d="M45 26 L58 48 H50 Z" ${wash(OCHRE, 0.7)}/><path d="M45 26 L58 48 H50 Z" fill="url(#h)" stroke="none"/>
<path d="M42.6 30 H47.4 M40.3 34 H49.7 M38 38 H52 M35.6 42 H54.4" stroke-width="0.35"/>
<path d="M2 48 H62" stroke-width="0.6"/>
<path d="M2 48 H62 V52 Q32 54 2 52 Z" ${wash(OCHRE, 0.35)} stroke="none"/>
<path d="M58 48 Q57 40 60 33" stroke-width="0.9"/>
<path d="M60 33 Q56 30 52 32 M60 33 Q57 28 55 26 M60 33 Q62 28 63.5 27 M60 33 Q63 32 63.8 35 M60 33 Q56 33.5 54 37" ${wash(GREEN, 0.7)} stroke-width="0.7"/>
<path d="M6 51 h10 M22 52 h14 M42 51.4 h12 M12 55 h12 M34 55 h10" stroke-width="0.4"/>`),

  camel: svg(64, `<path d="M23 37 L25.8 37.6 L25.2 45.6 Q24.6 47 25.4 53.4 H23.2 Q23.4 47 22.8 45.6 Z M28.4 38.6 L31 38.4 L30.8 45.8 Q31.6 47.4 31 53.6 H28.8 Q29.2 47.6 28.4 45.8 Z M44.2 38.4 Q47.6 42 46.4 46 L47 53.6 H44.8 L44.4 46.4 Q45 43 42.6 39.4 Z M48.4 37 Q52 41 50.6 45.6 L51.4 53.4 H49.2 L48.6 46 Q49.2 42.4 47 38.6 Z" ${wash(OCHRE, 0.75)}/>
<path d="M28.4 38.6 L31 38.4 L30.8 45.8 Q31.6 47.4 31 53.6 H29.8 Z M48.4 37 Q52 41 50.6 45.6 L51.4 53.4 H50.2 L49.6 46 Z" fill="url(#h)" stroke="none"/>
<path d="M26 20 Q20.4 26.4 17.4 25.6 Q14.6 22 14 16 Q12.6 14.2 9.4 14.6 L5.4 16.2 Q3.6 17.8 4.4 19.6 L8 21 Q10.4 22 11 24 Q12.6 32.6 18 35.4 Q21 37 24 37.6 Q30 40 38 39.6 Q46 40 50 38 Q54 34 53 28 Q51 21 44 16 Q38 11.4 31.6 13.6 Q28 15.6 26 20 Z" ${wash(OCHRE, 0.7)}/>
<path d="M12.6 30 Q16.6 36.6 24 37.6 Q30 40 38 39.6 Q46 40 50 38 Q54 34 53 28 Q52.6 33 47.4 35.4 Q38 37.6 28 35.6 Q18 33.6 12.6 30 Z" fill="url(#h)" stroke="none"/>
<path d="M30.6 15.8 Q36.6 13.4 42.4 17.4 L43.4 23.6 Q36.8 25.2 30.4 23.4 Z" ${wash(ROSE, 0.8)} stroke-width="0.6"/>
<path d="M30.4 23.4 l-0.3 1.4 M32.6 23.9 l-0.2 1.4 M34.8 24.2 v1.4 M37 24.3 v1.4 M39.2 24.2 l0.2 1.4 M41.4 23.9 l0.3 1.4 M31 19.4 Q36.6 17.6 42.8 20.4" stroke-width="0.4"/>
<path d="M52.8 28 Q55.4 33 54.2 39.6 M54.2 39.6 l-0.8 1.8 M54.2 39.6 l0.6 1.8" stroke-width="0.6"/>
<circle cx="9.6" cy="17" r="0.65" fill="${INK}" stroke="none"/>
<path d="M13.4 15 l0.4 -2 l1.2 2 M4.8 19 Q6.4 19.8 8 19.4 M14.4 24 Q16 28 19.6 30.6" stroke-width="0.45"/>
<path d="M20 54 H56" stroke-width="0.6"/><path d="M22 56.6 h12 M38 56.6 h14 M28 59 h16" stroke-width="0.4"/>
<path d="M4 54 q1.6 -2 3.2 0 M58 54 q1.6 -2 3.2 0" stroke-width="0.5"/>`),

  elephant: svg(64, `<path d="M22 19.4 Q30 13 42 13.6 Q54 14.6 56 25.6 Q57.2 34 53.4 39 L53.8 51 H47.6 L47.2 42.2 Q41 43.2 35 42.2 L35 51 H28.8 L28.8 39.6 Q25.6 37.6 23.6 34 Z" ${wash(GREY, 0.8)}/>
<path d="M24 32 Q38 38.4 54.6 34 Q55 37 53.4 39 L53.8 51 H47.6 L47.2 42.2 Q41 43.2 35 42.2 L35 51 H28.8 L28.8 39.6 Q25.6 37.6 23.6 34 Z" fill="url(#h)" stroke="none"/>
<path d="M24.4 17.6 Q15.6 13.4 10.6 20 Q7.8 25 9.8 31 Q11 38 8.8 44 Q8 48.4 11.2 48.8 Q12.4 47.4 11.8 44.6 Q13.6 38 14.6 33.4 Q17.6 35.4 21.6 34.2 Z" ${wash(GREY, 0.85)}/>
<path d="M9.8 31 Q11 38 8.8 44 Q8 48.4 11.2 48.8 Q12.4 47.4 11.8 44.6 Q13.6 38 14.6 33.4 Z" fill="url(#h)" stroke="none"/>
<path d="M10.4 34 h2.6 M10.2 37 h2.8 M9.8 40 h2.8 M9.2 43 h2.6" stroke-width="0.35"/>
<path d="M18.4 19.6 Q27 17.2 28.8 24 Q29.6 32.4 22.4 34.4 Q18.6 30 18.4 19.6 Z" ${wash(GREY, 0.95)}/>
<path d="M21 22 Q25.6 21 26.6 25.4 M20.6 26 Q24.6 25.6 26 29" stroke-width="0.4"/>
<path d="M14.4 32.6 Q12.4 37.6 6.6 38.4 Q11 36 12.8 31.6" fill="${PAPER}" stroke-width="0.6"/>
<circle cx="14.6" cy="24.6" r="0.75" fill="${INK}" stroke="none"/>
<path d="M56 25.6 Q59.4 31 58 37.4 M58 37.4 l-0.8 1.8 M58 37.4 l0.8 1.6" stroke-width="0.6"/>
<path d="M29 49.4 h6 M47.8 49.4 h6 M30.6 51 v-1.6 M33 51 v-1.6 M49.4 51 v-1.6 M52 51 v-1.6" stroke-width="0.4"/>
<path d="M4 51 H60" stroke-width="0.6"/><path d="M8 54 h12 M30 54 h16 M14 57 h14 M42 57 h12" stroke-width="0.4"/>`),

  rhinoceros: svg(64, `<path d="M12 30 Q14 22.6 24 21.4 Q40 18.4 50 22 Q57 25.6 56 34 Q56 38 53 40 L53.2 50 H47.6 L47.2 42 Q40 43 33 42 L33 50 H27.6 L27.2 41 Q22 40 19 38 Q14 40 9.4 38.4 Q6 36.6 6.2 33 Z" ${wash(GREY, 0.7)}/>
<path d="M14 36.6 Q30 40.6 55.4 36.6 Q55 38.6 53 40 L53.2 50 H47.6 L47.2 42 Q40 43 33 42 L33 50 H27.6 L27.2 41 Q22 40 19 38 Q14 40 9.4 38.4 Z" fill="url(#h)" stroke="none"/>
<path d="M6.8 33.4 Q4.4 27.6 5.6 21.4 Q8.6 27.6 10.6 31" fill="${PAPER}" stroke-width="0.6"/>
<path d="M25.6 21.4 L27.6 15.4 L30 20.8" fill="${PAPER}" stroke-width="0.5"/>
<path d="M17.4 23.4 l-1.6 -4.2 l3.6 3.2" stroke-width="0.5"/>
<path d="M24 21.4 Q21.6 31 25 41 M46 20.4 Q44 31 47 42 M24.6 30 Q35 27.6 45.4 30" stroke-width="0.7"/>
<path d="M26 24 Q35 21.4 45 23.4" stroke-width="0.4"/>
<g fill="${INK}" stroke="none"><circle cx="29" cy="33" r="0.5"/><circle cx="32" cy="33.6" r="0.5"/><circle cx="35" cy="34" r="0.5"/><circle cx="38" cy="34" r="0.5"/><circle cx="41" cy="33.6" r="0.5"/><circle cx="30.6" cy="36.4" r="0.5"/><circle cx="33.6" cy="37" r="0.5"/><circle cx="36.6" cy="37.2" r="0.5"/><circle cx="39.6" cy="37" r="0.5"/><circle cx="49" cy="28" r="0.5"/><circle cx="51.6" cy="30.6" r="0.5"/><circle cx="49.6" cy="33" r="0.5"/><circle cx="19" cy="27" r="0.5"/><circle cx="21" cy="30" r="0.5"/></g>
<circle cx="13" cy="28.6" r="0.75" fill="${INK}" stroke="none"/>
<path d="M56 30 Q59 33 58 37.6" stroke-width="0.6"/>
<path d="M4 50 H60" stroke-width="0.6"/><path d="M8 53 h12 M30 53 h16 M14 56 h14 M42 56 h12" stroke-width="0.4"/>`),

  lion: svg(64, `<path d="M19.4 28.6 Q30 24.6 44 26 Q52 27 53 33 Q54 38 52 41 L53 50 H48.4 L48 42.4 Q42 43.4 36 42.4 L35.4 50 H30.8 L30.4 41.4 Q26.4 40.6 24.4 38.4 L24.2 50 H19.6 L19.4 38.4 Q17.2 36 17 32 Z" ${wash(GOLD, 0.7)}/>
<path d="M19.6 36.6 Q34 40.4 53.4 37 Q53.6 39.6 52 41 L53 50 H48.4 L48 42.4 Q42 43.4 36 42.4 L35.4 50 H30.8 L30.4 41.4 Q26.4 40.6 24.4 38.4 L24.2 50 H19.6 Z" fill="url(#h)" stroke="none"/>
<path d="M13.6 14.4 q3 -1.4 5.2 0.8 q3 0.2 3.2 3.2 q2.2 2 1 4.6 q2 2.2 0 4.6 q1 3 -2 4 q-0.8 3 -4 2.2 q-2 2.2 -4.6 0.2 q-3 1 -4 -2 q-3 -1 -2 -4 q-2 -2.2 0 -4.6 q-1 -3 2 -4 q1 -3 4 -2.2 q0.8 -1 2.2 -0.8 Z" ${wash(UMBER, 0.75)}/>
<path d="M19 18 q2 3 1 6 M20.6 22 q1.4 3 0 6 M18 27 q1 2.6 -1 5 M11 16.6 q-2 3 -1.6 6" stroke-width="0.4"/>
<path d="M8.6 24 Q8.6 19.6 12.6 19.6 Q16.6 19.6 16.6 24 L15.6 29 Q13.6 31.2 10.8 30.2 L8.2 27.4 Z" ${wash(GOLD, 0.85)}/>
<circle cx="11" cy="23" r="0.7" fill="${INK}" stroke="none"/><circle cx="14.4" cy="23" r="0.7" fill="${INK}" stroke="none"/>
<path d="M11.4 26.6 h2 l-1 1.2 z M12.4 27.8 v1 M10.8 29.2 Q12.4 30 14 29.2" stroke-width="0.45"/>
<path d="M53 32 Q60 30.6 58.4 22.6 Q57.6 19.6 59.6 17.4" stroke-width="0.7"/>
<path d="M59.6 17.4 q2 -1 2.4 1.4 q-1.4 1.6 -3.4 0.8 z" ${wash(UMBER, 0.9)} stroke-width="0.5"/>
<path d="M19.6 49.4 h4.6 M30.8 49.4 h4.6 M48.4 49.4 h4.6" stroke-width="0.4"/>
<path d="M4 50 H60" stroke-width="0.6"/><path d="M8 53 h12 M30 53 h16 M14 56 h14 M42 56 h12" stroke-width="0.4"/>`),

  beaver: svg(64, `<path d="M42 44 Q51 38 61 39 Q63 41 61 43 Q51 45.6 42 46 Z" fill="${PAPER}"/>
<path d="M42 44 Q51 38 61 39 Q63 41 61 43 Q51 45.6 42 46 Z" fill="url(#x)" stroke-width="0.6"/>
<path d="M10 37 Q10 29.6 18 27.4 Q30 24 40 30 Q47 34.4 44.4 42 Q40 46 28 46 Q16 46 12 43 Z" ${wash(UMBER, 0.75)}/>
<path d="M14 41 Q28 44 44.6 40 Q44.4 41 44.4 42 Q40 46 28 46 Q16 46 12 43 Z" fill="url(#h)" stroke="none"/>
<path d="M14 30 Q8.6 29.4 5.4 33.4 Q4 36 6 37 L10 37.6 Q12 37 13.4 35 Z" ${wash(UMBER, 0.85)}/>
<path d="M5.6 36.4 h1.6 v2 h-1.6 z" fill="${PAPER}" stroke-width="0.4"/>
<circle cx="9" cy="32.6" r="0.6" fill="${INK}" stroke="none"/><path d="M11.6 29.4 q0.6 -1.6 2 -0.6" stroke-width="0.5"/>
<path d="M20 30 l1.4 1.6 M25 28.4 l1.4 1.6 M30 28.4 l1.4 1.6 M35 30 l1.4 1.6 M18 35 l1.4 1.6 M23 34 l1.4 1.6 M28 33.4 l1.4 1.6 M33 34 l1.4 1.6 M38 35.4 l1.4 1.6" stroke-width="0.4"/>
<path d="M16 44 l-1 3 h3 M36 44.6 l1 2.6 h3" stroke-width="0.7"/>
<path d="M2 48 H62" stroke-width="0.6"/>
<path d="M48 47.6 V40 L50 38 L52 40.4 V47.6 Z" ${wash(OCHRE, 0.6)} stroke-width="0.5"/>
<path d="M48 40.4 Q50 42.4 52 40.4" stroke-width="0.4"/>
<path d="M4 52 q3 -1.4 6 0 t6 0 t6 0 t6 0 M36 52 q3 -1.4 6 0 t6 0 t6 0 t6 0" stroke="${BLUE}" stroke-width="0.6"/>
<path d="M8 55.4 h12 M28 55.4 h14 M48 55.4 h10" stroke-width="0.4"/>`),

  llama: svg(64, `<path d="M28.6 41.4 L28.2 52 M32 42 L31.8 52 M44 41.6 L44.4 52 M47.4 40.6 L48 52" stroke-width="2.2"/>
<path d="M28.6 41.4 L28.2 52 M32 42 L31.8 52 M44 41.6 L44.4 52 M47.4 40.6 L48 52" stroke="#efe2c4" stroke-width="0.9"/>
<path d="M24 31 Q34 27.4 46 29 Q52.6 30.6 51.4 37 Q50.6 41.6 46 42 Q38 43.4 30 42 Q24.4 40.6 24 36 Z M24 36 Q20.4 29 20.6 21 Q20.8 16.4 17.6 16.2 L13 17 Q10.6 18.2 12 20.4 L16.6 21.2 Q17 26 17.4 30 Q19.6 35 24 36 Z" fill="#efe2c4"/>
<path d="M24 31 Q34 27.4 46 29 Q52.6 30.6 51.4 37 Q50.6 41.6 46 42 Q38 43.4 30 42 Q24.4 40.6 24 36 Z M24 36 Q20.4 29 20.6 21 Q20.8 16.4 17.6 16.2 L13 17 Q10.6 18.2 12 20.4 L16.6 21.2 Q17 26 17.4 30 Q19.6 35 24 36 Z" ${wash(OCHRE, 0.35)}/>
<path d="M26 39 Q38 41.6 51 38 Q50.6 41.6 46 42 Q38 43.4 30 42 Q25.6 41 26 39 Z" fill="url(#h)" stroke="none"/>
<path d="M30 29.6 Q37 28.2 44 29 L44.6 36 Q37 37.4 29.6 36.4 Z" ${wash(ROSE, 0.8)} stroke-width="0.6"/>
<path d="M30 32 Q37 30.6 44.2 31.4 M29.8 34.2 Q37 33 44.4 33.6" stroke="${GOLD}" stroke-width="0.9"/>
<path d="M17.4 16.2 l-0.4 -4 l2 3.6 M19.4 16.8 l0.6 -3.8 l1 4" stroke-width="0.55"/>
<circle cx="15.6" cy="18.2" r="0.6" fill="${INK}" stroke="none"/>
<path d="M51 33 q2.6 0 2.4 3.4" stroke-width="0.6"/>
<path d="M19.6 23 q1 0.6 0 1.4 M19.8 27 q1 0.6 0 1.4 M47.6 37 q1 0.6 0 1.4 M26 37 q1 0.6 0 1.4" stroke-width="0.4"/>
<path d="M4 52 H60" stroke-width="0.6"/><path d="M8 55 h12 M30 55 h16 M14 58 h14 M42 58 h12" stroke-width="0.4"/>`),

  palm: svg(64, `<path d="M30 56 Q29 40 33 24 L35.6 24.4 Q32.6 40 34 56 Z" ${wash(UMBER, 0.6)}/>
<path d="M33 56 Q32 40 35 24.4 L35.6 24.4 Q32.6 40 34 56 Z" fill="url(#h)" stroke="none"/>
<path d="M30 52 h3.8 M30 48 h3.6 M30.2 44 h3.6 M30.6 40 h3.4 M31 36 h3.4 M31.6 32 h3.2 M32.2 28 h3" stroke-width="0.45"/>
${[[-150, 18], [-120, 20], [-75, 16], [-30, 20], [-5, 18], [40, 17], [-170, 14]].map(([a, len]) => {
    const t = (a * Math.PI) / 180;
    const x0 = 34.4;
    const y0 = 24;
    const x1 = x0 + len * Math.cos(t);
    const y1 = y0 + len * Math.sin(t) * 0.7 + 6;
    const mx = x0 + len * 0.55 * Math.cos(t);
    const my = y0 + len * 0.55 * Math.sin(t) * 0.7 - 3;
    const nx = -Math.sin(t) * 3;
    const ny = Math.cos(t) * 3;
    const f = (v) => v.toFixed(1);
    return `<path d="M${x0} ${y0} Q${f(mx + nx)} ${f(my + ny)} ${f(x1)} ${f(y1)} Q${f(mx - nx)} ${f(my - ny)} ${x0} ${y0} Z" ${wash(GREEN, 0.75)} stroke-width="0.5"/>
<path d="M${x0} ${y0} Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}" stroke-width="0.45"/>`;
  }).join('\n')}
<circle cx="33" cy="26.4" r="1.6" ${wash(UMBER, 0.85)} stroke-width="0.5"/><circle cx="36" cy="26.8" r="1.6" ${wash(UMBER, 0.85)} stroke-width="0.5"/>
<path d="M14 56 Q32 52 50 56 Z" ${wash(OCHRE, 0.5)} stroke-width="0.6"/>
<path d="M10 59 h12 M28 59 h14 M18 62 h12 M38 62 h12" stroke-width="0.4"/>`),

  sugar_cane: svg(64, `${[[10, 52, 14, 0.7], [15, 52, 8, -0.4], [20, 52, 12, 0.2], [25, 52, 6, 0.6], [30, 52, 11, -0.3]].map(([x, base, top, lean]) => {
    const nodes = [];
    for (let y = base - 6; y > top + 2; y -= 6) nodes.push(`M${(x + (base - y) * lean * 0.08 - 1.2).toFixed(1)} ${y} h2.4`);
    const tx = (x + (base - top) * lean * 0.08).toFixed(1);
    return `<path d="M${x} ${base} L${tx} ${top}" stroke="${INK}" stroke-width="2.2"/>
<path d="M${x} ${base} L${tx} ${top}" stroke="#c8d49a" stroke-width="1"/>
<path d="${nodes.join(' ')}" stroke-width="0.5"/>
<path d="M${tx} ${top} Q${(+tx - 6).toFixed(1)} ${top + 2} ${(+tx - 9).toFixed(1)} ${top + 8} M${tx} ${top} Q${(+tx + 6).toFixed(1)} ${top + 2} ${(+tx + 9).toFixed(1)} ${top + 9} M${tx} ${top} Q${tx} ${top - 4} ${(+tx + 2).toFixed(1)} ${top - 7} M${x} ${base - 14} Q${x - 6} ${base - 18} ${x - 8} ${base - 12} M${x} ${base - 20} Q${x + 6} ${base - 25} ${x + 9} ${base - 19}" stroke="${GREEN}" stroke-width="1.1"/>`;
  }).join('\n')}
<path d="M38 52 V38 H58 V52 Z" fill="${PAPER}"/>
<path d="M52 38 H58 V52 H52 Z" fill="url(#h)" stroke="none"/>
<path d="M36 39 L48 30 L60 39 Z" ${wash(OCHRE, 0.8)}/><path d="M48 30 L60 39 H54 Z" fill="url(#h)" stroke="none"/>
<path d="M39 34 L44 31 M42 35.6 L50 30.6 M45 37 L53 32.4" stroke-width="0.35"/>
<path d="M42 52 V45 H46 V52 M50 42 h3 v3 h-3 z" fill="${INK}" fill-opacity="0.7" stroke-width="0.5"/>
<path d="M55 32 V26 H57.4 V34 M56.2 26 Q54 21 57 18 Q60 15 58 11" stroke-width="0.6"/>
<path d="M56.2 24 Q53.6 20 56.6 17" stroke="${GREY}" stroke-width="1.2"/>
<path d="M4 52 H62" stroke-width="0.6"/><path d="M6 55 h14 M26 55 h12 M44 55 h14 M12 58 h14 M34 58 h12" stroke-width="0.4"/>`),

  spice_tree: svg(64, `<path d="M30 54 Q31 44 29 36 L35 36 Q33 44 34 54 Z" ${wash(UMBER, 0.65)}/>
<path d="M32.6 36 H35 Q33 44 34 54 H32.4 Q32 44 32.6 36 Z" fill="url(#h)" stroke="none"/>
<path d="M30 40 L24 33 M34 41 L41 33" stroke-width="0.8"/>
<path d="M14 30 q-4 -6 2 -10 q0 -7 8 -7 q3 -6 10 -4 q6 -3 10 2 q8 0 8 8 q5 4 1 10 q2 6 -5 8 q-3 5 -10 3 q-5 3 -10 0 q-7 2 -10 -3 q-6 -1 -4 -7 Z" ${wash(GREEN, 0.7)}/>
<path d="M44 11 q8 0 8 8 q5 4 1 10 q2 6 -5 8 q-3 5 -10 3 q4 -4 3 -10 q4 -4 1 -9 q2 -6 2 -10 Z" fill="url(#h)" stroke="none"/>
<path d="M20 22 q2 -2 4 0 M28 16 q2 -2 4 0 M38 15 q2 -2 4 0 M24 30 q2 -2 4 0 M34 25 q2 -2 4 0 M44 22 q2 -2 4 0 M17 32 q2 -2 4 0 M30 35 q2 -2 4 0" stroke-width="0.45"/>
<g ${wash(ROSE, 0.95)} stroke-width="0.4"><circle cx="22" cy="18" r="1.3"/><circle cx="31" cy="20.6" r="1.3"/><circle cx="40" cy="19" r="1.3"/><circle cx="26" cy="26" r="1.3"/><circle cx="38" cy="29" r="1.3"/><circle cx="46" cy="27" r="1.3"/><circle cx="19" cy="27" r="1.3"/><circle cx="33" cy="12.6" r="1.3"/><circle cx="48" cy="17" r="1.3"/></g>
<path d="M41 54 L42.4 47 H51.6 L53 54 Z" ${wash(OCHRE, 0.75)}/>
<path d="M42 49.4 H52 M41.6 51.8 H52.4 M44 47 V54 M47 47 V54 M50 47 V54" stroke-width="0.35"/>
<g ${wash(ROSE, 0.95)} stroke="none"><circle cx="44" cy="46.4" r="1.1"/><circle cx="46.6" cy="45.8" r="1.1"/><circle cx="49.4" cy="46.2" r="1.1"/></g>
<path d="M6 54 H58" stroke-width="0.6"/><path d="M10 57 h12 M28 57 h12 M44 57 h10 M16 60 h14" stroke-width="0.4"/>`),

  mountains: svg(64, `${[[18, 22, 16], [44, 26, 14], [32, 14, 15], [8, 32, 8], [56, 34, 7]].map(([x, top, w]) => {
    const base = 48;
    return `<path d="M${x - w} ${base} Q${x - w * 0.45} ${top + 2} ${x} ${top} Q${x + w * 0.45} ${top + 2} ${x + w} ${base} Z" fill="${PAPER}"/>
<path d="M${x - w} ${base} Q${x - w * 0.45} ${top + 2} ${x} ${top} Q${x + w * 0.45} ${top + 2} ${x + w} ${base} Z" ${wash(OCHRE, 0.5)}/>
<path d="M${x} ${top} Q${x + w * 0.45} ${top + 2} ${x + w} ${base} H${x + w * 0.15} Q${x + w * 0.25} ${top + (base - top) * 0.5} ${x} ${top} Z" fill="url(#h)" stroke="none"/>
<path d="M${x} ${top} Q${x + w * 0.25} ${top + (base - top) * 0.5} ${x + w * 0.15} ${base}" stroke-width="0.5"/>`;
  }).join('\n')}
<path d="M4 50 h4 l1 -3 l1 3 h6 M50 50 h4 l1 -3 l1 3 h4" stroke-width="0.5"/>
<path d="M4 48 H60" stroke-width="0.6"/><path d="M8 51 h14 M28 51 h12 M44 51 h12 M16 54 h12 M34 54 h12" stroke-width="0.4"/>`),

  fort: starFort(),

  forest: svg(64, `${[[14, 44, 'c'], [26, 40, 'd'], [40, 42, 'c'], [52, 45, 'd'], [20, 51, 'd'], [34, 52, 'c'], [46, 53, 'c']].map(([x, y, kind]) => {
    const trunk = `<path d="M${x} ${y} V${y + 5}" stroke-width="1"/>`;
    if (kind === 'c') {
      return `${trunk}<path d="M${x} ${y - 16} L${x - 5} ${y - 6} H${x - 2.6} L${x - 7} ${y + 1} H${x + 7} L${x + 2.6} ${y - 6} H${x + 5} Z" ${wash(GREEN, 0.75)}/>
<path d="M${x} ${y - 16} L${x + 5} ${y - 6} H${x + 2.6} L${x + 7} ${y + 1} H${x} Z" fill="url(#h)" stroke="none"/>`;
    }
    return `${trunk}<path d="M${x - 7} ${y - 3} q-2 -5 2 -7 q0 -5 5 -5 q5 0 5 5 q4 2 2 7 q-2 3 -7 3 q-5 0 -7 -3 Z" ${wash(GREEN, 0.65)}/>
<path d="M${x + 1} ${y - 15} q5 0 5 5 q4 2 2 7 q-2 3 -7 3 q3 -4 2 -8 q1 -4 -2 -7 Z" fill="url(#h)" stroke="none"/>`;
  }).join('\n')}
<path d="M4 58 H60" stroke-width="0.6"/><path d="M8 61 h14 M28 61 h12 M44 61 h12" stroke-width="0.4"/>`),

  yurt: svg(64, `<path d="M12 50 V36 H44 V50 Z" fill="${PAPER}"/>
<path d="M12 50 V36 H44 V50 Z" fill="url(#x)" stroke-width="0.7"/>
<path d="M12 36 H44" stroke-width="1.2"/><path d="M12 43 H44" stroke="${ROSE}" stroke-width="1.4"/>
<path d="M10 36.4 Q12 26 24 21 H32 Q44 26 46 36.4 Z" ${wash(OCHRE, 0.55)}/>
<path d="M32 21 Q44 26 46 36.4 H38 Q37 27 32 21 Z" fill="url(#h)" stroke="none"/>
<path d="M24 21 Q26 18.6 28 18.6 Q30 18.6 32 21 M16 32 Q22 24 26 21 M22 35 Q25 26 27 21 M34 35 Q31 26 29 21 M40 32 Q34 24 30 21" stroke-width="0.4"/>
<path d="M28 18.6 Q26 12 29 8 Q32 4 29 1" stroke="${GREY}" stroke-width="1.2"/>
<path d="M24 50 V40.6 H31 V50 Z" ${wash(ROSE, 0.85)}/><path d="M27.5 40.6 V50" stroke-width="0.4"/>
<path d="M52 50 V34 M50 36 H54" stroke-width="0.8"/>
<path d="M52 36 Q50 30 53 26 Q55 23 54 20" stroke="${BLUE}" stroke-width="0.6"/>
<path d="M4 50 H60" stroke-width="0.6"/><path d="M8 53 h12 M28 53 h14 M46 53 h10 M16 56 h14 M36 56 h12" stroke-width="0.4"/>
<path d="M6 50 q1 -2 2 0 q1 -2 2 0 M56 50 q1 -2 2 0 q1 -2 2 0" stroke="${GREEN}" stroke-width="0.6"/>`),
};

/** The sea pattern: engraved stipple on a pale green-grey sea (64×64, tiles without seams). */
export const SEA = (() => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const dots = [];
  for (let i = 0; i < 70; i++) {
    const x = (rand() * 64).toFixed(1);
    const y = (rand() * 64).toFixed(1);
    const r = (0.28 + rand() * 0.22).toFixed(2);
    dots.push(`<circle cx="${x}" cy="${y}" r="${r}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#dfe4d6"/><g fill="${INK}" fill-opacity="0.32">${dots.join('')}</g></svg>`;
})();
