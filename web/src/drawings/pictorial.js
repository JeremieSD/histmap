// Pictorial motifs (era-styles spec 5.2): bold flat colours with black outlines, like the
// pictograms of "La Carta del Atlantico". Starter set; Task 8 draws the full set.

const LINE = 'stroke="#1d2433" stroke-width="2.2" stroke-linejoin="round"';
const RED = '#b3261e';
const CREAM = '#fdf6e3';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  steamship: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${LINE}>
<path d="M4 36 H60 L52 48 H12 Z" fill="#1d2433"/>
<path d="M12 44 H54" stroke="${RED}" stroke-width="3"/>
<rect x="14" y="28" width="36" height="8" fill="${CREAM}"/>
<rect x="20" y="22" width="24" height="6" fill="${CREAM}"/>
<rect x="24" y="10" width="7" height="12" fill="${RED}"/>
<rect x="35" y="10" width="7" height="12" fill="${RED}"/>
<path d="M24 14 H31 M35 14 H42" stroke-width="3"/>
<path d="M2 54 Q8 50 14 54 T26 54 T38 54 T50 54 T62 54" fill="none" stroke="${CREAM}"/>
</svg>`,
  plane: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${LINE}>
<path d="M6 30 L56 26 Q62 28 56 32 L6 34 Z" fill="#f2c14e"/>
<path d="M28 18 H40 L36 30 H32 Z M28 46 H40 L36 34 H32 Z" fill="${RED}"/>
<path d="M6 24 H12 L14 30 L8 31 Z M6 40 H12 L14 34 L8 33 Z" fill="${RED}"/>
<circle cx="50" cy="29" r="2" fill="#8ecae6"/>
<path d="M60 22 V36" stroke-width="2.5"/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
