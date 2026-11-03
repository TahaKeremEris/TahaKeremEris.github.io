// WebGL2 renderer: a B-series propeller in bronze, and the water around it.
// The blade mesh is rebuilt from the published geometry on every change.
import { section } from './bseries.js';

const NR = 56; // radial stations
const NC = 30; // chordwise stations
const ROOT = 0.15; // first station sits inside the hub
const RAKE = Math.tan((15 * Math.PI) / 180); // B-series rake, aft

const WATERLINE_GLSL = `
uniform float uLevel, uTime, uDpr;
float waterline(float x) {
  float p = x / uDpr;
  return uLevel + uDpr * (
    5.0 * sin(p * 0.0071 + uTime * 0.8) +
    2.6 * sin(p * 0.0173 - uTime * 1.2) +
    1.1 * sin(p * 0.0410 + uTime * 1.9));
}`;

const WATER_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const WATER_FS = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uRes;
uniform vec3 uDeep;
uniform vec3 uShadow; // x, y, radius in device pixels
${WATERLINE_GLSL}
void main() {
  vec2 fc = gl_FragCoord.xy;
  float d = waterline(fc.x) - fc.y;
  float a = smoothstep(-1.0, 1.0, d);
  float depth = max(d, 0.0) / uRes.y;

  vec3 c = mix(vec3(0.05, 0.285, 0.355), uDeep, smoothstep(0.0, 0.8, depth));
  float xn = (fc.x / uRes.x - 0.5) * uRes.x / uRes.y;
  float r = sin(xn * 8.0 + depth * 2.5 + uTime * 0.22)
          + sin(xn * 17.0 - depth * 4.0 - uTime * 0.17)
          + sin(xn * 31.0 + depth * 1.5 + uTime * 0.31);
  r = pow(max(r / 3.0 * 0.5 + 0.5, 0.0), 3.0);
  c += vec3(0.20, 0.42, 0.44) * r * exp(-depth * 3.0) * (1.0 - smoothstep(0.3, 0.8, depth)) * 0.55;
  c += vec3(0.75, 0.95, 0.95) * exp(-abs(d) / (1.6 * uDpr)) * 0.8;
  vec4 under = vec4(c * a, a);

  // Above the water: a wet band on the paint and the propeller's shadow on the hull.
  float above = 1.0 - a;
  float wet = exp(-max(-d, 0.0) / (16.0 * uDpr)) * 0.3;
  float q = length((fc - uShadow.xy) / vec2(1.0, 1.04)) / uShadow.z;
  float shade = exp(-q * q * 1.25) * 0.5;
  float dark = 1.0 - (1.0 - wet) * (1.0 - shade);
  color = under + vec4(0.0, 0.0, 0.0, dark * above);
}`;

const PROP_VS = `#version 300 es
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
uniform mat4 uVP;
uniform vec2 uRot, uOffset;
uniform float uGrow;
out vec3 vP, vN, vM;
void main() {
  vM = aP;
  vec3 p = aP * uGrow;
  mat2 m = mat2(uRot.x, -uRot.y, uRot.y, uRot.x);
  p.xy = m * p.xy;
  vP = p;
  vN = vec3(m * aN.xy, aN.z);
  gl_Position = uVP * vec4(p, 1.0);
  gl_Position.xy += uOffset * gl_Position.w;
}`;

const PROP_FS = `#version 300 es
precision highp float;
in vec3 vP, vN, vM;
out vec4 color;
uniform vec3 uCam, uF0;
uniform float uRough;
${WATERLINE_GLSL}

const float PI = 3.14159265;

float softbox(vec3 d, vec3 c, vec3 u, vec3 v, vec2 size, float soft) {
  float t = dot(d, c);
  if (t <= 0.0) return 0.0;
  vec3 p = d / t;
  return smoothstep(size.x + soft, size.x - soft, abs(dot(p, u))) *
         smoothstep(size.y + soft, size.y - soft, abs(dot(p, v)));
}

// Dry dock: open sky above, the red hull and dock walls around, flooded basin below.
vec3 envAir(vec3 d, float r) {
  float up = d.y * 0.5 + 0.5;
  float az = atan(d.x, d.z);
  vec3 c = mix(vec3(0.17, 0.115, 0.08), vec3(0.4, 0.19, 0.11), smoothstep(0.2, 0.47, up));
  // Gantries and scaffolding along the horizon: this is what makes the metal read as metal.
  float edge = 0.12 + r * 0.6;
  float frames = smoothstep(-edge, edge, sin(az * 11.0) + 0.55 * sin(az * 27.0 + 1.0));
  c *= 0.95 + 0.1 * frames;
  float horizon = smoothstep(0.54 - r * 0.25, 0.56 + r * 0.25, up);
  vec3 sky = mix(vec3(0.74, 0.72, 0.68), vec3(0.26, 0.31, 0.38), smoothstep(0.56, 0.98, up));
  sky *= 0.9 + 0.14 * smoothstep(-edge * 2.0, edge * 2.0, sin(az * 5.0 + 0.6));
  c = mix(c, sky, horizon);
  float s = 0.02 + r * 0.5;
  c += vec3(2.5, 2.3, 2.0) * softbox(d, normalize(vec3(-0.45, 0.72, 0.53)), vec3(0.76, 0.0, 0.65), vec3(0.45, 0.68, -0.58), vec2(0.62, 0.05), s);
  c += vec3(1.7, 1.6, 1.45) * softbox(d, normalize(vec3(0.6, 0.55, 0.58)), vec3(0.7, 0.0, -0.72), vec3(-0.4, 0.83, -0.39), vec2(0.04, 0.7), s);
  c += vec3(1.0, 1.15, 1.35) * softbox(d, normalize(vec3(0.85, 0.08, 0.5)), vec3(-0.5, 0.0, 0.85), vec3(0.0, 1.0, 0.0), vec2(0.05, 0.8), s);
  c += vec3(1.2, 0.85, 0.55) * softbox(d, normalize(vec3(-0.9, -0.15, 0.4)), vec3(0.4, 0.0, 0.9), vec3(0.0, 1.0, 0.0), vec2(0.04, 0.6), s);
  return c;
}

// Under water: a bright window of sky straight up, falling off into blue.
vec3 envSea(vec3 d, float r) {
  vec3 c = mix(vec3(0.07, 0.075, 0.075), vec3(0.42, 0.45, 0.43), smoothstep(-0.7, 0.55, d.y));
  c += vec3(1.9, 2.0, 1.95) * smoothstep(0.66 - r * 0.3, 0.9 + r * 0.1, d.y);
  float s = 0.03 + r * 0.5;
  c += vec3(1.5, 1.55, 1.5) * softbox(d, normalize(vec3(-0.5, 0.45, 0.7)), vec3(0.8, 0.0, 0.57), vec3(0.3, 0.84, -0.42), vec2(0.5, 0.06), s);
  c += vec3(0.9, 0.95, 0.95) * softbox(d, normalize(vec3(0.7, 0.2, 0.68)), vec3(-0.7, 0.0, 0.7), vec3(0.0, 1.0, 0.0), vec2(0.05, 0.7), s);
  return c;
}

vec3 envBRDF(vec3 f0, float r, float nv) {
  vec4 q = r * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(q.x * q.x, exp(-9.28 * nv * 0.693)) * q.x + q.y;
  vec2 ab = vec2(-1.04, 1.04) * a + q.zw;
  return f0 * ab.x + ab.y;
}

float ggx(float nh, float a) {
  float a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

float smith(float nv, float nl, float r) {
  float k = (r + 1.0) * (r + 1.0) / 8.0;
  return (nv / (nv * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vP);
  if (dot(n, v) < 0.0) n = -n;

  // Concentric marks left by the polishing wheel.
  float rad = length(vP.xy);
  vec3 radial = vec3(vP.xy / max(rad, 1e-4), 0.0);
  float w = fwidth(rad);
  float fade = 1.0 - smoothstep(0.0006, 0.0028, w);
  float marks = sin(rad * 1700.0) * 0.55 + sin(rad * 3900.0 + 1.3) * 0.45;
  n = normalize(n + radial * marks * 0.022 * fade);

  // Propellers are finished by hand, so large surfaces are never optically flat.
  vec3 q = vM * 21.0;
  vec3 ripple = vec3(sin(q.y + 1.7 * sin(q.x * 0.6)), sin(q.x * 0.8 + 1.3 * sin(q.y * 0.7) + 2.0), 0.0);
  n = normalize(n + ripple * 0.006);

  float rough = uRough + 0.05 * sin(rad * 90.0 + vP.z * 40.0) * sin(atan(vP.y, vP.x) * 7.0);
  float nv = max(dot(n, v), 0.001);
  vec3 refl = reflect(-v, n);

  float sub = smoothstep(-1.0, 1.0, waterline(gl_FragCoord.x) - gl_FragCoord.y);
  vec3 env = mix(envAir(refl, rough), envSea(refl, rough), sub);
  vec3 c = env * envBRDF(uF0, rough, nv);

  // Blade roots sit in the hub's shadow.
  c *= 0.42 + 0.58 * smoothstep(0.075, 0.19, rad);

  // One small hard light for the glints along the edges.
  vec3 l = normalize(vec3(-0.55, 0.66, 0.5));
  vec3 h = normalize(l + v);
  float nl = max(dot(n, l), 0.0);
  vec3 f = uF0 + (1.0 - uF0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  float tight = max(rough * 0.55, 0.05);
  c += f * ggx(max(dot(n, h), 0.0), tight * tight) * smith(nv, nl, tight) / (4.0 * nv * nl + 1e-3) * nl * vec3(0.5, 0.47, 0.42) * mix(1.0, 0.5, sub);

  c = pow(aces(c * 0.8), vec3(1.0 / 2.2));
  c = mix(c, c * vec3(1.12, 1.03, 0.92) + vec3(0.0, 0.006, 0.014), sub);
  float d = waterline(gl_FragCoord.x) - gl_FragCoord.y;
  c += vec3(0.75, 0.95, 0.95) * exp(-abs(d) / (1.4 * uDpr)) * 0.7;
  color = vec4(c, 1.0);
}`;

function compile(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

// Writes one blade (back and face surfaces, position + normal) into `out`.
function buildBlade(z, pd, ae, out) {
  const stride = 6;
  const row = NC + 1;
  const sides = 2;
  const r0 = ROOT * 0.5;
  const stations = [];
  for (let i = 0; i <= NR; i++) {
    const x = ROOT + (1 - ROOT) * (1 - Math.pow(1 - i / NR, 1.5));
    const sec = section(Math.max(x, 0.2), z, ae);
    let { chord, lead, crest, thickness } = section(x, z, ae);
    if (x < 0.2) {
      const q = (0.2 - x) / 0.08;
      chord = sec.chord * (1 - 0.3 * q * q);
      lead = sec.lead;
      crest = sec.crest;
      thickness = sec.thickness;
    }
    stations.push({ x, crest, thickness, chord, lE: lead * chord, tE: (1 - lead) * chord });
  }
  // The published stations meet the rounded tip at a corner; relax the outline across it.
  for (let pass = 0; pass < 4; pass++) {
    for (const key of ['lE', 'tE']) {
      let prev = stations[0][key];
      for (let i = 1; i < NR; i++) {
        const here = stations[i][key];
        stations[i][key] = 0.25 * prev + 0.5 * here + 0.25 * stations[i + 1][key];
        prev = here;
      }
    }
  }
  for (let side = 0; side < sides; side++) {
    const base = side * (NR + 1) * row * stride;
    for (let i = 0; i <= NR; i++) {
      const { x, crest, chord, lE, tE } = stations[i];
      let { thickness } = stations[i];
      // Fillet where the blade grows out of the hub; thin the very tip.
      thickness *= 1 + 0.9 * Math.pow(Math.max(0.26 - x, 0) / 0.11, 2);
      thickness *= Math.min(1, chord / 0.018) * 0.85 + 0.15;
      const camber = 0.42 * Math.max(0.7 - x, 0) / 0.5;
      const r = x * 0.5;
      const phi = Math.atan2(pd, 2 * Math.PI * r);
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      for (let j = 0; j <= NC; j++) {
        const s = (1 - Math.cos((Math.PI * j) / NC)) / 2;
        const u = s < crest ? (crest - s) / crest : (s - crest) / (1 - crest);
        const face = camber * u * u;
        const back = face + (1 - face) * (1 - Math.pow(u, s < crest ? 2.1 : 1.8));
        const eta = (side === 0 ? back : face) * thickness;
        const xi = lE - s * (lE + tE);
        const along = xi * cos - eta * sin;
        const forward = xi * sin + eta * cos;
        const theta = along / r;
        const o = base + (i * row + j) * stride;
        out[o] = r * Math.sin(theta);
        out[o + 1] = r * Math.cos(theta);
        out[o + 2] = -forward + (r - r0) * RAKE;
      }
    }
    // Normals from the grid; the tip row is degenerate and copies its neighbour.
    for (let i = 0; i <= NR; i++) {
      for (let j = 0; j <= NC; j++) {
        const o = base + (i * row + j) * stride;
        const ii = Math.min(i, NR - 1);
        const a = base + (Math.min(ii + 1, NR) * row + j) * stride;
        const b = base + (Math.max(ii - 1, 0) * row + j) * stride;
        const c = base + (ii * row + Math.min(j + 1, NC)) * stride;
        const d = base + (ii * row + Math.max(j - 1, 0)) * stride;
        const ax = out[a] - out[b], ay = out[a + 1] - out[b + 1], az = out[a + 2] - out[b + 2];
        const bx = out[c] - out[d], by = out[c + 1] - out[d + 1], bz = out[c + 2] - out[d + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz) || 1;
        // Back faces forward (-z), face looks aft (+z).
        const sign = (nz / len > 0) === (side === 1) ? 1 : -1;
        out[o + 3] = (sign * nx) / len;
        out[o + 4] = (sign * ny) / len;
        out[o + 5] = (sign * nz) / len;
      }
    }
  }
}

function bladeIndices() {
  const row = NC + 1;
  const out = new Uint16Array(NR * NC * 6 * 2);
  let k = 0;
  for (let side = 0; side < 2; side++) {
    const base = side * (NR + 1) * row;
    for (let i = 0; i < NR; i++) {
      for (let j = 0; j < NC; j++) {
        const a = base + i * row + j;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        out.set([a, c, b, b, c, d], k);
        k += 6;
      }
    }
  }
  return out;
}

// Surface of revolution around z from a [z, radius] profile.
function lathe(profile, segments = 72) {
  const verts = new Float32Array(profile.length * (segments + 1) * 6);
  const index = new Uint16Array((profile.length - 1) * segments * 6);
  let v = 0;
  profile.forEach(([z, r], i) => {
    const [z0, r0] = profile[Math.max(i - 1, 0)];
    const [z1, r1] = profile[Math.min(i + 1, profile.length - 1)];
    const tz = z1 - z0;
    const tr = r1 - r0;
    const len = Math.hypot(tz, tr) || 1;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      verts.set([r * Math.cos(a), r * Math.sin(a), z, (tz / len) * Math.cos(a), (tz / len) * Math.sin(a), -tr / len], v);
      v += 6;
    }
  });
  let k = 0;
  const row = segments + 1;
  for (let i = 0; i < profile.length - 1; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * row + s;
      index.set([a, a + 1, a + row, a + 1, a + row + 1, a + row], k);
      k += 6;
    }
  }
  return { verts, index };
}

const HUB_PROFILE = [
  [-0.235, 0.05], [-0.232, 0.078], [-0.215, 0.09], [-0.1, 0.095], [0.03, 0.095], [0.1, 0.09], [0.128, 0.086],
  [0.131, 0.076], [0.136, 0.075], [0.17, 0.07], [0.215, 0.054], [0.25, 0.032], [0.268, 0.012], [0.272, 0],
];
const SHAFT_PROFILE = [[-1.8, 0.05], [-0.25, 0.05], [-0.235, 0.05]];

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}

function lookAt(eye) {
  let [zx, zy, zz] = eye;
  const zl = Math.hypot(zx, zy, zz);
  zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx; // up x z, with up = +y
  const xl = Math.hypot(xx, xy, xz);
  xx /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [
    xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
  ];
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
    }
  }
  return out;
}

const FOV = (26 * Math.PI) / 180;
const BRONZE = [1.0, 0.56, 0.17];
const STEEL = [0.32, 0.33, 0.35];

export function createPropeller(canvas, { deep = [0.047, 0.165, 0.243], reducedMotion = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.getExtension('OES_standard_derivatives');

  const water = compile(gl, WATER_VS, WATER_FS);
  const prop = compile(gl, PROP_VS, PROP_FS);
  const empty = gl.createVertexArray();

  const mesh = ({ verts, index }, usage = gl.STATIC_DRAW) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, usage);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, count: index.length };
  };

  const bladeData = new Float32Array((NR + 1) * (NC + 1) * 6 * 2);
  const blade = mesh({ verts: bladeData, index: bladeIndices() }, gl.DYNAMIC_DRAW);
  const hub = mesh(lathe(HUB_PROFILE));
  const shaft = mesh(lathe(SHAFT_PROFILE, 40));

  const target = { z: 4, pd: 1, ae: 0.7 };
  const shown = { z: 4, pd: 0, ae: 0 }; // pd = 0 forces the first build
  const pose = { x: 0, y: -0.4, size: 0.6, yaw: 0.2, pitch: 0.08 };
  const look = { yaw: 0, pitch: 0 };
  const view = { width: 1, height: 1, dpr: 1, level: 0 };
  let angle = 0.4;
  let omega = 0;
  let spinTarget = reducedMotion ? 0 : 0.5;
  let bladesZ = 4;
  let last = 0;
  let clock = 0;
  let dirty = true;
  let quality = 1; // drops on slow GPUs
  let slowTime = 0;
  let slowFrames = 0;

  function resize() {
    const box = canvas.getBoundingClientRect();
    view.dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    view.width = Math.max(Math.round(box.width * view.dpr), 1);
    view.height = Math.max(Math.round(box.height * view.dpr), 1);
    if (canvas.width !== view.width || canvas.height !== view.height) {
      canvas.width = view.width;
      canvas.height = view.height;
    }
    gl.viewport(0, 0, view.width, view.height);
    dirty = true;
  }

  function ease(dt) {
    const k = 1 - Math.exp(-dt * 9);
    let changed = false;
    for (const key of ['pd', 'ae']) {
      if (Math.abs(shown[key] - target[key]) > 0.0005) {
        shown[key] = shown[key] === 0 ? target[key] : shown[key] + (target[key] - shown[key]) * k;
        changed = true;
      }
    }
    if (shown.z !== target.z) {
      shown.z = target.z;
      changed = true;
    }
    if (changed) {
      buildBlade(shown.z, shown.pd, shown.ae, bladeData);
      gl.bindBuffer(gl.ARRAY_BUFFER, blade.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, bladeData);
      dirty = true;
    }
    if (Math.abs(bladesZ - target.z) > 0.001) {
      bladesZ += (target.z - bladesZ) * k;
      dirty = true;
    } else {
      bladesZ = target.z;
    }
  }

  function draw() {
    const { width, height, dpr, level } = view;
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const uniforms = (u) => {
      gl.uniform1f(u.uLevel, level * dpr);
      gl.uniform1f(u.uTime, clock);
      gl.uniform1f(u.uDpr, dpr);
    };

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(water.program);
    uniforms(water.uniforms);
    gl.uniform2f(water.uniforms.uRes, width, height);
    gl.uniform3fv(water.uniforms.uDeep, deep);
    const px = (pose.x * 0.5 + 0.5) * width;
    const py = (pose.y * 0.5 + 0.5) * height;
    gl.uniform3f(water.uniforms.uShadow, px + 0.05 * pose.size * height, py - 0.08 * pose.size * height, 0.52 * pose.size * height);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(prop.program);
    uniforms(prop.uniforms);
    const distance = 1 / (2 * Math.tan(FOV / 2) * pose.size);
    const yaw = pose.yaw + look.yaw;
    const pitch = pose.pitch + look.pitch;
    const eye = [
      distance * Math.sin(yaw) * Math.cos(pitch),
      distance * Math.sin(pitch),
      distance * Math.cos(yaw) * Math.cos(pitch),
    ];
    const vp = multiply(perspective(FOV, width / height, 0.05, 40), lookAt(eye));
    gl.uniformMatrix4fv(prop.uniforms.uVP, false, vp);
    gl.uniform3fv(prop.uniforms.uCam, eye);
    gl.uniform2f(prop.uniforms.uOffset, pose.x, pose.y);

    const part = (m, f0, rough, rotation, grow = 1) => {
      gl.uniform3fv(prop.uniforms.uF0, f0);
      gl.uniform1f(prop.uniforms.uRough, rough);
      gl.uniform2f(prop.uniforms.uRot, Math.cos(rotation), Math.sin(rotation));
      gl.uniform1f(prop.uniforms.uGrow, grow);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    };

    part(shaft, STEEL, 0.34, 0);
    part(hub, BRONZE, 0.26, angle);
    // Blades slide apart as the count changes; a new one grows out of the hub.
    const count = Math.ceil(bladesZ - 0.001);
    const spacing = (Math.PI * 2) / bladesZ;
    for (let i = 0; i < count; i++) {
      const grow = i < Math.floor(bladesZ + 0.001) ? 1 : bladesZ - Math.floor(bladesZ);
      part(blade, BRONZE, 0.2, angle + i * spacing, grow);
    }
  }

  function adapt(elapsed) {
    // Ignore long gaps: a throttled or hidden tab says nothing about the GPU.
    if (elapsed > 200 || elapsed <= 0) return;
    slowTime += elapsed;
    if (++slowFrames < 45) return;
    if (slowTime / slowFrames > 28 && view.dpr > 0.8) {
      quality *= 0.8;
      resize();
    }
    slowTime = 0;
    slowFrames = 0;
  }

  function frame(now) {
    adapt(now - last);
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    if (!reducedMotion) clock += dt;
    ease(dt);
    if (Math.abs(omega - spinTarget) > 0.001) omega += (spinTarget - omega) * (1 - Math.exp(-dt * 1.6));
    angle += omega * dt;
    if (!reducedMotion || dirty || omega !== 0) {
      draw();
      dirty = false;
    }
  }

  resize();
  return {
    frame,
    resize,
    invalidate() { dirty = true; },
    setParams({ z, pd, ae }) { Object.assign(target, { z, pd, ae }); dirty = true; },
    setSpin(radPerSec) { spinTarget = reducedMotion ? 0 : radPerSec; },
    kick(amount) { if (!reducedMotion) omega += amount; },
    setPose(next) { Object.assign(pose, next); dirty = true; },
    setLook(yaw, pitch) { look.yaw = yaw; look.pitch = pitch; dirty = true; },
    setLevel(cssPixelsFromBottom) { view.level = cssPixelsFromBottom; dirty = true; },
  };
}
