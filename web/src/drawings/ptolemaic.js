// Ptolemaic motifs (era-styles spec 5.2): thin brown pen lines, little or no colour.
// Starter set; Task 10 draws the full set.

const PEN = 'fill="none" stroke="#5a3b1e" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';

/** Motifs by subject: SVG strings on a 64×64 (or 128×128) view box. */
export default {
  trireme: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${PEN}>
<path d="M18 14 Q30 20 42 14 L42 30 Q30 35 18 30 Z" fill="#efe2c4"/>
<path d="M30 40 V10"/>
<path d="M4 32 L7 38 Q32 46 56 36 L61 29"/>
<path d="M12 41 L9 50 M18 42 L15 51 M24 43 L21 52 M30 43 L27 52 M36 43 L33 52 M42 42 L39 51 M48 41 L45 50"/>
<path d="M4 56 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0" stroke-width="0.8"/>
</svg>`,
  temple: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${PEN}>
<path d="M8 24 L32 11 L56 24 Z"/>
<path d="M28 20 H36" stroke-width="0.8"/>
<path d="M8 24 H56 M8 28 H56"/>
<path d="M13 28 V48 M15 28 V48 M21 28 V48 M23 28 V48 M29 28 V48 M31 28 V48 M33 28 V48 M35 28 V48 M41 28 V48 M43 28 V48 M49 28 V48 M51 28 V48" stroke-width="0.8"/>
<path d="M8 48 H56 M6 52 H58 M4 56 H60"/>
</svg>`,
};

/** The sea pattern (an SVG string), or null for a plain sea. */
export const SEA = null;
