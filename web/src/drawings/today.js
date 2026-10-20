// Today motifs (era-styles spec 5.2): gilt line art on the dark "Celestial atlas" style, few
// drawings. One even gilt line like the borders and coasts, finer gilt lines for detail, a faint
// gilt tint on a few faces, small stars for the space age, and a soft dark halo under the lines
// so that a drawing stays clear where a border or a coast runs through it.

const GILT = '#c9a54a';
const SHADE = '#3a2c1f'; // a little darker than the land: hides lines behind a front shape
const FINE = 'stroke-width="0.7"';
const TINT = `fill="${GILT}" fill-opacity="0.16"`;

/** A soft dark halo under the drawing (dilated alpha, blurred). */
const DEFS = `<defs><filter id="halo" x="-15%" y="-15%" width="130%" height="130%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="d"/><feGaussianBlur in="d" stdDeviation="1" result="b"/><feFlood flood-color="#120d08" flood-opacity="0.6"/><feComposite in2="b" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;

/** An SVG document on a `size`×`size` view box with the gilt line defaults. */
const svg = (body, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="${GILT}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
${DEFS}<g filter="url(#halo)">
${body}
</g></svg>`;

/** A small four-point star at (x, y) of arm length r. */
const star = (x, y, r = 1.6) => `<path d="M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}" stroke-width="0.7"/>`;

/** A row of small waves at y from x1 to x2 (4-unit waves). */
function waves(y, x1, x2) {
  let d = `M${x1} ${y}`;
  for (let x = x1; x + 4 <= x2; x += 4) d += 'q1 -1.2 2 0t2 0';
  return `<path d="${d}" ${FINE}/>`;
}

/** A wind turbine: tower foot at (x, base), hub `h` above it, blades turned by `a` degrees. */
function turbine(x, base, h, a) {
  const hub = base - h;
  const len = h * 0.46;
  let blades = '';
  for (let k = 0; k < 3; k++) {
    const r = ((a + k * 120) * Math.PI) / 180;
    const [sx, sy] = [Math.sin(r), -Math.cos(r)];
    const p = (along, side) => `${(x + along * sx - side * sy).toFixed(1)} ${(hub + along * sy + side * sx).toFixed(1)}`;
    // A thin tapered blade, a little wider near the hub.
    blades += `M${p(1, -0.8)}L${p(len * 0.3, -0.9)}L${p(len, 0)}L${p(len * 0.3, 0.5)}L${p(1, 0.5)}Z`;
  }
  return `<path d="M${x - 0.8} ${base}L${x - 0.3} ${hub + 1.5}M${x + 0.8} ${base}L${x + 0.3} ${hub + 1.5}" stroke-width="0.8"/>
<path d="${blades}" fill="${GILT}" stroke-width="0.4"/><circle cx="${x}" cy="${hub}" r="1.2" fill="${GILT}" stroke="none"/>`;
}

/** A row of solar panels in perspective: top edge at y, bottom edge from x1 to x2, n panels. */
function panels(y, x1, x2, n) {
  let div = '';
  for (let k = 1; k < n; k++) div += `M${(x1 + (k * (x2 - x1)) / n).toFixed(1)} ${y + 6}l3 -6`;
  return `<path d="M${x1} ${y + 6}L${x1 + 3} ${y}H${x2 + 3}L${x2} ${y + 6}Z" ${TINT}/>
<path d="${div}M${x1 + 1.5} ${y + 3}H${x2 + 1.5}M${x1 + 3} ${y + 6}v3M${x2 - 3} ${y + 6}v3" ${FINE}/>`;
}

/** A canopy crown (three bumps) on a base line at y, `w` wide, centred on x; filled to hide what is behind. */
function crown(x, y, w) {
  const b = w / 3;
  return `<path d="M${x - w / 2} ${y}a${b / 2} ${b * 0.6} 0 0 1 ${b} -${b * 0.15}a${b / 2} ${b * 0.7} 0 0 1 ${b} 0a${b / 2} ${b * 0.6} 0 0 1 ${b} ${b * 0.15}q-${w / 2} ${b * 0.5} -${w} 0Z" fill="${SHADE}"/>`;
}

/** The Burj Khalifa: its stepped setbacks as half-widths at heights (y), from the spire down. */
function burj() {
  const steps = [[13, 1.1], [19, 1.9], [25, 2.7], [31, 3.5], [37, 4.4], [43, 5.4], [49, 6.6]];
  const left = [[32, 3]];
  let w = 0.4;
  for (const [y, ww] of steps) {
    left.push([32 - w, y], [32 - ww, y]);
    w = ww;
  }
  left.push([32 - w, 58]);
  const right = left.slice(1).reverse().map(([x, y]) => [64 - x, y]);
  const outline = [...left, ...right].map(([x, y]) => `${+x.toFixed(1)} ${y}`).join('L');
  return `<path d="M${outline}Z" ${TINT}/>
<path d="M32 12V58M30 22V58M34 22V58" ${FINE}/>
<path d="M14 58H50M18 58V53H24V58M41 58V54H46V58" ${FINE}/>`;
}

/** Motifs by subject: SVG strings on a 64×64 view box. */
export default {
  // The Burj Khalifa, Dubai (2010).
  burj_khalifa: svg(burj()),
  // Pudong, Shanghai: the Oriental Pearl Tower, Jin Mao, the World Financial Center and the Shanghai Tower.
  pudong: svg(`<path d="M12 4V15.5"/><circle cx="12" cy="19" r="3.5" ${TINT}/>
<path d="M10.3 22L9.2 40.5M13.7 22L14.8 40.5"/><circle cx="12" cy="45" r="4.8" ${TINT}/><path d="M9 48.6L6.5 58M15 48.6L17.5 58"/>
<path d="M23 58V26H23.6V20H24.3V15H25V11L26 6L27 11V15H27.7V20H28.4V26H29V58"/><path d="M23 34H29M23 42H29M23 50H29" ${FINE}/>
<path d="M33.5 58V16Q34.5 9 37.5 5Q40.5 9 41.5 16V58"/><path d="M35.9 10.5H39.1L38.5 13.2H36.5Z" ${FINE}/>
<path d="M46.5 58C46 40 48 19 50.5 3L53.5 4C55.5 20 57.5 40 57 58" ${TINT}/><path d="M48 52C49 36 51 18 53.5 4" ${FINE}/>
<path d="M3 58H61"/>${waves(61.5, 8, 56)}`),
  // A hydroelectric gravity dam with its spillway gates (the Three Gorges, Itaipu).
  hydro_dam: svg(`<path d="M2 36Q6 18 13 26M51 26Q58 18 62 36" ${FINE}/>
${waves(23, 16, 48)}
<path d="M12 26H52L50 44H14Z" ${TINT}/><path d="M12 26H52"/>
<path d="M20 28V41M24 28V41M28 28V41M32 28V41M36 28V41M40 28V41M44 28V41" ${FINE}/>
<path d="M22 44q1.5 4 -1 8M30 44q1.5 4 -1 8M38 44q1.5 4 -1 8M46 44q1.5 4 -1 8" ${FINE}/>
${waves(56, 8, 56)}`),
  // An orbital launch site: a rocket with its boosters, the service tower and the stars.
  launch_site: svg(`${star(9, 10, 2)}${star(16, 20, 1.2)}${star(57, 9, 1.5)}${star(58, 28, 1)}
<path d="M25.5 52V18Q28 8 30.5 18V52Z" ${TINT}/><path d="M25.5 30H30.5M25.5 46H30.5" ${FINE}/>
<path d="M20.5 52V31Q22 26 23.5 31V52M32.5 52V31Q34 26 35.5 31V52"/>
<path d="M44 58V10M49 58V10M44 10H49M46.5 10V5"/>
<path d="M44 14L49 18L44 22L49 26L44 30L49 34L44 38L49 42L44 46L49 50L44 54M44 20H31M44 36H36" ${FINE}/>
<path d="M16 54H40M18 54V58M38 54V58M6 58H58"/>`),
  // A wind farm on land.
  wind_farm: svg(`${turbine(14, 55, 30, 10)}${turbine(33, 56, 40, 50)}${turbine(52, 55, 26, 85)}
<path d="M3 56Q18 53 33 56T61 55"/>`),
  // An offshore wind farm.
  offshore_wind: svg(`${turbine(15, 50, 28, 20)}${turbine(34, 50, 38, 65)}${turbine(53, 50, 26, 100)}
<path d="M13.5 50h3M32.5 50h3M51.5 50h3" stroke-width="2"/>
${waves(54, 4, 60)}${waves(59, 10, 54)}`),
  // A solar park under the sun.
  solar_park: svg(`<circle cx="50" cy="13" r="4.5" ${TINT}/>
<path d="M50 4V6.5M50 19.5V22M41 13H43.5M56.5 13H59M43.6 6.6L45.4 8.4M54.6 17.6L56.4 19.4M43.6 19.4L45.4 17.6M54.6 8.4L56.4 6.6" ${FINE}/>
${panels(27, 6, 40, 5)}${panels(37, 8, 48, 6)}${panels(47, 10, 56, 7)}
<path d="M4 58H60" ${FINE}/>`),
  // A container port: a ship under a gantry crane, and stacked boxes on the quay.
  container_port: svg(`<path d="M3 44H41L38 52H7Z"/><path d="M6 44V34H11V44M10 34V30H12.5V34" ${FINE}/>
<path d="M13 36H39V44H13Z" ${TINT}/><path d="M16.3 36V44M19.6 36V44M22.9 36V44M26.2 36V44M29.5 36V44M32.8 36V44M36.1 36V44M13 40H39" ${FINE}/>
<path d="M42 50V46H62"/><path d="M46 46V22M54 46V22"/>
<path d="M46 32H54M46 32L54 42M54 32L46 42" ${FINE}/>
<path d="M22 22H62M22 24.5H62"/><path d="M50 12L22 22M50 12L62 22M50 12V22" ${FINE}/>
<path d="M29 24.5h4v2h-4zM31 26.5V35" ${FINE}/>
<path d="M56 46V40H62M56 43H62M59 40V46" ${FINE}/>
${waves(55, 4, 40)}${waves(59, 10, 46)}`),
  // A container ship at sea.
  container_ship: svg(`<path d="M4 36H60Q59 41 55 45H9Z"/>
<path d="M7 36V24H14V36M8 27H13M10 24V20H13V24" ${FINE}/>
<path d="M16 28H56V36H16Z" ${TINT}/><path d="M20 28V36M24 28V36M28 28V36M32 28V36M36 28V36M40 28V36M44 28V36M48 28V36M52 28V36M16 32H56" ${FINE}/>
<path d="M55 45q3 -1 6 1" ${FINE}/>${waves(49, 4, 60)}${waves(54, 12, 52)}`),
  // The Suez Canal from above: a straight cut through the desert, a container ship in it.
  suez_canal: svg(`<g transform="rotate(-35 32 32)">
<path d="M-12 26H76M-12 38H76"/><path d="M-12 22H76M-12 42H76" ${FINE} stroke-dasharray="1 3"/>
<path d="M14 32Q16 28.5 22 28.5H44Q50 28.5 54 32Q50 35.5 44 35.5H22Q16 35.5 14 32Z" ${TINT}/>
<path d="M24 29.5V34.5M27 29.5V34.5M30 29.5V34.5M33 29.5V34.5M36 29.5V34.5M39 29.5V34.5M42 29.5V34.5M24 32H44M18 30.5V33.5H21V30.5Z" ${FINE}/>
<path d="M14 31L3 28M14 33L3 36" ${FINE}/></g>`),
  // The Panama Canal: a flight of locks with a ship in the middle chamber, hills behind.
  panama_canal: svg(`<path d="M2 22Q14 8 26 16Q40 6 62 14" ${FINE}/>
<path d="M2 44H22V36H42V28H62"/><path d="M2 56H62" ${FINE}/>
${waves(48, 4, 20)}${waves(40, 24, 40)}${waves(32, 44, 60)}
<path d="M22 36V56M42 28V56" stroke-width="2.2"/>
<path d="M26 40H39L37.5 45H27.5Z" ${TINT}/><path d="M27.5 40V34H31V40M31 40V36H38V40M32.75 36V40M34.5 36V40M36.25 36V40" ${FINE}/>`),
  // A polar research station: a radome, pods on stilts, a radio mast, the polar stars.
  research_station: svg(`${star(8, 12, 1.8)}${star(22, 8, 1.2)}${star(40, 14, 1)}
<path d="M3 50Q20 47 34 50T62 49"/>
<path d="M4 50A7 7 0 0 1 18 50" ${TINT}/><path d="M6 46L11 43L16 46M8 50L11 43L14 50" ${FINE}/>
<path d="M22 30H38V38H22ZM40 28H56V38H40Z" ${TINT}/><path d="M38 33H40M24.5 33h2M29 33h2M33.5 33h2M42.5 32h2M47 32h2M51.5 32h2" ${FINE}/>
<path d="M25 38V48M35 38V48M43 38V48M53 38V48M23 48h4M33 48h4M41 48h4M51 48h4" ${FINE}/>
<path d="M60 49V14M58 18H62M58.5 24H61.5"/>`),
  // A tropical rainforest: canopy crowns and one emergent tree.
  rainforest: svg(`${crown(12, 36, 18)}${crown(50, 34, 20)}${crown(30, 40, 22)}
<path d="M32 58V18M28.5 58Q31 54 32 48M35.5 58Q33 54 32 48M32 26L26 20M32 26L38 20" ${FINE}/>
${crown(32, 18, 24)}${crown(12, 52, 16)}${crown(52, 52, 18)}
<path d="M12 52V58M52 52V58M4 58H60" ${FINE}/>`),
  // A coral reef: branching and fan corals, a brain coral and fish under the waves.
  coral_reef: svg(`${waves(9, 6, 58)}${waves(14, 14, 50)}
<path d="M47 22q5 -4 10 0q-5 4 -10 0ZM47 22l-3 -2.5v5Z" ${FINE}/><path d="M12 30q3 -2.4 6 0q-3 2.4 -6 0ZM12 30l-2 -1.6v3.2Z" ${FINE}/>
<path d="M18 57V44M18 50L12 42V36M12 42L8 38M18 46L24 38V32M24 38L28 34M18 44V36L16 30"/>
<path d="M42 57V50M42 50Q30 44 33 32Q42 24 51 32Q54 44 42 50Z" ${TINT}/><path d="M42 50L36 34M42 50V29M42 50L48 34M35 40Q42 36 49 40" ${FINE}/>
<path d="M24 57Q24 50 30 50Q36 50 36 57" ${TINT}/><path d="M26 56q1 -3 2 0t2 0t2 0" ${FINE}/>
<path d="M4 58Q32 54 60 58"/>`),
  // The Great Wall over the ridges, with two watchtowers.
  great_wall: svg(`<path d="M2 28Q14 18 24 26Q36 14 50 24Q56 20 62 24" ${FINE}/>
<path d="M2 50Q10 44 16 38Q22 32 28 36Q36 42 44 34Q50 28 62 30"/>
<path d="M2 54Q10 48 16 42Q22 36 28 40Q36 46 44 38Q50 32 62 34"/>
<path d="M2 48.5Q10 42.5 16 36.5Q22 30.5 28 34.5Q36 40.5 44 32.5Q50 26.5 62 28.5" ${FINE} stroke-dasharray="1.2 1.6"/>
<path d="M12.5 41V30H19.5V41ZM40.5 37V26H47.5V37Z" fill="${SHADE}"/>
<path d="M12.5 30v-1.6h1.75v1.6h1.75v-1.6h1.75v1.6h1.75v-1.6M40.5 26v-1.6h1.75v1.6h1.75v-1.6h1.75v1.6h1.75v-1.6M15 41v-3a1 1 0 0 1 2 0v3M43 37v-3a1 1 0 0 1 2 0v3" ${FINE}/>`),
  // The pyramids of Giza.
  pyramid: svg(`${star(56, 10, 1.6)}${star(46, 6, 1)}
<path d="M2 52L11 38L20 52" fill="${SHADE}"/><path d="M11 38L13 52" ${FINE}/>
<path d="M34 52L47 26L60 52Z" fill="${SHADE}"/><path d="M47 26L60 52H51Z" ${TINT}/><path d="M47 26L51 52" ${FINE}/>
<path d="M6 52L26 14L46 52Z" fill="${SHADE}"/><path d="M26 14L46 52H31Z" ${TINT}/><path d="M26 14L31 52" ${FINE}/>
<path d="M2 52H62"/><path d="M8 56H24M32 58H54" ${FINE}/>`),
  // The Sydney Opera House on the harbour.
  opera_house: svg(`<path d="M10 46Q12 32 22 24Q20 35 26 46" ${TINT}/><path d="M20 46Q24 28 36 18Q33 33 40 46" ${TINT}/>
<path d="M34 46Q40 32 50 26Q47 37 52 46" ${TINT}/><path d="M46 46Q50 39 56 36Q54 41 56 46" ${TINT}/>
<path d="M15 46Q17 36 22 24M30 46Q30 32 36 18M43 46Q44 35 50 26" ${FINE}/>
<path d="M6 46H58L56 50H8Z"/>${waves(54, 6, 58)}${waves(58.5, 14, 50)}`),
  // A radio telescope under the stars.
  radio_telescope: svg(`${star(52, 8, 2)}${star(58, 22, 1.2)}${star(40, 5, 1)}${star(8, 8, 1.2)}
<path d="M10.7 34Q40 44.8 45.3 14" ${TINT}/><ellipse cx="28" cy="24" rx="20" ry="7" transform="rotate(-30 28 24)"/>
<path d="M14 26L23 15.3M38 13L23 15.3M31 35L23 15.3" ${FINE}/><circle cx="23" cy="15.3" r="1.3" fill="${GILT}" stroke="none"/>
<path d="M34 37L30 50M37 36L41 50M24 50H46V54H24ZM6 56H58"/>`),
  // A cable-stayed bridge over a strait.
  cable_bridge: svg(`<path d="M2 40H62M2 42.5H62"/><path d="M20 50V12M44 50V12" stroke-width="1.8"/>
<path d="M20 13L4 40M20 15L9 40M20 17L14 40M20 13L32 40M20 15L28 40M20 17L24 40M44 13L32 40M44 15L36 40M44 17L40 40M44 13L60 40M44 15L55 40M44 17L50 40" ${FINE}/>
<path d="M17 50H23M41 50H47"/>${waves(54, 4, 60)}${waves(58.5, 12, 52)}`),
  // A high-speed train on a viaduct.
  bullet_train: svg(`<path d="M4 42V32Q4 30 6 30H40Q55 30 62 40V42Z" ${TINT}/>
<path d="M8 34H44M6 38H58M46 33Q52 33 55 37M20 30L23 26L26 30" ${FINE}/>
<path d="M2 44H62M8 44V56M24 44V56M40 44V56M56 44V56"/><path d="M8 52Q16 46 24 52M24 52Q32 46 40 52M40 52Q48 46 56 52M2 58H62" ${FINE}/>`),
};

/** The sea pattern (an SVG string), or null for a plain sea (spec 5.4: none for Today). */
export const SEA = null;
