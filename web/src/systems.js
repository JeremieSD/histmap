// Globe menu groups: bodies by planetary system, in order of distance from the Sun.
const SYSTEMS = [
  { label: 'Earth & Moon', slugs: ['earth', 'moon'] },
  { label: 'Inner planets', slugs: ['mercury', 'venus'] },
  { label: 'Mars & its moons', slugs: ['mars', 'phobos', 'deimos'] },
  { label: 'Asteroids & dwarf planets', slugs: ['ceres', 'vesta', 'lutetia', 'ida', 'mathilde', 'gaspra'] },
  { label: 'Jupiter & its moons', slugs: ['jupiter', 'io', 'europa', 'ganymede', 'callisto', 'amalthea'] },
  { label: "Saturn's moons", slugs: ['titan', 'enceladus', 'mimas', 'tethys', 'dione', 'rhea', 'iapetus', 'phoebe'] },
  { label: "Uranus's moons", slugs: ['miranda', 'ariel', 'umbriel', 'titania', 'oberon'] },
  { label: "Neptune's moons", slugs: ['triton', 'proteus'] },
  { label: 'Pluto & Charon', slugs: ['pluto', 'charon'] },
];

/** Groups in solar-system order; inside a group, Earth first, then the largest item count. */
export function groupBySystem(globes) {
  const byCount = (a, b) => (a.slug === 'earth' ? -1 : b.slug === 'earth' ? 1 : b.count - a.count);
  const out = SYSTEMS
    .map((s) => ({ label: s.label, globes: globes.filter((g) => s.slugs.includes(g.slug)).sort(byCount) }))
    .filter((s) => s.globes.length > 0);
  const known = new Set(SYSTEMS.flatMap((s) => s.slugs));
  const rest = globes.filter((g) => !known.has(g.slug)).sort(byCount);
  if (rest.length) out.push({ label: 'Other bodies', globes: rest });
  return out;
}
