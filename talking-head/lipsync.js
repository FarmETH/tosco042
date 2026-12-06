// lipsync.js: one solver shared by the browser page and the offline video bake (node).
// Input: timeline JSON (Azure viseme events + acting keys + blinks + gaze + head keys).
// Output at any time t: weights for Apple ARKit's 52 blendshapes + Head rotation.

export const ARKIT52 = [
  'eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft', 'eyeSquintLeft', 'eyeWideLeft',
  'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight',
  'jawForward', 'jawLeft', 'jawRight', 'jawOpen',
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight', 'mouthSmileLeft', 'mouthSmileRight',
  'mouthFrownLeft', 'mouthFrownRight', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthPressLeft', 'mouthPressRight',
  'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];

// Azure Speech viseme IDs (en-US) -> phonemes, and the ARKit mix used for each on this character.
// "LR:" expands to the Left and Right shape at the same weight.
export const AZURE_VISEMES = {
  0: { ph: 'silence', mix: {} },
  1: { ph: 'æ ə ʌ', mix: { jawOpen: 0.50, 'LR:mouthLowerDown': 0.25, 'LR:mouthStretch': 0.15 } },
  2: { ph: 'ɑ (ah)', mix: { jawOpen: 0.95, 'LR:mouthLowerDown': 0.35, mouthFunnel: 0.05 } },
  3: { ph: 'ɔ', mix: { jawOpen: 0.70, mouthFunnel: 0.40, mouthPucker: 0.10 } },
  4: { ph: 'ɛ ʊ eɪ', mix: { jawOpen: 0.45, 'LR:mouthStretch': 0.25, 'LR:mouthSmile': 0.15 } },
  5: { ph: 'ɝ', mix: { jawOpen: 0.30, mouthFunnel: 0.45, mouthPucker: 0.25 } },
  6: { ph: 'j i ɪ', mix: { jawOpen: 0.22, 'LR:mouthStretch': 0.45, 'LR:mouthSmile': 0.30 } },
  7: { ph: 'w u (w/oo)', mix: { jawOpen: 0.14, mouthPucker: 0.95, mouthFunnel: 0.50 } },
  8: { ph: 'o oʊ', mix: { jawOpen: 0.50, mouthFunnel: 0.70, mouthPucker: 0.35 } },
  9: { ph: 'aʊ', mix: { jawOpen: 0.75, mouthFunnel: 0.30 }, glide: [2, 7] },
  10: { ph: 'ɔɪ', mix: { jawOpen: 0.60, mouthFunnel: 0.30 }, glide: [3, 6] },
  11: { ph: 'aɪ', mix: { jawOpen: 0.75, 'LR:mouthStretch': 0.2 }, glide: [2, 6] },
  12: { ph: 'h', mix: { jawOpen: 0.30 } },
  13: { ph: 'ɹ', mix: { jawOpen: 0.20, mouthPucker: 0.50, mouthFunnel: 0.30 } },
  14: { ph: 'l', mix: { jawOpen: 0.32, tongueOut: 0.12, 'LR:mouthStretch': 0.10 } },
  15: { ph: 's z', mix: { jawOpen: 0.08, 'LR:mouthStretch': 0.40, 'LR:mouthSmile': 0.15 } },
  16: { ph: 'ʃ tʃ dʒ ʒ', mix: { jawOpen: 0.14, mouthFunnel: 0.60, mouthPucker: 0.30, mouthShrugUpper: 0.2 } },
  17: { ph: 'ð', mix: { jawOpen: 0.18, tongueOut: 0.55 } },
  18: { ph: 'f v', mix: { jawOpen: 0.12, mouthRollLower: 1.0, 'LR:mouthUpperUp': 0.40, mouthShrugUpper: 0.1 } },
  19: { ph: 'd t n θ', mix: { jawOpen: 0.22, 'LR:mouthStretch': 0.15, tongueOut: 0.08 } },
  20: { ph: 'k g ŋ', mix: { jawOpen: 0.28, 'LR:mouthStretch': 0.10 } },
  21: { ph: 'p b m', mix: { jawOpen: 0.06, mouthClose: 0.06, 'LR:mouthPress': 0.80, mouthRollLower: 0.25, mouthRollUpper: 0.20 } },
};
// Cohen-Massaro style dominance: strength and temporal spread per viseme.
const DOM = { 0: [0.6, 1.4], 7: [1.8, 1.5], 13: [1.2, 1.2], 16: [1.4, 1.2], 18: [2.6, 0.9], 21: [3.2, 0.8], 12: [0.25, 1.0], 19: [0.6, 1.0], 20: [0.6, 1.0] };
const dom = id => DOM[id] || [1.0, 1.0];

export function expandMix(mix) {
  const o = {};
  for (const [k, v] of Object.entries(mix)) {
    if (k.startsWith('LR:')) { o[k.slice(3) + 'Left'] = v; o[k.slice(3) + 'Right'] = v; } else o[k] = v;
  }
  return o;
}
const MIX = Object.fromEntries(Object.entries(AZURE_VISEMES).map(([k, v]) => [k, expandMix(v.mix)]));

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));

// Pre-expand diphthongs into two targets and compute centres/widths once.
export function prepare(tl) {
  const keys = [];
  for (const v of tl.visemes) {
    const d = v.dur, t0 = v.t;
    const g = AZURE_VISEMES[v.id].glide;
    const parts = g ? [[g[0], 0.30, 0.55], [g[1], 0.80, 0.45]] : [[v.id, 0.5, 1.0]];
    for (const [id, at, frac] of parts) {
      const [a, s] = dom(id);
      keys.push({ id, c: t0 + d * at, w: Math.max(0.035, d * frac * 0.62) * s, a, src: v.id });
    }
  }
  tl._keys = keys;
  return tl;
}

function envAt(tl, t) {
  const e = tl.envelope; if (!e) return 0.6;
  const x = (t - tl.audioOffset) * e.rate; const i = Math.floor(x);
  if (i < 0 || i >= e.data.length - 1) return 0;
  return e.data[i] + (e.data[i + 1] - e.data[i]) * (x - i);
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Main solver. Returns { w: {arkitName: 0..1}, head: {pitch, yaw, roll} (degrees), viseme: id }
export function solve(tl, t, opts = {}) {
  if (!tl._keys) prepare(tl);
  const w = Object.fromEntries(ARKIT52.map(n => [n, 0]));
  const ts = t - tl.audioOffset; // speech time
  // ---- 1. visemes with coarticulation (normalised dominance blend)
  let sum = 0.0; const acc = {};
  let best = 0, bestD = 0;
  const rest = 0.2; // dominance of the rest pose
  for (const k of tl._keys) {
    if (Math.abs(ts - k.c) > 0.35) continue;
    const D = k.a * bell(ts, k.c, k.w);
    if (D < 1e-4) continue;
    sum += D;
    for (const [n, v] of Object.entries(MIX[k.id])) acc[n] = (acc[n] || 0) + D * v;
    if (D > bestD) { bestD = D; best = k.src; }
  }
  const norm = sum + rest;
  for (const [n, v] of Object.entries(acc)) w[n] = v / norm;
  // ---- 2. hard targets so the key shapes always read
  let close = 0, tuck = 0, round = 0;
  for (const k of tl._keys) {
    if (Math.abs(ts - k.c) > 0.2) continue;
    if (k.id === 21) close = Math.max(close, bell(ts, k.c, k.w * 0.9));
    if (k.id === 18) tuck = Math.max(tuck, bell(ts, k.c, k.w * 0.9));
    if (k.id === 7) round = Math.max(round, bell(ts, k.c, k.w));
  }
  const env = envAt(tl, t);
  const gain = opts.gain ?? 1.35;
  w.jawOpen = clamp(w.jawOpen * gain * (0.6 + 0.7 * env));
  w.mouthRollLower = Math.max(w.mouthRollLower, 0.95 * tuck);
  w.jawOpen = w.jawOpen * (1 - 0.6 * tuck) + 0.10 * tuck;
  w.mouthPucker = Math.max(w.mouthPucker, 0.9 * round);
  w.mouthFunnel = Math.max(w.mouthFunnel, 0.45 * round);
  w.mouthPressLeft = Math.max(w.mouthPressLeft, 0.8 * close); w.mouthPressRight = Math.max(w.mouthPressRight, 0.8 * close);
  // ARKit semantics: mouthClose closes the lips (here: the beak) against whatever the jaw is doing.
  w.mouthClose = Math.max(w.mouthClose, close * w.jawOpen);
  // ---- 3. acting layer (authored keys: smiles, brows, looks), smooth in/out
  for (const a of tl.acting || []) {
    const k = sstep(a.t0 - (a.in ?? 0.18), a.t0, t) * (1 - sstep(a.t1, a.t1 + (a.out ?? 0.3), t));
    if (k <= 0) continue;
    for (const [n, v] of Object.entries(expandMix(a.shapes))) w[n] = (w[n] || 0) + v * k;
  }
  // ---- 4. blinks (fast close, slower open)
  let blink = 0;
  for (const b of tl.blinks || []) {
    const x = t - b;
    if (x < -0.08 || x > 0.25) continue;
    blink = Math.max(blink, x < 0 ? sstep(-0.075, 0, x) : 1 - sstep(0.05, 0.19, x));
  }
  w.eyeBlinkLeft = clamp(w.eyeBlinkLeft + blink); w.eyeBlinkRight = clamp(w.eyeBlinkRight + blink);
  // ---- 5. gaze: saccades (step + 40 ms settle) held between darts, plus authored looks
  let gx = 0, gy = 0;
  for (const s of tl.gaze || []) {
    if (t < s.t) break;
    const k = sstep(s.t, s.t + 0.045, t); gx = gx + (s.x - gx) * k; gy = gy + (s.y - gy) * k;
  }
  // x>0 = character looks to its own left; y>0 = up
  const L = gx > 0 ? ['eyeLookOutLeft', 'eyeLookInRight'] : ['eyeLookInLeft', 'eyeLookOutRight'];
  w[L[0]] += Math.abs(gx); w[L[1]] += Math.abs(gx);
  if (gy > 0) { w.eyeLookUpLeft += gy; w.eyeLookUpRight += gy; } else { w.eyeLookDownLeft -= gy; w.eyeLookDownRight -= gy; }
  // ---- 6. head: authored keys (smooth) + nods on stressed syllables + slow idle sway
  const head = { pitch: 0, yaw: 0, roll: 0 };
  const hk = tl.head || [];
  if (hk.length) {
    let i = 0; while (i < hk.length - 1 && hk[i + 1].t <= t) i++;
    const a = hk[i], b = hk[Math.min(i + 1, hk.length - 1)];
    const u = b.t > a.t ? sstep(a.t, b.t, t) : 0;
    for (const k of ['pitch', 'yaw', 'roll']) head[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * u;
  }
  for (const n of tl.nods || []) {
    const x = t - n.t; if (x < -0.15 || x > 0.6) continue;
    head.pitch += n.amp * (x < 0 ? sstep(-0.15, 0, x) : Math.exp(-x * 6) * Math.cos(x * 9));
  }
  head.pitch += 0.8 * Math.sin(t * 1.3) + 0.4 * Math.sin(t * 2.9 + 1);
  head.yaw += 1.2 * Math.sin(t * 0.7 + 0.5);
  head.roll += 0.8 * Math.sin(t * 0.9 + 2);
  // lids win over gaze: while the lids travel, ease the eyes out of looking up so the cornea never meets the lid
  for (const s of ['Left', 'Right']) w['eyeLookUp' + s] *= 1 - clamp(w['eyeBlink' + s] * 1.4);
  for (const n of ARKIT52) w[n] = clamp(w[n]);
  return { w, head, viseme: bestD > 0.3 ? best : 0, env };
}

// Utility for the page: viseme id active at time t (for the caption)
export function visemeAt(tl, t) {
  const ts = t - tl.audioOffset;
  for (const v of tl.visemes) if (ts >= v.t && ts < v.t + v.dur) return v;
  return null;
}
export { rng };
