// The speed budget of spec docs/superpowers/specs/2026-10-23-pre-tiled-borders-design.md (goal 1): an era change
// into any era takes at most 1.25 x the fixed today numbers of Plans H and I. Times in ms, content ready.
export const BUDGET = {
  era: { '1x': [208, 221], '4x': [556, 524], net20: [231, 223] }, // [first visit, revisit]
  yearChange: 150, // Early modern 1600 -> 1650 at CPU 1x
  dragFps: 120, // frame rate during a slider drag at CPU 1x (at least)
  coldLoadNet20: 1500, // cold load to ready at NET20 (the Plan I maximum was 1569)
};
