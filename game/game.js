// Starfall Surveyor - an original space exploration game (canvas 2D, no assets, no network).
// Pilot the survey ship SV Starfall across a star map of 8 sites. Fly with WASD/arrows or
// click a site for autopilot (fuel burns by distance), scan sites to log discoveries and
// earn Data, refuel/repair at starports. Win by surveying all 8 sites before fuel or hull
// runs out. Discoveries are seeded (mulberry32) so a run is reproducible: ?seed=12345.
// Screenshot helpers: ?demo=play|mid|win|over renders a real mid-game state of this code.
'use strict';

const $ = (id) => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);

// ---------- seeded RNG ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seed = parseInt(params.get('seed') || '20261204', 10) || 20261204;
const rng = mulberry32(seed);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const randi = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

// ---------- sites ----------
const SITES = [
  { name: 'Kepler Haven', type: 'starport', x: 110, y: 480, r: 26, color: '#ffd75e', desc: 'Starport. Refuel and repair here for free.' },
  { name: 'Verdant Prime', type: 'planet', x: 250, y: 300, r: 30, color: '#57d977', desc: 'A green world under thick cloud bands.' },
  { name: 'Ember Reach', type: 'planet', x: 430, y: 450, r: 24, color: '#ff7a45', desc: 'Volcanic crust, rivers of slow lava.' },
  { name: 'Frostfall', type: 'planet', x: 150, y: 120, r: 22, color: '#a8e6ff', desc: 'An ice world at the sector edge.' },
  { name: 'Ruins of Thren', type: 'ruins', x: 520, y: 200, r: 20, color: '#c9a86a', desc: 'Broken arches of a vanished culture.' },
  { name: 'Signal Deep', type: 'signal', x: 660, y: 360, r: 18, color: '#6fd3ff', desc: 'A repeating signal from empty space.' },
  { name: 'Shard Belt', type: 'belt', x: 400, y: 90, r: 26, color: '#b8c4d8', desc: 'A glittering field of fractured rock.' },
  { name: 'Port Meridian', type: 'starport', x: 690, y: 110, r: 26, color: '#ffd75e', desc: 'Starport. Refuel and repair here for free.' },
];

// Find text is keyed by site name first so each world reads like itself,
// then falls back to a per-type pool.
const FIND_BY_SITE = {
  'Verdant Prime': [
    'Lush valleys mapped; chlorophyll signatures everywhere.',
    'Rich mineral seams located in the highlands.',
  ],
  'Ember Reach': [
    'Lava rivers charted; a cool basalt plateau is safe to land on.',
    'Geothermal vents mapped - free energy for any colony.',
  ],
  'Frostfall': [
    'Deep ocean trenches charted under the ice shelf.',
    'Subsurface lakes detected, liquid and warm.',
  ],
};
const FIND_TEXT = {
  planet: [
    'Storm systems tracked; a calm equatorial belt found.',
    'Rich mineral seams located in the highlands.',
  ],
  ruins: [
    'Glyph-covered obelisks recorded; the script repeats every 40 marks.',
    'A sealed vault door found, older than any known colony.',
    'Star charts carved in stone - they match this very sector.',
  ],
  signal: [
    'The signal resolves into prime-number pulses. Someone sent this.',
    'Triangulated: the source is a drifting relay, still warm.',
  ],
  belt: [
    'Ore-rich shards assayed; three carry rare isotopes.',
    'A hollow asteroid found - a natural dry dock.',
  ],
  starport: [
    'Docking charts updated; local traffic patterns logged.',
    'Harbor master shares survey gossip over the comm.',
  ],
};
const HAZARDS = [
  'Micrometeorite shower rattles the hull.',
  'Radiation spike forces an emergency shield cycle.',
  'Gravity shear strains the frame during the scan.',
];

// Each site's discovery is rolled once at mission start from the seeded RNG.
for (const s of SITES) {
  s.surveyed = false;
  s.data = randi(15, 40);
  s.text = pick(FIND_BY_SITE[s.name] || FIND_TEXT[s.type]);
  s.hazard = rng() < 0.35 ? randi(8, 20) : 0;
  s.cache = rng() < 0.3 ? randi(10, 25) : 0; // bonus fuel cache
}

// ---------- starfield ----------
const stars = [];
for (let i = 0; i < 220; i++) stars.push({ x: rng() * W, y: rng() * H, r: rng() * 1.6 + 0.4, tw: rng() * 6.28 });
const nebulae = [
  { x: 620, y: 480, r: 170, c: 'rgba(80,40,160,0.16)' },
  { x: 200, y: 520, r: 140, c: 'rgba(20,90,140,0.15)' },
  { x: 480, y: 60, r: 120, c: 'rgba(140,40,90,0.12)' },
];

// ---------- state ----------
const MAXFUEL = 100, MAXHULL = 100;
let state;
function freshState() {
  return {
    screen: 'title',
    fuel: MAXFUEL, hull: MAXHULL, data: 0,
    // Spawn in orbit beside the starport, not on top of the planet disc.
    ship: { x: SITES[0].x + SITES[0].r + 18, y: SITES[0].y - 10, angle: -Math.PI / 2, vx: 0, vy: 0 },
    autopilot: null, docked: SITES[0],
    scanning: null, scanT: 0,
    log: [], finds: 0, sol: 1,
    overReason: '',
  };
}
state = freshState();

// ---------- sound (tiny beeps, M toggles) ----------
let audioCtx = null, muted = false;
function beep(freq, dur, type) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is optional */ }
}

// ---------- screens ----------
function show(id) {
  for (const s of ['screen-title', 'screen-play', 'screen-win', 'screen-over']) $(s).classList.add('hidden');
  $(id).classList.remove('hidden');
}
function startGame() {
  state = freshState();
  for (const s of SITES) s.surveyed = false;
  state.screen = 'play';
  show('screen-play');
  addLog('Undocked from <b>Kepler Haven</b>. Survey all 8 sites, pilot.');
  updatePanel();
  beep(660, 0.12);
}
$('btn-start').addEventListener('click', startGame);
$('btn-again-win').addEventListener('click', startGame);
$('btn-again-over').addEventListener('click', startGame);

// ---------- log & panel ----------
function addLog(html) {
  state.log.push(html);
  const li = document.createElement('li');
  li.innerHTML = html;
  const ul = $('log');
  ul.appendChild(li);
  ul.scrollTop = ul.scrollHeight;
}
function surveyedCount() { return SITES.filter((s) => s.surveyed).length; }
function updatePanel() {
  $('res-fuel').textContent = Math.max(0, Math.round(state.fuel));
  $('res-hull').textContent = Math.max(0, Math.round(state.hull));
  $('res-data').textContent = state.data;
  $('res-sites').textContent = surveyedCount() + ' / ' + SITES.length;
  $('bar-fuel').style.width = Math.max(0, state.fuel) + '%';
  $('bar-hull').style.width = Math.max(0, state.hull) + '%';
  $('bar-data').style.width = Math.min(100, state.data / 2) + '%';
  $('bar-sites').style.width = (surveyedCount() / SITES.length) * 100 + '%';
  const d = state.docked;
  if (d) {
    $('si-name').textContent = d.name + (d.surveyed ? ' - surveyed' : '');
    $('si-desc').textContent = d.desc;
    $('map-hint').textContent = d.type === 'starport'
      ? 'Docked at ' + d.name + '. Press R to refuel + repair, E to survey.'
      : 'In orbit at ' + d.name + '. Press E to scan and survey this site.';
  } else {
    $('si-name').textContent = 'Deep space';
    $('si-desc').textContent = 'Fly to a site, or click one for autopilot.';
    $('map-hint').textContent = 'WASD / arrows to fly - click a site for autopilot. Watch your fuel.';
  }
  $('btn-scan').disabled = !(d && !d.surveyed && !state.scanning);
  $('btn-refuel').disabled = !(d && d.type === 'starport' && !state.scanning);
}

// ---------- actions ----------
function doScan() {
  const d = state.docked;
  if (!d || d.surveyed || state.scanning || state.screen !== 'play') return;
  state.scanning = d; state.scanT = 0;
  addLog('Scanning <b>' + d.name + '</b>...');
  beep(880, 0.15);
  updatePanel();
}
function finishScan() {
  const d = state.scanning;
  state.scanning = null;
  d.surveyed = true;
  state.data += d.data;
  state.finds++;
  let html = '<b>' + d.name + '</b>: ' + d.text + ' <span class="good">+' + d.data + ' Data</span>';
  if (d.cache) { state.fuel = Math.min(MAXFUEL, state.fuel + d.cache); html += ' Fuel cache recovered <span class="good">+' + d.cache + ' Fuel</span>.'; }
  addLog(html);
  if (d.hazard) {
    state.hull -= d.hazard;
    addLog('<span class="bad">' + pick(HAZARDS) + ' Hull -' + d.hazard + '.</span>');
    beep(160, 0.25, 'sawtooth');
  } else beep(990, 0.12);
  state.sol++;
  updatePanel();
  checkEnd();
}
function doRefuel() {
  const d = state.docked;
  if (!d || d.type !== 'starport' || state.screen !== 'play') return;
  if (state.fuel >= MAXFUEL && state.hull >= MAXHULL) { addLog('Tanks full and hull sound at <b>' + d.name + '</b>.'); return; }
  state.fuel = MAXFUEL; state.hull = MAXHULL;
  addLog('Refueled and repaired at <b>' + d.name + '</b>. <span class="good">Fuel 100, Hull 100.</span>');
  beep(520, 0.15);
  updatePanel();
}
$('btn-scan').addEventListener('click', doScan);
$('btn-refuel').addEventListener('click', doRefuel);

function checkEnd() {
  if (state.screen !== 'play') return;
  if (surveyedCount() === SITES.length) {
    state.screen = 'win';
    $('w-data').textContent = state.data;
    $('w-fuel').textContent = Math.max(0, Math.round(state.fuel));
    $('w-hull').textContent = Math.max(0, Math.round(state.hull));
    $('w-finds').textContent = state.finds;
    $('log-win').innerHTML = $('log').innerHTML;
    show('screen-win');
    beep(784, 0.2); setTimeout(() => beep(1046, 0.3), 180);
    return;
  }
  if (state.hull <= 0) return gameOver('Hull failure. The Starfall breaks up in the dark.');
  if (state.fuel <= 0 && !(state.docked && state.docked.type === 'starport')) {
    return gameOver('Out of fuel, drifting far from any starport.');
  }
}
function gameOver(reason) {
  state.screen = 'over';
  state.overReason = reason;
  $('over-reason').textContent = reason;
  $('o-sites').textContent = surveyedCount() + ' / ' + SITES.length;
  $('o-data').textContent = state.data;
  $('o-fuel').textContent = Math.max(0, Math.round(state.fuel));
  $('o-hull').textContent = Math.max(0, Math.round(state.hull));
  $('log-over').innerHTML = $('log').innerHTML;
  show('screen-over');
  beep(140, 0.4, 'sawtooth');
}

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'e') doScan();
  if (k === 'r') doRefuel();
  if (k === 'm') muted = !muted;
  if (k === 'enter' && state.screen === 'title') startGame();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('click', (e) => {
  if (state.screen !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  let best = null, bd = 1e9;
  for (const s of SITES) {
    const d = Math.hypot(s.x - mx, s.y - my);
    if (d < bd) { bd = d; best = s; }
  }
  if (best && bd < best.r + 40) {
    state.autopilot = best;
    addLog('Autopilot set for <b>' + best.name + '</b>.');
    beep(740, 0.08);
  }
});

// ---------- simulation ----------
const FUEL_PER_PX = 0.045;
const SPEED = 150; // px per second
let lastT = performance.now();
function step(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state.screen === 'play') {
    const ship = state.ship;
    let ax = 0, ay = 0;
    if (keys.has('w') || keys.has('arrowup')) ay -= 1;
    if (keys.has('s') || keys.has('arrowdown')) ay += 1;
    if (keys.has('a') || keys.has('arrowleft')) ax -= 1;
    if (keys.has('d') || keys.has('arrowright')) ax += 1;
    if (ax || ay) state.autopilot = null; // manual control cancels autopilot
    if (state.autopilot) {
      const t = state.autopilot;
      const dx = t.x - ship.x, dy = t.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < t.r + 10) state.autopilot = null;
      else { ax = dx / dist; ay = dy / dist; }
    }
    const moving = (ax || ay) && state.fuel > 0;
    if (moving) {
      const len = Math.hypot(ax, ay) || 1;
      const vx = (ax / len) * SPEED, vy = (ay / len) * SPEED;
      const mx = vx * dt, my = vy * dt;
      ship.x = Math.max(14, Math.min(W - 14, ship.x + mx));
      ship.y = Math.max(14, Math.min(H - 14, ship.y + my));
      ship.angle = Math.atan2(vy, vx);
      state.fuel = Math.max(0, state.fuel - Math.hypot(mx, my) * FUEL_PER_PX);
    }
    // docking: nearest site within reach
    let dock = null, bd = 1e9;
    for (const s of SITES) {
      const d = Math.hypot(s.x - ship.x, s.y - ship.y);
      if (d < s.r + 24 && d < bd) { bd = d; dock = s; }
    }
    if (dock !== state.docked) {
      state.docked = dock;
      if (dock) addLog('Arrived at <b>' + dock.name + '</b>.');
    }
    if (state.scanning) {
      state.scanT += dt;
      if (state.scanT >= 1.2) finishScan();
    }
    updatePanel();
    checkEnd();
  }
  draw(now / 1000);
  requestAnimationFrame(step);
}

// ---------- drawing ----------
function draw(t) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);
  for (const n of nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.29); ctx.fill();
  }
  for (const s of stars) {
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.5 + s.tw);
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // autopilot course line, with the estimated fuel cost at its midpoint
  if (state.autopilot && state.screen === 'play') {
    const tx = state.autopilot.x, ty = state.autopilot.y;
    ctx.strokeStyle = 'rgba(111,211,255,0.55)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const dist = Math.hypot(tx - state.ship.x, ty - state.ship.y);
    const cost = Math.ceil(dist * FUEL_PER_PX);
    const label = '≈ ' + cost + ' fuel';
    ctx.font = 'bold 12px Verdana';
    ctx.textAlign = 'center';
    const mx = (state.ship.x + tx) / 2, my = (state.ship.y + ty) / 2;
    ctx.fillStyle = 'rgba(4,6,15,0.8)';
    ctx.fillRect(mx - 34, my - 20, 68, 17);
    ctx.fillStyle = cost > state.fuel ? '#ff8a7a' : '#6fd3ff';
    ctx.fillText(label, mx, my - 7);
  }

  for (const s of SITES) drawSite(s, t);
  drawShip(t);

  // scan ring
  if (state.scanning) {
    const s = state.scanning;
    ctx.strokeStyle = '#6fd3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r + 16, -Math.PI / 2, -Math.PI / 2 + (state.scanT / 1.2) * 6.29);
    ctx.stroke();
    ctx.lineWidth = 1;
  }
}
function drawSite(s, t) {
  // orbit ring
  ctx.strokeStyle = 'rgba(120,150,220,0.25)';
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 12, 0, 6.29); ctx.stroke();
  if (s.type === 'starport') {
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 6, 0, 6.29); ctx.stroke(); ctx.lineWidth = 1;
  }
  // body
  const g = ctx.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.35, s.r * 0.15, s.x, s.y, s.r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, s.color); g.addColorStop(1, '#0a0f24');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  if (s.type === 'belt') { // shards
    ctx.fillStyle = '#dfe8ff';
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.4;
      ctx.fillRect(s.x + Math.cos(a) * s.r * 0.55 - 2, s.y + Math.sin(a) * s.r * 0.4 - 2, 4, 4);
    }
  }
  if (s.type === 'signal') { // pulse rings
    ctx.strokeStyle = 'rgba(111,211,255,0.7)';
    const pr = s.r + 8 + 8 * ((t * 0.7) % 1);
    ctx.globalAlpha = 1 - ((t * 0.7) % 1);
    ctx.beginPath(); ctx.arc(s.x, s.y, pr, 0, 6.29); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (s.type === 'ruins') { // arches
    ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y + 4, s.r * 0.55, Math.PI, 0); ctx.stroke(); ctx.lineWidth = 1;
  }
  // surveyed check
  if (s.surveyed) {
    ctx.fillStyle = '#9dff8a';
    ctx.font = 'bold 20px Verdana';
    ctx.textAlign = 'center';
    ctx.fillText('✓', s.x + s.r * 0.75, s.y - s.r * 0.7);
  }
  // label
  ctx.font = 'bold 14px Verdana';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4,6,15,0.75)';
  const label = s.name + (s.type === 'starport' ? ' ⚓' : '');
  const tw = ctx.measureText(label).width;
  ctx.fillRect(s.x - tw / 2 - 5, s.y + s.r + 14, tw + 10, 20);
  ctx.fillStyle = s.type === 'starport' ? '#ffd75e' : '#dfe8ff';
  ctx.fillText(label, s.x, s.y + s.r + 29);
}
function drawShip(t) {
  const s = state.ship;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  // engine flame
  const moving = state.screen === 'play' && state.fuel > 0 && (keys.size > 0 || state.autopilot);
  if (moving) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-12, 0); ctx.lineTo(-20 - 5 * Math.sin(t * 18), 3.5); ctx.lineTo(-20 - 5 * Math.cos(t * 15), -3.5);
    ctx.closePath(); ctx.fill();
  }
  // hull: sleek survey ship
  ctx.fillStyle = '#e8f0ff';
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-6, -8); ctx.lineTo(-12, -3); ctx.lineTo(-12, 3); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6fd3ff';
  ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd75e';
  ctx.fillRect(-12, -8, 5, 3); ctx.fillRect(-12, 5, 5, 3);
  ctx.restore();
  // name tag
  ctx.font = '11px Verdana'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4,6,15,0.7)';
  ctx.fillRect(s.x - 26, s.y - 30, 52, 15);
  ctx.fillStyle = '#9db4e8';
  ctx.fillText('SV Starfall', s.x, s.y - 19);
}

// ---------- demo states for screenshots (real renders of this game's own code) ----------
function demoSetup(mode) {
  startGame();
  if (mode === 'play') return;
  const survey = (s) => { s.surveyed = true; state.data += s.data; state.finds++; addLog('<b>' + s.name + '</b>: ' + s.text + ' <span class="good">+' + s.data + ' Data</span>'); };
  if (mode === 'mid') {
    survey(SITES[1]); survey(SITES[3]); survey(SITES[6]);
    state.fuel = 46; state.hull = 72;
    state.ship.x = SITES[4].x + SITES[4].r + 16; state.ship.y = SITES[4].y + 14; state.ship.angle = 0.6;
    state.docked = SITES[4];
    addLog('Arrived at <b>Ruins of Thren</b>. Press E to scan.');
    updatePanel();
  } else if (mode === 'win') {
    for (const s of SITES) survey(s);
    state.fuel = 18; state.hull = 64;
    state.screen = 'win';
    $('w-data').textContent = state.data;
    $('w-fuel').textContent = state.fuel;
    $('w-hull').textContent = state.hull;
    $('w-finds').textContent = state.finds;
    $('log-win').innerHTML = $('log').innerHTML;
    show('screen-win');
  } else if (mode === 'over') {
    survey(SITES[1]); survey(SITES[2]);
    state.fuel = 0; state.hull = 41;
    state.ship.x = 470; state.ship.y = 320; state.docked = null;
    state.screen = 'over';
    $('over-reason').textContent = 'Out of fuel, drifting far from any starport.';
    $('o-sites').textContent = surveyedCount() + ' / ' + SITES.length;
    $('o-data').textContent = state.data;
    $('o-fuel').textContent = 0;
    $('o-hull').textContent = state.hull;
    $('log-over').innerHTML = $('log').innerHTML;
    show('screen-over');
  }
}

const demo = params.get('demo');
if (demo) demoSetup(demo);
requestAnimationFrame(step);
