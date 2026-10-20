// Today motifs (era-styles spec 5.2): gilt line art on the dark style, few drawings.
// Starter set; Task 12 draws the full set.

const GILT = 'fill="none" stroke="#c9a54a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  plane: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${GILT}>
<path d="M32 6 Q35 6 35 12 V26 L58 38 V42 L35 35 V50 L42 55 V58 L32 55 L22 58 V55 L29 50 V35 L6 42 V38 L29 26 V12 Q29 6 32 6 Z"/>
</svg>`,
  skyscraper: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${GILT}>
<path d="M32 4 V12 M27 12 H37 V20 H41 V58 H23 V20 H27 Z"/>
<path d="M27 20 V58 M32 20 V58 M37 20 V58" stroke-width="0.6"/>
<path d="M12 58 V34 H22 M42 40 H52 V58 M8 58 H56"/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
