'use strict';
/* Coconut Comet Grand Prix — the island circuit.
   A closed Catmull-Rom spline is sampled once; every other system
   (physics, AI, checkpoints, minimap) reads those samples. The whole
   static island is painted a single time onto an offscreen canvas so
   the per-frame cost is one blit plus the karts. */
(function () {
  const W = 2800, H = 1850, ROAD = 202;           // world size, road width
  // The spline origin (s = 0, the start/finish line) sits in the middle
  // of the long southern straight, so the whole 2x4 starting grid lies
  // on flat straight asphalt behind it, every kart facing east.
  const CTRL = [
    [1250, 1500], [1980, 1430], [2430, 1080], [2400, 620],
    [2050, 300], [1700, 540], [1300, 330], [900, 440], [640, 820],
    [420, 1080], [330, 1300], [520, 1420],
  ];

  // Deterministic RNG so decor and staging look identical every load.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  function angDiff(a, b) {
    let d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // ---- spline sampling -------------------------------------------------
  const PER = 44, pts = [];
  for (let i = 0; i < CTRL.length; i++) {
    const p0 = CTRL[(i + CTRL.length - 1) % CTRL.length], p1 = CTRL[i];
    const p2 = CTRL[(i + 1) % CTRL.length], p3 = CTRL[(i + 2) % CTRL.length];
    for (let j = 0; j < PER; j++) {
      const t = j / PER, t2 = t * t, t3 = t2 * t;
      pts.push({
        x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        s: 0, ang: 0, curve: 0,
      });
    }
  }
  let LEN = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.s = LEN;
    LEN += Math.hypot(b.x - a.x, b.y - a.y);
    a.ang = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i + pts.length - 6) % pts.length], next = pts[(i + 6) % pts.length];
    pts[i].curve = Math.abs(angDiff(next.ang, prev.ang));
  }

  function at(s) {                       // point + heading at arc length s
    s = ((s % LEN) + LEN) % LEN;
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pts[mid].s <= s) lo = mid; else hi = mid - 1; }
    const a = pts[lo], b = pts[(lo + 1) % pts.length];
    const seg = ((b.s - a.s) + LEN) % LEN || 1, t = clamp((s - a.s) / seg, 0, 1);
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: a.ang, curve: a.curve, idx: lo };
  }
  function lanePoint(s, lane) {          // centreline point shifted sideways
    const p = at(s);
    return { x: p.x - Math.sin(p.ang) * lane, y: p.y + Math.cos(p.ang) * lane, ang: p.ang, curve: p.curve };
  }
  function nearest(x, y, hint) {         // closest sample, windowed if hinted
    let best = -1, bd = Infinity;
    const n = pts.length;
    const from = hint == null ? 0 : hint - 70, to = hint == null ? n : hint + 70;
    for (let k = from; k < to; k++) {
      const i = ((k % n) + n) % n, p = pts[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bd) { bd = d; best = i; }
    }
    return { idx: best, dist: Math.sqrt(bd), s: pts[best].s, ang: pts[best].ang };
  }

  // Dirt shortcut: a straight cut across the north-east dip. It rejoins
  // past the dip, so it saves distance but the loose surface is slower.
  const cutA = at(LEN * 0.284), cutB = at(LEN * 0.414);
  const CUT = { ax: cutA.x, ay: cutA.y, bx: cutB.x, by: cutB.y };
  const SIGN = lanePoint(LEN * 0.284, 208);   // shortcut sign, east verge
  function distToCut(x, y) {
    const dx = CUT.bx - CUT.ax, dy = CUT.by - CUT.ay;
    const t = clamp(((x - CUT.ax) * dx + (y - CUT.ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - (CUT.ax + dx * t), y - (CUT.ay + dy * t));
  }

  const CHECKS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map(f => at(LEN * f));
  const PADS = [0.10, 0.34, 0.60, 0.85].map((f, i) =>
    Object.assign(lanePoint(LEN * f, [-45, 40, -40, 45][i]), { s: LEN * f }));
  const BOXROWS = [0.05, 0.17, 0.27, 0.55, 0.78];

  function surfaceAt(x, y, hint) {
    const near = nearest(x, y, hint);
    if (near.dist <= ROAD / 2) return { kind: 'road', near };
    if (distToCut(x, y) <= 64) return { kind: 'dirt', near };
    return { kind: 'grass', near };
  }

  // ---- static island painting ------------------------------------------
  function tracePath(c) {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
  }
  function palm(c, x, y, r, rand) {
    c.strokeStyle = '#8a5a33'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8, y - r * 0.6, x + 16, y - r); c.stroke();
    c.strokeStyle = '#1e9e57'; c.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rand() * 0.4;
      c.beginPath(); c.moveTo(x + 16, y - r);
      c.quadraticCurveTo(x + 16 + Math.cos(a) * r * 0.7, y - r + Math.sin(a) * r * 0.35 - 12,
                         x + 16 + Math.cos(a) * r * 1.15, y - r + Math.sin(a) * r * 0.55 + 16);
      c.stroke();
    }
    c.fillStyle = '#6b4423';
    c.beginPath(); c.arc(x + 10, y - r + 6, 6, 0, 7); c.arc(x + 23, y - r + 7, 6, 0, 7); c.fill();
  }
  function roundTree(c, x, y, r, rand) {
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.beginPath(); c.ellipse(x + 8, y + 10, r, r * 0.45, 0, 0, 7); c.fill();
    const greens = ['#2e9e5b', '#37b06a', '#27894e', '#43bd77'];
    for (let i = 0; i < 5; i++) {
      c.fillStyle = greens[(rand() * greens.length) | 0];
      c.beginPath();
      c.arc(x + (rand() - 0.5) * r, y + (rand() - 0.5) * r * 0.7, r * (0.55 + rand() * 0.3), 0, 7);
      c.fill();
    }
    c.fillStyle = 'rgba(255,209,102,.75)';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + (rand() - 0.5) * r * 1.2, y + (rand() - 0.5) * r * 0.8, 3, 0, 7); c.fill(); }
  }
  function billboard(c, x, y, text, bg, fg, tilt) {
    c.save(); c.translate(x, y); c.rotate(tilt);
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.beginPath(); c.ellipse(0, 84, 112, 14, 0, 0, 7); c.fill();
    c.fillStyle = '#5b4632'; c.fillRect(-62, 24, 11, 56); c.fillRect(51, 24, 11, 56);
    c.fillStyle = bg; c.strokeStyle = '#ffffff'; c.lineWidth = 5;
    c.beginPath(); c.roundRect(-112, -38, 224, 68, 12); c.fill(); c.stroke();
    c.fillStyle = fg; c.font = '900 29px "Trebuchet MS",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 0, -3);
    c.restore();
  }
  function tent(c, x, y, col) {
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.beginPath(); c.ellipse(x + 6, y + 34, 74, 18, 0, 0, 7); c.fill();
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : col;
      c.beginPath(); c.moveTo(x, y - 58);
      c.lineTo(x - 72 + i * 24, y + 30); c.lineTo(x - 48 + i * 24, y + 30);
      c.closePath(); c.fill();
    }
    c.fillStyle = '#333'; c.fillRect(x - 2, y - 86, 4, 30);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(x + 2, y - 86); c.lineTo(x + 34, y - 78); c.lineTo(x + 2, y - 69); c.fill();
  }
  function grandstand(c, x, y, rand) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(-268, 66, 556, 26);
    c.fillStyle = '#e8e3d8'; c.fillRect(-280, -70, 560, 140);
    const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#9b5de5', '#ffffff'];
    for (let row = 0; row < 5; row++) {
      c.fillStyle = row % 2 ? '#cfd8dc' : '#b0bec5';
      c.fillRect(-280, -70 + row * 28, 560, 28);
      for (let i = 0; i < 46; i++) {
        c.fillStyle = cols[(rand() * cols.length) | 0];
        c.beginPath(); c.arc(-268 + i * 12 + rand() * 5, -56 + row * 28 + rand() * 6, 5.2, 0, 7); c.fill();
      }
    }
    c.fillStyle = '#073b4c'; c.fillRect(-292, -104, 584, 38);
    c.fillStyle = '#ffd166'; c.font = '900 27px "Trebuchet MS",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('★ COCONUT COMET GRAND PRIX ★', 0, -84);
    c.restore();
  }

  let island = null;
  function paintIsland() {
    if (island) return island;
    const rand = rng(20261222);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');

    // sea rim, sand, grass
    g.fillStyle = '#12a5c4'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#35c3dd';
    for (let i = 0; i < 130; i++) {
      g.beginPath(); g.ellipse(rand() * W, rand() * H, 30 + rand() * 70, 7, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#f7dc9a'; g.beginPath(); g.roundRect(46, 46, W - 92, H - 92, 190); g.fill();
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#7ed491'); grad.addColorStop(0.55, '#5cbf74'); grad.addColorStop(1, '#49a862');
    g.fillStyle = grad; g.beginPath(); g.roundRect(96, 96, W - 192, H - 192, 160); g.fill();
    for (let i = 0; i < 130; i++) {                    // mown patches
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,90,40,.035)';
      g.beginPath(); g.ellipse(140 + rand() * (W - 280), 140 + rand() * (H - 280),
                               40 + rand() * 120, 22 + rand() * 50, rand() * 3, 0, 7); g.fill();
    }

    // infield lake with beach ring and umbrellas
    g.fillStyle = '#f7dc9a';
    g.beginPath(); g.ellipse(1480, 940, 470, 265, -0.08, 0, 7); g.fill();
    g.fillStyle = '#25b6d9';
    g.beginPath(); g.ellipse(1480, 940, 425, 228, -0.08, 0, 7); g.fill();
    g.fillStyle = '#5fd3ea';
    g.beginPath(); g.ellipse(1360, 870, 250, 105, -0.15, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.arc(1180 + rand() * 600, 800 + rand() * 280, 22 + rand() * 30, 0.2, 2.4); g.stroke();
    }
    const umb = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'];
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2, x = 1480 + Math.cos(a) * 478, y = 940 + Math.sin(a) * 272;
      if (nearest(x, y).dist < 150) continue;
      g.fillStyle = umb[i % 4];
      g.beginPath(); g.moveTo(x, y - 30); g.arc(x, y, 34, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = '#7a5a36'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(x, y - 30); g.lineTo(x, y + 16); g.stroke();
    }

    // dirt shortcut under the road so its mouths blend in
    g.lineCap = 'round';
    g.strokeStyle = '#b07a45'; g.lineWidth = 128;
    g.beginPath(); g.moveTo(CUT.ax, CUT.ay); g.lineTo(CUT.bx, CUT.by); g.stroke();
    g.strokeStyle = '#c98d55'; g.lineWidth = 104;
    g.beginPath(); g.moveTo(CUT.ax, CUT.ay); g.lineTo(CUT.bx, CUT.by); g.stroke();
    g.strokeStyle = 'rgba(90,55,25,.45)'; g.lineWidth = 9; g.setLineDash([26, 20]);
    for (const off of [-26, 26]) {
      const dx = CUT.bx - CUT.ax, dy = CUT.by - CUT.ay, m = Math.hypot(dx, dy);
      g.beginPath();
      g.moveTo(CUT.ax - dy / m * off, CUT.ay + dx / m * off);
      g.lineTo(CUT.bx - dy / m * off, CUT.by + dx / m * off); g.stroke();
    }
    g.setLineDash([]);

    // kerbs: white bed, red dashes, then asphalt on top
    tracePath(g); g.strokeStyle = '#ffffff'; g.lineWidth = ROAD + 34; g.stroke();
    tracePath(g); g.strokeStyle = '#e63946'; g.lineWidth = ROAD + 34;
    g.setLineDash([52, 52]); g.stroke(); g.setLineDash([]);
    tracePath(g); g.strokeStyle = '#4a4e57'; g.lineWidth = ROAD; g.stroke();
    tracePath(g); g.strokeStyle = '#565b66'; g.lineWidth = ROAD - 26; g.stroke();
    tracePath(g); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7;
    g.setLineDash([42, 46]); g.stroke(); g.setLineDash([]);
    // tyre scuffs through the corners
    g.strokeStyle = 'rgba(20,20,25,.16)'; g.lineWidth = 15;
    for (let i = 0; i < pts.length; i += 3) {
      if (pts[i].curve < 0.22) continue;
      const a = pts[i], b = pts[(i + 3) % pts.length];
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }

    // chequered start line across the road at s = 0
    const s0 = at(0), nx = -Math.sin(s0.ang), ny = Math.cos(s0.ang);
    const tx = Math.cos(s0.ang), ty = Math.sin(s0.ang);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) {
      g.fillStyle = (r + i) % 2 ? '#14161a' : '#ffffff';
      const cx = s0.x + nx * (-ROAD / 2 + 10 + i * (ROAD - 20) / 10) + tx * (r - 1) * 17;
      const cy = s0.y + ny * (-ROAD / 2 + 10 + i * (ROAD - 20) / 10) + ty * (r - 1) * 17;
      g.save(); g.translate(cx, cy); g.rotate(s0.ang);
      g.fillRect(-8.5, -9.5, 17, 19); g.restore();
    }

    // Painted starting-grid slots on the southern straight: a staggered
    // 2x4 of white boxes with slot numbers, exactly where racers.js
    // parks the karts (s = -115 - row*98 - col*26, lane -50/+50), plus
    // a gold pole-position marker on slot 1.
    for (let slot = 0; slot < 8; slot++) {
      const row = (slot / 2) | 0, col = slot % 2;
      const gp = lanePoint(-115 - row * 98 - col * 26, col === 0 ? -50 : 50);
      g.save(); g.translate(gp.x, gp.y); g.rotate(gp.ang);
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.fillRect(-48, -36, 96, 72);
      g.strokeStyle = slot === 0 ? '#ffd60a' : 'rgba(255,255,255,.95)';
      g.lineWidth = slot === 0 ? 7 : 5;
      g.strokeRect(-48, -36, 96, 72);
      // corner ticks so each slot reads even under a kart
      g.fillStyle = '#ffffff';
      for (const [cx, cy] of [[-48, -36], [48, -36], [-48, 36], [48, 36]]) {
        g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      }
      // slot number in a dark pill at the rear-outer corner, beside
      // the box: never under the kart behind or the name plate above
      const numY = col === 0 ? -52 : 52;
      g.fillStyle = 'rgba(7,39,52,.92)';
      g.strokeStyle = slot === 0 ? '#ffd60a' : '#ffffff'; g.lineWidth = 3;
      g.beginPath(); g.arc(-60, numY, 16, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '900 21px "Trebuchet MS",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(slot + 1), -60, numY + 1);
      g.restore();
    }
    // start-line approach arrows painted ahead of the grid
    for (const lane of [-50, 50]) {
      const ap = lanePoint(-52, lane);
      g.save(); g.translate(ap.x, ap.y); g.rotate(ap.ang);
      g.fillStyle = 'rgba(255,214,10,.9)';
      g.beginPath();
      g.moveTo(26, 0); g.lineTo(-14, -20); g.lineTo(-4, 0); g.lineTo(-14, 20);
      g.closePath(); g.fill();
      g.restore();
    }

    // boost pads painted into the asphalt (glow animated per frame)
    for (const pad of PADS) {
      g.save(); g.translate(pad.x, pad.y); g.rotate(pad.ang);
      g.fillStyle = '#0b3d91'; g.beginPath(); g.roundRect(-46, -34, 92, 68, 12); g.fill();
      g.restore();
    }

    // Shortcut sign at the cut entrance, on the outside (east) verge so
    // it never overlaps the road edge or the dirt mouth. A painted dirt
    // arrow on the verge points drivers onto the cut.
    const sign = SIGN;
    g.save(); g.translate(sign.x, sign.y); g.rotate(0.05);
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.beginPath(); g.ellipse(0, 66, 84, 12, 0, 0, 7); g.fill();
    g.fillStyle = '#5b4632'; g.fillRect(58, 10, 12, 58); g.fillRect(-70, 10, 12, 58);
    g.fillStyle = '#ff9f1c'; g.strokeStyle = '#fff'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(-118, -36, 236, 50, 10); g.fill(); g.stroke();
    g.fillStyle = '#3a2403'; g.font = '900 21px "Trebuchet MS",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('← DIRT SHORTCUT', 0, -10);
    g.restore();
    // chevron boards along the dirt mouth so the cut reads at speed
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const cx = CUT.ax + (CUT.bx - CUT.ax) * t - 72;
      const cy = CUT.ay + (CUT.by - CUT.ay) * t + 66;
      g.save(); g.translate(cx, cy); g.rotate(-2.31);
      g.fillStyle = '#ff9f1c'; g.strokeStyle = '#ffffff'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(-30, -17, 60, 34, 7); g.fill(); g.stroke();
      g.strokeStyle = '#3a2403'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-12, -9); g.lineTo(4, 0); g.lineTo(-12, 9);
      g.moveTo(4, -9); g.lineTo(20, 0); g.lineTo(4, 9);
      g.stroke();
      g.restore();
    }

    // Set dressing in known spots, every piece clear of the kerbs so
    // nothing covers the road edge, the grid or the shortcut sign.
    grandstand(g, 940, 1724, rand);
    tent(g, 250, 760, '#ef476f'); tent(g, 2080, 1000, '#118ab2');
    tent(g, 1660, 1712, '#06d6a0'); tent(g, 560, 250, '#9b5de5');
    billboard(g, 2020, 1704, 'MANGO MOTORS', '#ff9f1c', '#40260a', -0.04);
    billboard(g, 2600, 246, 'TURTLE TAXI', '#06d6a0', '#053b2a', 0.06);
    billboard(g, 840, 1210, 'COCONUT FM', '#ef476f', '#ffffff', 0.03);
    billboard(g, 1010, 168, 'PINEAPPLE POST', '#ffd166', '#4a3200', -0.03);
    billboard(g, 2380, 1688, 'LAVA LEMONADE', '#118ab2', '#ffffff', 0.05);

    // Scattered palms and trees. Canopies are wide, so trunks stay at
    // least 212px from the centreline: no frond or leaf blob ever
    // covers a kerb, the grid, the shortcut sign or a billboard.
    const keepClear = [
      [sign.x, sign.y, 190], [940, 1724, 330], [2020, 1704, 180],
      [2600, 246, 180], [840, 1210, 180], [1010, 168, 180],
      [2380, 1688, 180], [2080, 1000, 150], [1660, 1712, 140],
      [1250, 1500, 260],
    ];
    let placed = 0, guard = 0;
    while (placed < 120 && guard++ < 6000) {
      const x = 150 + rand() * (W - 300), y = 150 + rand() * (H - 300);
      if (nearest(x, y).dist < 212 || distToCut(x, y) < 178) continue;
      if (keepClear.some(([kx, ky, kr]) => Math.hypot(x - kx, y - ky) < kr)) continue;
      if (Math.hypot((x - 1480) / 500, (y - 940) / 300) < 1.05) continue;
      if (rand() > 0.45) palm(g, x, y, 44 + rand() * 30, rand);
      else roundTree(g, x, y, 30 + rand() * 26, rand);
      placed++;
    }
    const petal = ['#ff5d8f', '#ffd166', '#ffffff', '#c77dff', '#ff9770'];
    for (let i = 0; i < 240; i++) {
      const x = 130 + rand() * (W - 260), y = 130 + rand() * (H - 260);
      if (nearest(x, y).dist < 128 || distToCut(x, y) < 82) continue;
      g.globalAlpha = 0.5;
      g.fillStyle = petal[(rand() * petal.length) | 0];
      g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 46; i++) {
      const x = 140 + rand() * (W - 280), y = 140 + rand() * (H - 280);
      if (nearest(x, y).dist < 150 || distToCut(x, y) < 96) continue;
      g.fillStyle = '#9aa5ad';
      g.beginPath(); g.ellipse(x, y, 12 + rand() * 16, 8 + rand() * 9, rand() * 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.ellipse(x - 4, y - 4, 7, 4, 0, 0, 7); g.fill();
    }
    island = c;
    return c;
  }

  window.WORLD = {
    W, H, ROAD, LEN, pts, CHECKS, PADS, BOXROWS, CUT, SIGN,
    rng, clamp, lerp, angDiff, at, lanePoint, nearest, surfaceAt, paintIsland,
  };
})();
