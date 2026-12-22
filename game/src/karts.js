// Race simulation: kart physics, AI drivers, items, drift, laps and results.
// Pure state stepping (no canvas), so the same code drives play, staging and tests.
import { CENTERLINE, SAMPLES, TRACK_HALF, TOTAL_LAPS, ITEM_ROWS, BOOST_PADS, frameAt, pointAt, nearestIndex, shortcutDist, SHORTCUT } from './track.js';

export const RACER_DEFS = [
  { name: 'YOU',    color: '#ffcf3f', accent: '#d7263d', helmet: '#ffffff' },
  { name: 'PIPPA',  color: '#ff5d8f', accent: '#7b2d8b', helmet: '#ffe3ef' },
  { name: 'BORIS',  color: '#3fa7ff', accent: '#123c69', helmet: '#d9f2ff' },
  { name: 'MINTY',  color: '#2fd67c', accent: '#0c6b3a', helmet: '#eafff2' },
  { name: 'COCO',   color: '#ff8a3d', accent: '#7a2e0e', helmet: '#fff1e0' },
  { name: 'VIOLET', color: '#9b5cff', accent: '#34156e', helmet: '#f0e6ff' },
  { name: 'RUSTY',  color: '#e23b3b', accent: '#4d0d0d', helmet: '#ffe1e1' },
  { name: 'SKYE',   color: '#37d6d0', accent: '#0b5a63', helmet: '#e0fffd' },
];
export const ITEMS = {
  rocket:  { label: 'ROCKET BOOST', icon: '🚀', color: '#ff7847' },
  banana:  { label: 'BANANA PEEL',  icon: '🍌', color: '#ffe14d' },
  shield:  { label: 'BUBBLE SHIELD', icon: '🫧', color: '#6fd3ff' },
  zap:     { label: 'STORM ZAP',    icon: '⚡', color: '#c792ff' },
};
const GRID_ORDER = [2, 4, 1, 6, 0, 5, 3, 7]; // player starts 5th: places to win
let rngState = 987654321;
export function seedRandom(s) { rngState = s >>> 0 || 1; }
export function rnd() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export function createRace() {
  const karts = GRID_ORDER.map((defIdx, slot) => {
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 26 + row * 15;                       // samples behind the line
    const p = pointAt(-back, col === 0 ? -40 : 40);
    const def = RACER_DEFS[defIdx];
    return {
      defIdx, name: def.name, color: def.color, accent: def.accent, helmet: def.helmet,
      isPlayer: defIdx === 0, slot,
      x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speedF: 0,
      idx: ((SAMPLES - back) % SAMPLES), progress: -back, lap: 1, quarter: -1,
      item: null, boostT: 0, shieldT: 0, spinT: 0, zapT: 0,
      drifting: false, driftCharge: 0, offTrack: false, onShortcut: false,
      skill: 0.9 + rnd() * 0.13, lane: (rnd() - 0.5) * 90, laneT: rnd() * 6,
      aiItemT: 0, finished: false, finishTime: 0, place: slot + 1, wheelSpin: 0,
    };
  });
  const itemBoxes = [];
  for (const row of ITEM_ROWS) for (const lat of [-52, 0, 52]) {
    const p = pointAt(row, lat);
    itemBoxes.push({ x: p.x, y: p.y, row, active: true, timer: 0, spin: rnd() * 6 });
  }
  const boostPads = BOOST_PADS.map((b) => { const p = pointAt(b.index, b.lateral); return { ...b, x: p.x, y: p.y, angle: p.angle }; });
  return {
    phase: 'title',           // title -> countdown -> racing -> finished
    countdown: 3.6, lastBeep: 4, time: 0, paused: false,
    karts, player: karts.find((k) => k.isPlayer),
    itemBoxes, boostPads, hazards: [], particles: [], skids: [],
    banner: null, events: [], results: null, shake: 0, zapFlash: 0,
  };
}

export function standings(state) {
  return [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}
function refreshPlaces(state) { standings(state).forEach((k, i) => { k.place = i + 1; }); }

function showBanner(state, text, sub = '', secs = 2.2) {
  state.banner = { text, sub, until: state.time + secs };
}
export function banner(state, text, sub, secs) { showBanner(state, text, sub, secs); }

function spawnParticles(state, x, y, n, color, speed, life, size, kind = 'puff') {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, v = speed * (0.3 + rnd() * 0.7);
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + rnd() * 0.7), maxLife: life, color, size: size * (0.6 + rnd() * 0.8), kind });
  }
  if (state.particles.length > 700) state.particles.splice(0, state.particles.length - 700);
}

function rollItem(kart) {
  const r = rnd();
  if (kart.place <= 2) return r < 0.45 ? 'banana' : r < 0.8 ? 'shield' : 'rocket';
  if (kart.place <= 5) return r < 0.42 ? 'rocket' : r < 0.68 ? 'banana' : r < 0.9 ? 'shield' : 'zap';
  return r < 0.5 ? 'rocket' : r < 0.78 ? 'zap' : r < 0.92 ? 'shield' : 'banana';
}

export function useItem(state, kart) {
  if (!kart.item || kart.spinT > 0 || state.phase !== 'racing') return false;
  const item = kart.item; kart.item = null;
  if (item === 'rocket') {
    kart.boostT = Math.max(kart.boostT, 2.4);
    spawnParticles(state, kart.x, kart.y, 26, '#ffb347', 130, 0.7, 9, 'flame');
    if (kart.isPlayer) { showBanner(state, '🚀 ROCKET BOOST!', 'hold on tight', 1.4); state.events.push('boost'); }
  } else if (item === 'banana') {
    const bx = kart.x - Math.cos(kart.angle) * 44, by = kart.y - Math.sin(kart.angle) * 44;
    state.hazards.push({ x: bx, y: by, owner: kart, age: 0, kind: 'banana' });
    if (kart.isPlayer) { showBanner(state, '🍌 BANANA DROPPED!', 'someone is going to slip', 1.4); state.events.push('pickup'); }
  } else if (item === 'shield') {
    kart.shieldT = 9;
    if (kart.isPlayer) { showBanner(state, '🫧 BUBBLE SHIELD!', 'blocks one hit', 1.4); state.events.push('shield'); }
  } else if (item === 'zap') {
    state.zapFlash = 0.35; state.events.push('zap');
    let hit = 0;
    for (const other of state.karts) {
      if (other === kart || other.progress <= kart.progress || other.finished) continue;
      if (other.shieldT > 0) { other.shieldT = 0; continue; }
      other.spinT = Math.max(other.spinT, 0.95); other.zapT = 0.95; hit++;
      spawnParticles(state, other.x, other.y, 14, '#ffe14d', 110, 0.6, 6, 'spark');
    }
    if (kart.isPlayer) showBanner(state, '⚡ STORM ZAP!', hit ? `${hit} rival${hit > 1 ? 's' : ''} spun out!` : 'nobody ahead to zap', 1.6);
    if (state.player.progress > kart.progress && state.player.spinT > 0) state.events.push('spin');
  }
  return true;
}

function spinOut(state, kart, cause) {
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    spawnParticles(state, kart.x, kart.y, 18, '#6fd3ff', 120, 0.6, 7, 'spark');
    if (kart.isPlayer) { showBanner(state, '🫧 SHIELD SAVED YOU!', cause, 1.5); state.events.push('shield'); }
    return;
  }
  kart.spinT = 1.15; kart.boostT = 0; kart.drifting = false; kart.driftCharge = 0;
  spawnParticles(state, kart.x, kart.y, 20, '#ffffff', 120, 0.8, 8, 'star');
  if (kart.isPlayer) { showBanner(state, '💫 SPIN OUT!', cause, 1.5); state.events.push('spin'); state.shake = 0.35; }
}

function aiControl(state, kart, dt) {
  kart.laneT -= dt;
  if (kart.laneT <= 0) { kart.laneT = 2.5 + rnd() * 4; kart.lane = (rnd() - 0.5) * 96; }
  const look = 16 + Math.abs(kart.speedF) * 0.045;
  const target = pointAt(kart.idx + look, kart.lane);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  // Corner speed from how much the road bends ahead.
  const bend = Math.abs(wrapAngle(frameAt(kart.idx + 42).angle - frameAt(kart.idx + 6).angle));
  let topSpeed = 392 * kart.skill * (1 - clamp(bend - 0.25, 0, 1.1) * 0.42);
  const gap = state.player.progress - kart.progress;      // gentle rubber-banding
  topSpeed *= clamp(1 + gap * 0.00045, 0.93, 1.09);
  if (kart.item) {
    kart.aiItemT -= dt;
    if (kart.aiItemT <= 0) useItem(state, kart);
  }
  return {
    steer: clamp(diff * 2.4, -1, 1),
    throttle: kart.speedF < topSpeed && Math.abs(diff) < 1.15,
    brake: kart.speedF > topSpeed + 55,
    drift: false, topSpeed,
  };
}

function driveKart(state, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let vf = kart.vx * fx + kart.vy * fy;                    // forward speed
  let vl = -kart.vx * fy + kart.vy * fx;                  // lateral (slide) speed
  const near = nearestIndex(kart.x, kart.y);
  kart.offTrack = near.dist > TRACK_HALF && shortcutDist(kart.x, kart.y) > SHORTCUT.half;
  kart.onShortcut = !kart.offTrack && near.dist > TRACK_HALF;
  // Progress along the loop, clamped so cutting the infield cannot gain laps.
  let delta = near.index - kart.idx;
  if (delta > SAMPLES / 2) delta -= SAMPLES;
  if (delta < -SAMPLES / 2) delta += SAMPLES;
  kart.progress += clamp(delta, -26, 26);
  kart.idx = near.index;
  const quarter = Math.floor(kart.progress / (SAMPLES / 4));
  if (quarter > kart.quarter) kart.quarter = quarter;      // sequential checkpoints
  const newLap = clamp(Math.floor(kart.progress / SAMPLES) + 1, 1, TOTAL_LAPS);
  if (kart.isPlayer && newLap > kart.lap && state.phase === 'racing') {
    if (newLap === TOTAL_LAPS) { showBanner(state, '🏁 FINAL LAP!', 'bring it home!', 2.4); state.events.push('fanfare'); }
    else { showBanner(state, `LAP ${newLap} / ${TOTAL_LAPS}`, '', 1.8); state.events.push('pickup'); }
  }
  kart.lap = newLap;

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += dt * 11 * Math.max(0.25, kart.spinT);
    vf *= Math.pow(0.12, dt); vl *= Math.pow(0.12, dt);
  } else {
    const boosting = kart.boostT > 0;
    let top = input.topSpeed ?? 405;
    if (boosting) top = 585;
    if (kart.offTrack) top = Math.min(top, 175);
    else if (kart.onShortcut) top = Math.min(top, 330);
    const steerAuthority = clamp(Math.abs(vf) / 130, 0, 1) * (vf < -5 ? -1 : 1);
    const wantDrift = kart.isPlayer && input.drift && Math.abs(input.steer) > 0.15 && vf > 185;
    if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftCharge = 0; }
    if (kart.drifting) {
      if (!input.drift || vf < 120) {
        if (kart.driftCharge > 0.45) {
          kart.boostT = Math.max(kart.boostT, 0.65 + kart.driftCharge * 0.5);
          state.events.push('boost');
          showBanner(state, '💨 DRIFT BOOST!', '', 0.9);
        }
        kart.drifting = false; kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
        kart.angle += input.steer * 3.1 * dt;
        if (rnd() < 0.85) spawnParticles(state, kart.x - fx * 20, kart.y - fy * 20, 2, kart.driftCharge > 0.45 ? '#ffb347' : '#e8f4ff', 55, 0.55, 8, 'smoke');
        state.skids.push({ x: kart.x, y: kart.y, angle: kart.angle, life: 5 });
        if (state.skids.length > 420) state.skids.shift();
      }
    }
    if (!kart.drifting) kart.angle += input.steer * 2.55 * steerAuthority * dt;
    if (input.throttle) vf += (boosting ? 460 : 315) * dt * (vf < top ? 1 : 0.15);
    if (input.brake) vf -= (vf > 12 ? 430 : 190) * dt;
    vf = clamp(vf, -150, Math.max(top, vf - 260 * dt));
    if (!input.throttle && !input.brake) vf *= Math.pow(0.55, dt);
    if (kart.offTrack) vf *= Math.pow(0.42, dt);
    const grip = kart.drifting ? 1.6 : kart.onShortcut ? 4.2 : 8.5;
    vl *= Math.exp(-grip * dt);
  }
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.zapT = Math.max(0, kart.zapT - dt);
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * vf - nfy * vl;
  kart.vy = nfy * vf + nfx * vl;
  kart.x = clamp(kart.x + kart.vx * dt, 30, 2370);
  kart.y = clamp(kart.y + kart.vy * dt, 30, 1670);
  kart.speedF = vf;
  kart.wheelSpin += vf * dt * 0.05;
  if (kart.boostT > 0 && rnd() < 0.9) {
    spawnParticles(state, kart.x - nfx * 26, kart.y - nfy * 26, 2, rnd() < 0.5 ? '#ff7847' : '#ffd23f', 60, 0.4, 10, 'flame');
  }
  // Boost pads
  for (const pad of state.boostPads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.spinT <= 0) {
      if (kart.boostT < 0.85) {
        kart.boostT = 0.95;
        if (kart.isPlayer) { state.events.push('boost'); showBanner(state, '⚡ BOOST PAD!', '', 0.8); }
      }
    }
  }
  // Item boxes
  for (const box of state.itemBoxes) {
    if (!box.active) continue;
    if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40 && !kart.item && kart.spinT <= 0) {
      box.active = false; box.timer = 6;
      kart.item = rollItem(kart);
      kart.aiItemT = 2 + rnd() * 4.5;
      spawnParticles(state, box.x, box.y, 16, '#ffe14d', 120, 0.6, 7, 'spark');
      if (kart.isPlayer) {
        showBanner(state, `${ITEMS[kart.item].icon} ${ITEMS[kart.item].label}!`, 'press SPACE or click to use it', 1.8);
        state.events.push('pickup');
      }
    }
  }
  // Banana hazards
  for (const hz of state.hazards) {
    if (hz.owner === kart && hz.age < 1.6) continue;
    if (Math.hypot(kart.x - hz.x, kart.y - hz.y) < 30 && kart.spinT <= 0) {
      hz.dead = true;
      spinOut(state, kart, 'you slipped on a banana peel');
      if (!kart.isPlayer && hz.owner.isPlayer) showBanner(state, `🍌 ${kart.name} SLIPPED!`, 'nice one', 1.5);
    }
  }
  // Finish
  if (!kart.finished && kart.progress >= TOTAL_LAPS * SAMPLES) {
    kart.finished = true; kart.finishTime = state.time;
    if (kart.isPlayer) finishRace(state);
  }
}

function finishRace(state) {
  state.phase = 'finished';
  refreshPlaces(state);
  state.results = standings(state).map((k) => ({ name: k.name, color: k.color, isPlayer: k.isPlayer, time: k.finished ? k.finishTime : null, place: k.place }));
  state.events.push('fanfare');
  const p = state.player;
  for (let i = 0; i < 130; i++) {
    spawnParticles(state, p.x + (rnd() - 0.5) * 420, p.y - 160 - rnd() * 160, 1,
      ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd67c', '#9b5cff'][i % 5], 40, 2.6, 7, 'confetti');
  }
}

function collideKarts(state) {
  const ks = state.karts;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = ks[i], b = ks[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 46) {
      const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
        b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
        if ((a.isPlayer || b.isPlayer) && rel < -70) { state.events.push('thud'); state.shake = Math.max(state.shake, 0.18); }
      }
    }
  }
}

export function startCountdown(state) {
  if (state.phase === 'title') { state.phase = 'countdown'; state.countdown = 3.6; state.lastBeep = 4; }
}

export function stepRace(state, input, dt) {
  dt = Math.min(dt, 1 / 30);
  if (state.paused) return;
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'confetti') { p.vy += 130 * dt; p.vx *= Math.pow(0.4, dt); }
    else { p.vx *= Math.pow(0.25, dt); p.vy *= Math.pow(0.25, dt); }
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const s of state.skids) s.life -= dt;
  state.skids = state.skids.filter((s) => s.life > 0);
  state.shake = Math.max(0, state.shake - dt);
  state.zapFlash = Math.max(0, state.zapFlash - dt);
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown - 0.6);
    if (n < state.lastBeep && n >= 0) { state.lastBeep = n; state.events.push(n === 0 ? 'go' : 'beep'); }
    if (state.countdown <= 0.6) {
      state.phase = 'racing'; state.time = 0;
      showBanner(state, '🏁 GO! GO! GO!', '3 laps — first across the line wins', 1.8);
    }
    return;
  }
  if (state.phase !== 'racing' && state.phase !== 'finished') return;
  state.time += dt;
  for (const box of state.itemBoxes) {
    box.spin += dt * 3;
    if (!box.active) { box.timer -= dt; if (box.timer <= 0) box.active = true; }
  }
  for (const hz of state.hazards) hz.age += dt;
  state.hazards = state.hazards.filter((h) => !h.dead && h.age < 45);
  for (const kart of state.karts) {
    const ctrl = kart.isPlayer && state.phase === 'racing'
      ? input
      : aiControl(state, kart, dt);
    driveKart(state, kart, ctrl, dt);
  }
  collideKarts(state);
  refreshPlaces(state);
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export { CENTERLINE };
