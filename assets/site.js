import { AE_RANGE, coefficients, operatingPoint, zeroThrustJ } from './bseries.js';
import { createPropeller } from './propeller.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (x, lo = 0, hi = 1) => Math.min(Math.max(x, lo), hi);
const smooth = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;

const locale = document.documentElement.lang === 'en' ? 'en-GB' : 'tr-TR';
const number = (value, digits = 0) =>
  value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('#prop');

let scene = null;
try {
  scene = createPropeller(canvas, { reducedMotion });
} catch (error) {
  console.warn('WebGL2 scene unavailable', error);
}
if (!scene) document.documentElement.classList.add('no-webgl');

/* ---------- Instrument ---------- */

const inputs = {
  pd: $('#pd'),
  ae: $('#ae'),
  d: $('#dia'),
  rpm: $('#rpm'),
  knots: $('#knots'),
};
const DIGITS = { pd: 2, ae: 2, d: 2, rpm: 0, knots: 1 };
const chart = $('#chart');
const chartText = chart ? JSON.parse(chart.dataset.text) : {};
const SERIES = [
  { key: 'kt', color: '#2f9ed0', label: 'K<tspan dy="3" font-size="9">T</tspan>', value: (c) => c.kt },
  { key: 'kq', color: '#e0568a', label: '10K<tspan dy="3" font-size="9">Q</tspan>', value: (c) => c.kq * 10 },
  { key: 'eta', color: '#b88a1e', label: 'η', value: (c) => c.eta },
];

function blades() {
  return Number($('input[name="blades"]:checked').value);
}

function readState() {
  return {
    z: blades(),
    pd: Number(inputs.pd.value),
    ae: Number(inputs.ae.value),
    d: Number(inputs.d.value),
    rpm: Number(inputs.rpm.value),
    knots: Number(inputs.knots.value),
  };
}

const W = 560;
const H = 250;
const PAD = { left: 34, right: 16, top: 12, bottom: 32 };
let curve = { jMax: 1, yMax: 1, state: null };
const px = (J) => PAD.left + (J / curve.jMax) * (W - PAD.left - PAD.right);
const py = (y) => H - PAD.bottom - (y / curve.yMax) * (H - PAD.top - PAD.bottom);

function drawChart(state, point) {
  const { z, pd, ae } = state;
  const zero = zeroThrustJ(pd, ae, z);
  const start = coefficients(0, pd, ae, z);
  const yMax = Math.ceil(Math.max(start.kt, start.kq * 10, 0.8) * 5 + 0.15) / 5;
  curve = { jMax: Math.min(Math.ceil((zero + 0.1) * 5) / 5, 2), yMax, state, zero };

  const grid = [];
  for (let y = 0; y <= yMax + 1e-6; y += 0.2) {
    grid.push(`<line class="${y === 0 ? 'axis' : 'grid'}" x1="${PAD.left}" x2="${W - PAD.right}" y1="${py(y)}" y2="${py(y)}"/>`);
    grid.push(`<text x="${PAD.left - 7}" y="${py(y) + 4}" text-anchor="end">${number(y, 1)}</text>`);
  }
  for (let J = 0; J <= curve.jMax + 1e-6; J += 0.2) {
    grid.push(`<text x="${px(J)}" y="${H - PAD.bottom + 17}" text-anchor="middle">${number(J, 1)}</text>`);
  }
  grid.push(`<text x="${W - PAD.right}" y="${H - 1}" text-anchor="end">${chartText.axis}</text>`);

  const paths = SERIES.map(({ color, value, key }) => {
    let d = '';
    const steps = 70;
    for (let i = 0; i <= steps; i++) {
      const J = (zero * i) / steps;
      const y = clamp(value(coefficients(J, pd, ae, z)), 0, yMax);
      if (key === 'eta' && J === 0) continue;
      d += `${d ? 'L' : 'M'}${px(J).toFixed(1)} ${py(y).toFixed(1)}`;
    }
    return `<path class="curve" stroke="${color}" d="${d}"/>`;
  });

  // Label each curve where it has the most room: near its start, or at the peak for η.
  let peakJ = 0;
  let peak = 0;
  for (let J = 0.02; J < zero; J += 0.01) {
    const { eta } = coefficients(J, pd, ae, z);
    if (eta > peak) { peak = eta; peakJ = J; }
  }
  const labels = [
    [SERIES[1], 0.1 * zero, -9, 'start'],
    [SERIES[0], 0.1 * zero, -9, 'start'],
    [SERIES[2], peakJ, -11, 'middle'],
  ].map(([series, J, dy, anchor]) => {
    const y = series.value(coefficients(J, pd, ae, z));
    return `<text class="label" x="${px(J)}" y="${py(y) + dy}" text-anchor="${anchor}">${series.label}</text>`;
  });

  let marker = '';
  if (!point.stalled && point.J <= curve.jMax) {
    const x = px(point.J);
    marker += `<line class="op" x1="${x}" x2="${x}" y1="${PAD.top}" y2="${H - PAD.bottom}"/>`;
    marker += `<text class="label" x="${x + (point.J > curve.jMax * 0.72 ? -6 : 6)}" y="${PAD.top + 9}" text-anchor="${point.J > curve.jMax * 0.72 ? 'end' : 'start'}">J = ${number(point.J, 2)}</text>`;
    const here = coefficients(point.J, pd, ae, z);
    for (const series of SERIES) {
      const y = series.value(here);
      if (y >= 0 && y <= yMax) marker += `<circle class="dot" cx="${x}" cy="${py(y)}" r="5" fill="${series.color}"/>`;
    }
  }

  $('svg', chart).innerHTML = `${grid.join('')}${paths.join('')}${labels.join('')}${marker}<g id="cross"></g>`;

  const rows = [];
  for (let J = 0; J <= zero; J += 0.2) {
    const c = coefficients(J, pd, ae, z);
    rows.push(`<tr><td>${number(J, 1)}</td><td>${number(c.kt, 3)}</td><td>${number(c.kq * 10, 3)}</td><td>${number(c.eta, 2)}</td></tr>`);
  }
  $('#chart-rows').innerHTML = rows.join('');
}

function update() {
  const state = readState();
  for (const [key, input] of Object.entries(inputs)) {
    $(`output[for="${input.id}"]`).textContent = number(Number(input.value), DIGITS[key]);
  }
  const point = operatingPoint(state);
  const show = (id, value, digits) => {
    $(id).textContent = point.stalled ? '–' : number(value, digits);
  };
  show('#out-thrust', point.thrust, point.thrust < 100 ? 1 : 0);
  show('#out-torque', point.torque, point.torque < 100 ? 1 : 0);
  show('#out-power', point.power, 0);
  show('#out-eta', point.eta * 100, 0);
  $('#stall').textContent = point.stalled ? chartText.stall : '';
  drawChart(state, point);
  if (scene) {
    scene.setParams(state);
    scene.setSpin(toolMode ? clamp((state.rpm / 400) * 1.7, 0.5, 6) : 0.5);
  }
}

function onBladesChange() {
  const z = blades();
  const [lo, hi] = AE_RANGE[z];
  inputs.ae.min = lo;
  inputs.ae.max = hi;
  inputs.ae.value = clamp(Number(inputs.ae.value), lo, hi);
  update();
}

$$('input[name="blades"]').forEach((el) => el.addEventListener('change', onBladesChange));
Object.values(inputs).forEach((el) => el.addEventListener('input', update));

// Hover layer for the chart: crosshair plus the three values at that J.
const tip = $('.chart-tip');
function hoverChart(event) {
  const svg = $('svg', chart);
  const box = svg.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * W;
  const J = ((x - PAD.left) / (W - PAD.left - PAD.right)) * curve.jMax;
  if (!curve.state || J < 0 || J > curve.zero) return leaveChart();
  const { z, pd, ae } = curve.state;
  const c = coefficients(J, pd, ae, z);
  const cross = $('#cross', chart);
  const dots = SERIES.map((s) => `<circle class="dot" cx="${px(J)}" cy="${py(clamp(s.value(c), 0, curve.yMax))}" r="4" fill="${s.color}"/>`);
  cross.innerHTML = `<line class="cross" x1="${px(J)}" x2="${px(J)}" y1="${PAD.top}" y2="${H - PAD.bottom}"/>${dots.join('')}`;
  tip.hidden = false;
  tip.innerHTML = `J ${number(J, 2)}<br>K<sub>T</sub> ${number(c.kt, 3)}<br>10K<sub>Q</sub> ${number(c.kq * 10, 3)}<br>η ${number(c.eta, 2)}`;
  const left = (px(J) / W) * box.width;
  tip.style.left = `${left + (left > box.width * 0.65 ? -tip.offsetWidth - 12 : 12)}px`;
  tip.style.top = '8px';
}
function leaveChart() {
  tip.hidden = true;
  const cross = $('#cross', chart);
  if (cross) cross.innerHTML = '';
}
$('svg', chart).addEventListener('pointermove', hoverChart);
$('svg', chart).addEventListener('pointerleave', leaveChart);

/* ---------- Scroll: water level and propeller pose ---------- */

const stage = $('.stage');
const instrument = $('.instrument');
const rail = $$('.draft a');
const targets = rail.map((a) => $(a.getAttribute('href')));
let toolMode = false;
const orbitArea = $('#orbit');
const heroFoot = $('.hero-foot');
let viewH = canvas.clientHeight || innerHeight;
let lastY = scrollY;

// Poses are in canvas units: x and y from -1 to 1, size as a fraction of canvas height.
function poses() {
  const w = innerWidth;
  const h = canvas.clientHeight || innerHeight; // large viewport; the address bar never resizes it
  const ratio = w / h;
  if (w > 1080) {
    return {
      water: h * 0.085,
      hero: { x: 0, y: -0.42, size: Math.min(0.66, 0.46 * ratio), yaw: 0.24, pitch: 0.07 },
      tool: { x: 0.5, y: 0.5, size: Math.min(0.5, 0.34 * ratio), yaw: 0.86, pitch: 0.17 },
    };
  }
  // Narrow screens: fit the disc between the hero text and the water, in the part
  // of the screen that is actually visible when the page opens.
  const seaY = innerHeight * 0.89;
  const room = (seaY - heroFoot.getBoundingClientRect().bottom - 10) / 1.42;
  const radius = clamp(room, 60, w * 0.52);
  const below = { x: 0, y: -0.5, size: Math.min(0.31, 0.66 * ratio), yaw: 0.55, pitch: 0.1 };
  return {
    water: h - seaY,
    hero: { x: 0, y: 1 - (2 * (seaY - radius * 0.42)) / h, size: (2 * radius) / h, yaw: 0.2, pitch: 0.06 },
    below,
    tool: { x: 0, y: 0.5, size: Math.min(0.38, 0.84 * ratio), yaw: 0.86, pitch: 0.16 },
  };
}
let pose = poses();

const blend = (a, b, t) => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  size: mix(a.size, b.size, t),
  yaw: mix(a.yaw, b.yaw, t),
  pitch: mix(a.pitch, b.pitch, t),
});

function onScroll() {
  const y = scrollY;
  const dy = y - lastY;
  lastY = y;

  if (scene) {
    // Water floods the pinned hull over the first three quarters of a screen,
    // then keeps rising slowly so light still reaches the top while the tool is in view.
    const flood = smooth(clamp(y / (viewH * 0.78)));
    const level = pose.water + (viewH * 1.02 - pose.water) * flood + Math.max(y - viewH * 0.78, 0) * 0.13;
    scene.setLevel(level);

    const top = instrument.offsetTop;
    let t;
    if (pose.below) {
      const a = smooth(clamp((y - viewH * 0.3) / Math.max(top - viewH * 0.3, 1)));
      const gap = top + orbitArea.offsetTop;
      t = smooth(clamp((y - top) / Math.max(gap - top, 1)));
      scene.setPose(blend(blend(pose.hero, pose.below, a), pose.tool, t));
    } else {
      t = smooth(clamp((y - viewH * 0.3) / Math.max(top - viewH * 0.3, 1)));
      scene.setPose(blend(pose.hero, pose.tool, t));
    }
    scene.kick(clamp(dy * 0.0035, -0.6, 0.6));

    const nowTool = t > 0.7;
    if (nowTool !== toolMode) {
      toolMode = nowTool;
      update();
    }
  }

  let current = 0;
  targets.forEach((el, i) => {
    if (el && el.getBoundingClientRect().top <= viewH * 0.45) current = i;
  });
  rail.forEach((a, i) => {
    if (i === current) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}

addEventListener('scroll', onScroll, { passive: true });
function layout() {
  viewH = canvas.clientHeight || innerHeight;
  pose = poses();
  if (scene) scene.resize();
  onScroll();
}
addEventListener('resize', layout);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

/* ---------- Pointer: a small lean on hover, a real orbit on drag ---------- */

const orbit = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0 };
const lean = { x: 0, y: 0, nowX: 0, nowY: 0 };

if (matchMedia('(hover: hover)').matches && !reducedMotion) {
  addEventListener('pointermove', (event) => {
    lean.x = (event.clientX / innerWidth - 0.5) * 0.14;
    lean.y = (event.clientY / innerHeight - 0.5) * 0.08;
  }, { passive: true });
}

if (orbitArea) {
  orbitArea.addEventListener('pointerdown', (event) => {
    orbit.dragging = true;
    orbit.x = event.clientX;
    orbit.y = event.clientY;
    orbitArea.setPointerCapture(event.pointerId);
    orbitArea.classList.add('dragging');
  });
  orbitArea.addEventListener('pointermove', (event) => {
    if (!orbit.dragging) return;
    orbit.yaw -= (event.clientX - orbit.x) * 0.007;
    orbit.pitch = clamp(orbit.pitch + (event.clientY - orbit.y) * 0.005, -0.75, 0.75);
    orbit.x = event.clientX;
    orbit.y = event.clientY;
  });
  const end = () => {
    orbit.dragging = false;
    orbitArea.classList.remove('dragging');
  };
  orbitArea.addEventListener('pointerup', end);
  orbitArea.addEventListener('pointercancel', end);
}

/* ---------- Loop: runs only while the stage is on screen ---------- */

let running = false;
let stageVisible = true;

function loop(now) {
  if (!running) return;
  const k = 0.06;
  lean.nowX += (lean.x - lean.nowX) * k;
  lean.nowY += (lean.y - lean.nowY) * k;
  scene.setLook(lean.nowX + orbit.yaw, lean.nowY + orbit.pitch);
  scene.frame(now);
  requestAnimationFrame(loop);
}

function setRunning() {
  const next = Boolean(scene) && stageVisible && !document.hidden;
  if (next && !running) {
    running = true;
    requestAnimationFrame(loop);
  } else if (!next) {
    running = false;
  }
}

if (scene) {
  new IntersectionObserver(([entry]) => {
    stageVisible = entry.isIntersecting;
    setRunning();
  }).observe(stage);
  document.addEventListener('visibilitychange', setRunning);
}

/* ---------- Boot ---------- */

$$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
onBladesChange();
onScroll();
setRunning();
