// Mappa mundi motifs (era-styles spec 5.2): flat red, blue, green and gold, strong black outlines,
// no perspective. Starter set; Task 9 draws the full set.

const LINE = 'stroke="#111111" stroke-width="2" stroke-linejoin="round"';
const RED = '#b8242a';
const BLUE = '#1f4e9c';
const GOLD = '#d9a93a';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  castle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${LINE}>
<path d="M20 58 V34 H24 V30 H28 V34 H36 V30 H40 V34 H44 V58 Z" fill="${GOLD}"/>
<rect x="8" y="22" width="14" height="36" fill="${RED}"/>
<rect x="42" y="22" width="14" height="36" fill="${RED}"/>
<path d="M6 22 L15 4 L24 22 Z M40 22 L49 4 L58 22 Z" fill="${BLUE}"/>
<path d="M27 58 V48 Q32 41 37 48 V58 Z" fill="#111111"/>
<path d="M13 30 V36 M17 30 V36 M47 30 V36 M51 30 V36" stroke-width="2.5"/>
</svg>`,
  cog: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${LINE}>
<path d="M32 38 V6"/>
<path d="M32 6 L44 9 L32 12 Z" fill="${RED}"/>
<rect x="19" y="12" width="26" height="22" fill="#f2e6c8"/>
<path d="M25 13 V33 M39 13 V33" stroke="${RED}" stroke-width="5"/>
<rect x="19" y="12" width="26" height="22" fill="none"/>
<path d="M6 36 H58 Q54 50 32 50 Q10 50 6 36 Z" fill="#8b5a2b"/>
<path d="M4 58 Q10 52 16 58 Q22 52 28 58 Q34 52 40 58 Q46 52 52 58 Q58 52 62 58 Z" fill="${BLUE}"/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
