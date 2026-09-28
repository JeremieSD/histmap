// Camera on globe change (spec 7): one slow turn; none with reduced motion.
const REST = { center: [0, 20], zoom: 1.5, bearing: 0, pitch: 0 };

export function globeChangeCamera(reducedMotion) {
  if (reducedMotion) return { start: { ...REST }, end: null };
  return {
    start: { ...REST, center: [-60, 20] },
    end: { center: [0, 20], zoom: 1.5, duration: 2500, easing: (t) => 1 - (1 - t) ** 3 },
  };
}
