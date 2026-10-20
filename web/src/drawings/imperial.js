// Imperial atlas motifs (era-styles spec 5.2): very small, precise steel-engraving symbols.
// Starter set; Task 11 draws the full set.

const STEEL = 'fill="none" stroke="#1a1a1a" stroke-width="1.2" stroke-linejoin="round"';
const SMOKE = 'stroke="#6b6b6b" stroke-width="2"';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  steamship: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${STEEL}>
<path d="M6 38 H58 L52 46 H12 Z" fill="#1a1a1a"/>
<rect x="18" y="32" width="26" height="6" fill="#ffffff"/>
<rect x="28" y="20" width="6" height="12" fill="#1a1a1a"/>
<path d="M14 38 V16 M50 38 V18"/>
<path d="M31 18 Q34 12 40 12 Q46 12 48 8" ${SMOKE}/>
<path d="M4 50 H60" stroke-width="0.6"/>
</svg>`,
  railway: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${STEEL}>
<path d="M4 46 H60" stroke-width="1.6"/>
<path d="M8 46 V50 M16 46 V50 M24 46 V50 M32 46 V50 M40 46 V50 M48 46 V50 M56 46 V50"/>
<path d="M14 40 V28 H40 V22 H50 V40 Z" fill="#1a1a1a"/>
<rect x="18" y="20" width="5" height="8" fill="#1a1a1a"/>
<path d="M50 40 H56 L52 34"/>
<circle cx="20" cy="41" r="4" fill="#ffffff"/>
<circle cx="32" cy="41" r="4" fill="#ffffff"/>
<circle cx="44" cy="41" r="4" fill="#ffffff"/>
<path d="M20 18 Q18 12 24 10 Q30 8 32 4" ${SMOKE}/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
