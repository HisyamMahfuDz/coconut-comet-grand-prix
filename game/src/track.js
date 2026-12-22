// Palm Cove Circuit: a closed Catmull-Rom loop sampled into a centerline.
// Everything (physics, AI, laps, minimap) measures progress along these samples.
export const WORLD = { w: 2400, h: 1700 };
export const TRACK_HALF = 96;          // half the asphalt width, world units
export const SAMPLES = 720;            // centerline samples around the loop
export const TOTAL_LAPS = 3;

const CONTROL = [
  [820, 1400], [460, 1340], [350, 1010], [420, 620], [650, 385],
  [1000, 300], [1250, 465], [1505, 255], [1850, 300], [2055, 600],
  [1850, 855], [2055, 1150], [1800, 1400], [1400, 1455], [1150, 1225],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const CENTERLINE = (() => {
  const pts = [];
  const n = CONTROL.length;
  const per = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  while (pts.length < SAMPLES) pts.push(pts[pts.length - 1].slice());
  return pts.slice(0, SAMPLES);
})();

// Unit tangent + left normal at a (possibly fractional / negative) sample index.
export function frameAt(index) {
  const n = SAMPLES;
  const i = ((Math.floor(index) % n) + n) % n;
  const f = index - Math.floor(index);
  const a = CENTERLINE[i], b = CENTERLINE[(i + 1) % n];
  const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
  let tx = b[0] - a[0], ty = b[1] - a[1];
  const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
  return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx) };
}

export function pointAt(index, lateral = 0) {
  const fr = frameAt(index);
  return { x: fr.x + fr.nx * lateral, y: fr.y + fr.ny * lateral, angle: fr.angle };
}

// Nearest centerline sample to a world point (brute force is cheap: 720 points).
export function nearestIndex(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const dx = CENTERLINE[i][0] - x, dy = CENTERLINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// The dirt shortcut: a chord cutting the northern hairpin. Shorter, but loose.
export const SHORTCUT = { ax: 1085, ay: 345, bx: 1435, by: 300, half: 52 };
export function shortcutDist(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

// Item-box rows and boost pads, placed by centerline index.
export const ITEM_ROWS = [70, 205, 340, 475, 610];
export const BOOST_PADS = [
  { index: 128, lateral: -34 }, { index: 128, lateral: 34 },
  { index: 402, lateral: 0 },
  { index: 545, lateral: -34 }, { index: 545, lateral: 34 },
  { index: 668, lateral: 0 },
];
export const CHECKPOINTS = [0, 180, 360, 540]; // quarter checkpoints, anti-cheat

// Deterministic decoration scatter (trees, flowers, rocks), kept off the asphalt.
export function scatterDecor() {
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const items = [];
  for (let tries = 0; tries < 2600 && items.length < 340; tries++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (nearestIndex(x, y).dist < TRACK_HALF + 55) continue;
    if (shortcutDist(x, y) < SHORTCUT.half + 40) continue;
    const r = rnd();
    items.push({ x, y, kind: r < 0.52 ? 'tree' : r < 0.72 ? 'pine' : r < 0.9 ? 'flower' : 'rock', s: 0.7 + rnd() * 0.9, hue: rnd() });
  }
  return items;
}
