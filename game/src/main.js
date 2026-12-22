// Turbo Tumble GP — entry point: input, camera, game loop, staging shots.
// Keyboard + mouse, static files only, no network requests.
import { SAMPLES, TOTAL_LAPS, pointAt, scatterDecor } from './track.js';
import { createRace, stepRace, startCountdown, useItem, banner, seedRandom, standings } from './karts.js';
import { drawScene } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
seedRandom(Number(params.get('seed')) || 20261222);
const decor = scatterDecor();
const sound = new SoundBank();
let state = createRace();
let W = 1280, H = 720;
const cam = { x: 700, y: 1330, zoom: 1 };
const keys = new Set();
const mouse = { x: 0, y: 0, left: false, right: false };
let autopilot = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function restart(toCountdown = true) {
  state = createRace();
  if (toCountdown) startCountdown(state);
  status.textContent = 'New race on Palm Cove Circuit.';
}

function playerInput() {
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  if (mouse.left && steer === 0) steer = Math.max(-1, Math.min(1, (mouse.x - W / 2) / (W * 0.28)));
  if (autopilot) return autopilotInput();
  return {
    steer,
    throttle: keys.has('arrowup') || keys.has('w') || mouse.left,
    brake: keys.has('arrowdown') || keys.has('s'),
    drift: keys.has('shift') || mouse.right,
  };
}

// A competent auto-driver: used by staging shots and the acceptance test.
function autopilotInput() {
  const p = state.player;
  const look = 18 + Math.abs(p.speedF) * 0.05;
  const target = pointAt(p.idx + look, Math.sin(state.time * 0.7) * 34);
  let diff = Math.atan2(target.y - p.y, target.x - p.x) - p.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.6)),
    throttle: Math.abs(diff) < 1.2,
    brake: Math.abs(diff) > 0.85 && p.speedF > 300,
    drift: Math.abs(diff) > 0.55 && p.speedF > 260,
  };
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  sound.ensure();
  if (key === 'enter' && state.phase === 'title') startCountdown(state);
  else if (key === ' ' && state.phase === 'racing') useItem(state, state.player);
  else if (key === 'r') restart(state.phase !== 'title');
  else if (key === 'p' && (state.phase === 'racing' || state.phase === 'countdown')) state.paused = !state.paused;
  else if (key === 'm') status.textContent = sound.toggleMute() ? 'Sound off.' : 'Sound on.';
  keys.add(key === ' ' ? 'space' : key);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase() === ' ' ? 'space' : e.key.toLowerCase()));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => {
  sound.ensure();
  if (e.button === 0) {
    mouse.left = true;
    if (state.phase === 'title') startCountdown(state);
    else if (state.phase === 'finished') restart(true);
    else if (state.phase === 'racing' && state.player.item) useItem(state, state.player);
  }
  if (e.button === 2) mouse.right = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.left = false;
  if (e.button === 2) mouse.right = false;
});

function drainEvents() {
  for (const ev of state.events.splice(0)) {
    if (ev === 'beep') sound.beep(false);
    else if (ev === 'go') sound.beep(true);
    else if (sound[ev]) sound[ev]();
  }
}

function updateCamera(dt) {
  const base = Math.max(0.5, Math.min(1.22, Math.min(W / 1170, H / 655)));
  let tx, ty, zoom = base;
  if (state.phase === 'title' || state.phase === 'countdown') {
    const g = pointAt(-38, 0);
    tx = g.x + 60; ty = g.y + 55; zoom = base * 0.98;
  } else {
    const p = state.player;
    tx = p.x + p.vx * 0.32; ty = p.y + p.vy * 0.32;
    zoom = base * (1.04 - Math.min(0.17, Math.abs(p.speedF) / 600 * 0.17));
  }
  const k = 1 - Math.exp(-dt * (state.phase === 'racing' ? 5.5 : 2.5));
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.zoom += (zoom - cam.zoom) * k;
}

// ---- Screenshot staging (?shot=cover|grid|items|finish): real game code, posed scene.
function placeKart(kart, progress, lateral, speed = 330) {
  const p = pointAt(progress, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed; kart.vy = Math.sin(p.angle) * speed;
  kart.speedF = speed;
  kart.idx = ((Math.round(progress) % SAMPLES) + SAMPLES) % SAMPLES;
  kart.progress = progress;
  kart.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(progress / SAMPLES) + 1));
  kart.quarter = Math.floor(progress / (SAMPLES / 4));
}
function stageShot(name) {
  const others = state.karts.filter((k) => !k.isPlayer);
  if (name === 'grid') {
    state.phase = 'countdown'; state.countdown = 2.55; state.time = 0;
    const g = pointAt(-38, 0); cam.x = g.x + 40; cam.y = g.y + 40; cam.zoom = 0.86;
  } else if (name === 'cover') {
    state.phase = 'racing'; state.time = 74.2;
    const base = SAMPLES + 88; // lap 2, boost pads + item row in frame
    placeKart(state.player, base, -18, 430);
    state.player.item = 'rocket'; state.player.boostT = 1.6;
    state.player.drifting = true; state.player.driftCharge = 0.8;
    const offsets = [26, 13, 4, -9, -20, -33, -47];
    const lanes = [38, -44, 46, -52, 30, -30, 52];
    others.forEach((k, i) => placeKart(k, base + offsets[i], lanes[i], 400 - i * 9));
    others[1].boostT = 1.2; others[4].shieldT = 6;
    banner(state, '💨 DRIFT BOOST!', 'lap 2 — chasing the lead pack', 9);
    const ahead = pointAt(base + 16, 0); cam.x = ahead.x; cam.y = ahead.y; cam.zoom = 1.02;
    autopilot = true;
  } else if (name === 'items') {
    state.phase = 'racing'; state.time = 128.6;
    const base = SAMPLES * 2 + 322; // final lap, item row ahead
    placeKart(state.player, base, 0, 390);
    state.player.item = 'zap'; state.player.shieldT = 7;
    const offsets = [34, 18, -6, -18, -32, -46, -60];
    const lanes = [-40, 42, -48, 36, -28, 50, -52];
    others.forEach((k, i) => placeKart(k, base + offsets[i], lanes[i], 385 - i * 8));
    others[0].spinT = 0.9; others[0].zapT = 0.9; others[2].boostT = 1.4;
    const hz = pointAt(base + 22, 8);
    state.hazards.push({ x: hz.x, y: hz.y, owner: others[3], age: 3, kind: 'banana' });
    banner(state, '⚡ STORM ZAP!', 'final lap — rivals ahead spun out!', 9);
    state.zapFlash = 0.12;
    const ahead = pointAt(base + 14, 0); cam.x = ahead.x; cam.y = ahead.y; cam.zoom = 1.02;
    autopilot = true;
  } else if (name === 'finish') {
    state.phase = 'racing'; state.time = 213.4;
    const base = TOTAL_LAPS * SAMPLES + 6;
    placeKart(state.player, base, -14, 300);
    state.player.finished = true; state.player.finishTime = 213.4;
    const offsets = [-34, -52, -74, -100, -130, -165, -205];
    const lanes = [40, -42, 30, -30, 48, -50, 22];
    others.forEach((k, i) => placeKart(k, base + offsets[i], lanes[i], 320 - i * 10));
    state.phase = 'finished';
    state.results = standings(state).map((k, i) => ({
      name: k.name, color: k.color, isPlayer: k.isPlayer,
      time: k.isPlayer ? 213.4 : null, place: i + 1,
    }));
    banner(state, '🏁 FINISH!', '', 9);
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: state.player.x + (Math.random() - 0.5) * 560, y: state.player.y - 80 - Math.random() * 260,
        vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 60,
        life: 2.4, maxLife: 2.4, size: 8, kind: 'confetti',
        color: ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd67c', '#9b5cff'][i % 5],
      });
    }
    cam.x = state.player.x; cam.y = state.player.y - 10; cam.zoom = 1.0;
  }
}
const shot = params.get('shot');
if (shot) stageShot(shot);
if (params.get('autopilot') === '1') { autopilot = true; if (state.phase === 'title') startCountdown(state); }

let last = performance.now();
let shotSim = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let simDt = dt;
  if (shot) { simDt = Math.max(0, Math.min(dt, 0.4 - shotSim)); shotSim += simDt; }
  if (simDt > 0) stepRace(state, playerInput(), simDt);
  drainEvents();
  if (!shot) updateCamera(dt);
  drawScene(ctx, state, cam, W, H, decor, now / 1000);
  sound.setEngine(Math.min(1, Math.abs(state.player.speedF) / 560), state.phase === 'racing');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test / debug surface for the acceptance run (also handy in devtools).
window.__turbo = {
  get state() { return state; },
  start: () => startCountdown(state),
  restart,
  setAutopilot: (v) => { autopilot = !!v; },
  useItem: () => useItem(state, state.player),
  giveItem: (name) => { state.player.item = name; },
  teleport: (progress, lateral = 0, speed = 340) => placeKart(state.player, progress, lateral, speed),
  placeKart,
  step: (seconds, input) => {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) stepRace(state, input || autopilotInput(), 1 / 60);
    drainEvents();
    return window.__turbo.snapshot();
  },
  snapshot: () => {
    const p = state.player;
    return {
      phase: state.phase, time: +state.time.toFixed(2), lap: p.lap, place: p.place,
      progress: Math.round(p.progress), idx: p.idx, quarter: p.quarter,
      speed: Math.round(p.speedF), item: p.item, boostT: +p.boostT.toFixed(2),
      shieldT: +p.shieldT.toFixed(2), spinT: +p.spinT.toFixed(2),
      drifting: p.drifting, driftCharge: +p.driftCharge.toFixed(2),
      offTrack: p.offTrack, onShortcut: p.onShortcut, finished: p.finished,
      hazards: state.hazards.length,
      standings: standings(state).map((k) => k.name),
    };
  },
};
status.textContent = 'Turbo Tumble GP. Press Enter or click to race.';
