// Wageningen B-screw series.
// Source: Oosterveld & van Oossanen, "Further computer-analyzed data of the
// Wageningen B-screw series", International Shipbuilding Progress 22 (1975).
// Table 1 gives the blade geometry, Table 5 the open-water polynomials (Rn = 2e6).

// [C, s (J), t (P/D), u (AE/A0), v (Z)]
const KT = [
  [0.00880496, 0, 0, 0, 0], [-0.204554, 1, 0, 0, 0], [0.166351, 0, 1, 0, 0], [0.158114, 0, 2, 0, 0],
  [-0.147581, 2, 0, 1, 0], [-0.481497, 1, 1, 1, 0], [0.415437, 0, 2, 1, 0], [0.0144043, 0, 0, 0, 1],
  [-0.0530054, 2, 0, 0, 1], [0.0143481, 0, 1, 0, 1], [0.0606826, 1, 1, 0, 1], [-0.0125894, 0, 0, 1, 1],
  [0.0109689, 1, 0, 1, 1], [-0.133698, 0, 3, 0, 0], [0.00638407, 0, 6, 0, 0], [-0.00132718, 2, 6, 0, 0],
  [0.168496, 3, 0, 1, 0], [-0.0507214, 0, 0, 2, 0], [0.0854559, 2, 0, 2, 0], [-0.0504475, 3, 0, 2, 0],
  [0.010465, 1, 6, 2, 0], [-0.00648272, 2, 6, 2, 0], [-0.00841728, 0, 3, 0, 1], [0.0168424, 1, 3, 0, 1],
  [-0.00102296, 3, 3, 0, 1], [-0.0317791, 0, 3, 1, 1], [0.018604, 1, 0, 2, 1], [-0.00410798, 0, 2, 2, 1],
  [-0.000606848, 0, 0, 0, 2], [-0.0049819, 1, 0, 0, 2], [0.0025983, 2, 0, 0, 2], [-0.000560528, 3, 0, 0, 2],
  [-0.00163652, 1, 2, 0, 2], [-0.000328787, 1, 6, 0, 2], [0.000116502, 2, 6, 0, 2], [0.000690904, 0, 0, 1, 2],
  [0.00421749, 0, 3, 1, 2], [0.0000565229, 3, 6, 1, 2], [-0.00146564, 0, 3, 2, 2],
];

const KQ = [
  [0.00379368, 0, 0, 0, 0], [0.00886523, 2, 0, 0, 0], [-0.032241, 1, 1, 0, 0], [0.00344778, 0, 2, 0, 0],
  [-0.0408811, 0, 1, 1, 0], [-0.108009, 1, 1, 1, 0], [-0.0885381, 2, 1, 1, 0], [0.188561, 0, 2, 1, 0],
  [-0.00370871, 1, 0, 0, 1], [0.00513696, 0, 1, 0, 1], [0.0209449, 1, 1, 0, 1], [0.00474319, 2, 1, 0, 1],
  [-0.00723408, 2, 0, 1, 1], [0.00438388, 1, 1, 1, 1], [-0.0269403, 0, 2, 1, 1], [0.0558082, 3, 0, 1, 0],
  [0.0161886, 0, 3, 1, 0], [0.00318086, 1, 3, 1, 0], [0.015896, 0, 0, 2, 0], [0.0471729, 1, 0, 2, 0],
  [0.0196283, 3, 0, 2, 0], [-0.0502782, 0, 1, 2, 0], [-0.030055, 3, 1, 2, 0], [0.0417122, 2, 2, 2, 0],
  [-0.0397722, 0, 3, 2, 0], [-0.00350024, 0, 6, 2, 0], [-0.0106854, 3, 0, 0, 1], [0.00110903, 3, 3, 0, 1],
  [-0.000313912, 0, 6, 0, 1], [0.0035985, 3, 0, 1, 1], [-0.00142121, 0, 6, 1, 1], [-0.00383637, 1, 0, 2, 1],
  [0.0126803, 0, 2, 2, 1], [-0.00318278, 2, 3, 2, 1], [0.00334268, 0, 6, 2, 1], [-0.00183491, 1, 1, 0, 2],
  [0.000112451, 3, 2, 0, 2], [-0.0000297228, 3, 6, 0, 2], [0.000269551, 1, 0, 1, 2], [0.00083265, 2, 0, 1, 2],
  [0.00155334, 0, 2, 1, 2], [0.000302683, 0, 6, 1, 2], [-0.0001843, 0, 0, 2, 2], [-0.000425399, 0, 3, 2, 2],
  [0.0000869243, 3, 3, 2, 2], [-0.0004659, 0, 6, 2, 2], [0.0000554194, 1, 6, 2, 2],
];

const poly = (terms, J, pd, ae, z) =>
  terms.reduce((sum, [c, s, t, u, v]) => sum + c * J ** s * pd ** t * ae ** u * z ** v, 0);

// Blade area ratios the series was tested at, per blade count.
export const AE_RANGE = { 3: [0.35, 0.8], 4: [0.4, 1.0], 5: [0.45, 1.05], 6: [0.5, 0.8], 7: [0.55, 0.85] };
export const PD_RANGE = [0.5, 1.4];

const RADII = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
// Chord tables stop at 0.9R: the published 1.0R row is a zero that would bend the spline.
const THREE_BLADE = {
  chord: [1.633, 1.832, 2.0, 2.12, 2.186, 2.168, 2.127, 1.657],
  lead: [0.616, 0.611, 0.599, 0.583, 0.558, 0.526, 0.481, 0.4],
  crest: [0.35, 0.35, 0.35, 0.355, 0.389, 0.442, 0.478, 0.5],
};
const MANY_BLADE = {
  chord: [1.662, 1.882, 2.05, 2.152, 2.187, 2.144, 1.97, 1.582],
  lead: [0.617, 0.613, 0.601, 0.586, 0.561, 0.524, 0.463, 0.351],
  crest: [0.35, 0.35, 0.351, 0.355, 0.389, 0.443, 0.479, 0.5],
};
const THICK_A = [0.0526, 0.0464, 0.0402, 0.034, 0.0278, 0.0216, 0.0154, 0.0092, 0.003];
const THICK_B = [0.004, 0.0035, 0.003, 0.0025, 0.002, 0.0015, 0.001, 0.0005, 0];

function sample(table, x) {
  const f = Math.min(Math.max((x - RADII[0]) / 0.1, 0), table.length - 1.0001);
  const i = Math.floor(f);
  const t = f - i;
  const p0 = table[Math.max(i - 1, 0)];
  const p1 = table[i];
  const p2 = table[i + 1];
  const p3 = table[Math.min(i + 2, table.length - 1)];
  // Catmull-Rom keeps the blade outline smooth between the published stations.
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

// Blade section at radius fraction x for a propeller of unit diameter.
export function section(x, z, ae) {
  const table = z === 3 ? THREE_BLADE : MANY_BLADE;
  let k;
  if (x >= 0.9) {
    // The table drops from 0.9R straight to zero; the real tip is rounded.
    const tip = (x - 0.9) / 0.1;
    k = table.chord[7] * Math.sqrt(Math.max(1 - tip * tip, 0));
  } else {
    k = sample(table.chord, x);
  }
  const chord = (k * ae) / z;
  const lead = sample(table.lead, x);
  const crest = sample(table.crest, x);
  const thickness = sample(THICK_A, x) - sample(THICK_B, x) * z;
  return { chord, lead, crest, thickness };
}

const RHO = 1025; // sea water, kg/m3
const KNOT = 0.514444; // m/s

export function coefficients(J, pd, ae, z) {
  const kt = poly(KT, J, pd, ae, z);
  const kq = poly(KQ, J, pd, ae, z);
  const eta = J > 0 && kq > 0 ? (J * kt) / (2 * Math.PI * kq) : 0;
  return { kt, kq, eta };
}

// Advance ratio where thrust reaches zero; the open-water curves stop there.
export function zeroThrustJ(pd, ae, z) {
  let lo = 0.02;
  let hi = 2;
  if (coefficients(hi, pd, ae, z).kt > 0) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (coefficients(mid, pd, ae, z).kt > 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function operatingPoint({ z, pd, ae, d, rpm, knots }) {
  const n = rpm / 60;
  const J = (knots * KNOT) / (n * d);
  const { kt, kq, eta } = coefficients(J, pd, ae, z);
  const thrust = (kt * RHO * n * n * d ** 4) / 1000; // kN
  const torque = (kq * RHO * n * n * d ** 5) / 1000; // kN.m
  const power = 2 * Math.PI * n * torque; // kW
  const tipSpeed = Math.PI * d * n; // m/s
  // Past zero thrust the regression is out of range and can turn positive again.
  return { J, kt, kq, eta, thrust, torque, power, tipSpeed, stalled: J >= zeroThrustJ(pd, ae, z) };
}
