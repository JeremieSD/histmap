// Blaeu motifs (era-styles spec 5.2): fine engraving lines with cross-hatching and a light
// watercolour wash. Starter set; Task 7 draws the full set.

const INK = 'fill="none" stroke="#2b2118" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  galleon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${INK}>
<path d="M6 36 L12 46 H48 L58 34 L50 36 H20 L14 30 L6 32 Z" fill="#c9a36a" fill-opacity="0.6"/>
<path d="M14 40 H52 M13 43 H50" stroke-width="0.5"/>
<path d="M18 37 L16 45 M22 37 L20 45 M26 37 L24 45 M30 37 L28 45 M34 37 L32 45 M38 37 L36 45 M42 37 L40 45 M46 37 L44 45" stroke-width="0.4"/>
<path d="M20 36 V10 M34 36 V6 M48 35 V14"/>
<path d="M14 14 Q20 18 26 14 V24 Q20 28 14 24 Z M27 9 Q34 13 41 9 V21 Q34 25 27 21 Z M27 23 Q34 27 41 23 V31 Q34 34 27 31 Z M43 17 Q48 20 53 17 V26 Q48 29 43 26 Z" fill="#f6efdf"/>
<path d="M34 6 L42 8 L34 10" fill="#d77f7f"/>
<path d="M4 52 q5 -2 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 M10 57 q5 -2 10 0 t10 0 t10 0 t10 0" stroke-width="0.6"/>
</svg>`,
  castle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${INK}>
<path d="M8 54 L16 40 H48 L56 54 Z" fill="#86ad6c" fill-opacity="0.45"/>
<path d="M14 42 V22 H22 V42 M42 42 V22 H50 V42 M22 42 V28 H42 V42" fill="#f3e9d2"/>
<path d="M14 22 L18 14 L22 22 M42 22 L46 14 L50 22 M24 28 L32 16 L40 28" fill="#d77f7f" fill-opacity="0.55"/>
<path d="M15 26 L21 32 M15 30 L21 36 M15 34 L21 40 M43 26 L49 32 M43 30 L49 36 M43 34 L49 40" stroke-width="0.4"/>
<path d="M29 42 V36 Q32 33 35 36 V42"/>
<path d="M12 48 H20 M44 48 H52 M18 52 H46" stroke-width="0.5"/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
