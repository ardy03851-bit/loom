/* Tiny numerical library. Real gradients, real optimiser.
   No dependencies, runs in Safari on iPad and in Node for testing. */

export function zeros(n) {
  return new Float32Array(n);
}

export function randn(n, scale = 1) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    a[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307179586 * v) * scale;
  }
  return a;
}

/** A parameter is {name, p:Float32Array, g:Float32Array} */
export function param(name, size, scale) {
  return { name, p: randn(size, scale), g: zeros(size) };
}

export function zeroGrads(params) {
  for (const q of params) q.g.fill(0);
}

/** Adam optimiser. Works on flattened (p, g) pairs. */
export class Adam {
  constructor(params, lr = 0.004, beta1 = 0.9, beta2 = 0.999, eps = 1e-8) {
    this.params = params;
    this.lr = lr;
    this.b1 = beta1;
    this.b2 = beta2;
    this.eps = eps;
    this.t = 0;
    this.m = params.map((q) => zeros(q.p.length));
    this.v = params.map((q) => zeros(q.p.length));
    this.clip = 5;
  }

  step(lrOverride) {
    this.t++;
    const lr = lrOverride != null ? lrOverride : this.lr;
    const c1 = 1 - Math.pow(this.b1, this.t);
    const c2 = 1 - Math.pow(this.b2, this.t);
    for (let k = 0; k < this.params.length; k++) {
      const { p, g } = this.params[k];
      const m = this.m[k];
      const v = this.v[k];
      for (let i = 0; i < p.length; i++) {
        let gi = g[i];
        if (gi > this.clip) gi = this.clip;
        else if (gi < -this.clip) gi = -this.clip;
        m[i] = this.b1 * m[i] + (1 - this.b1) * gi;
        v[i] = this.b2 * v[i] + (1 - this.b2) * gi * gi;
        p[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + this.eps);
      }
    }
  }
}

export function softmaxInto(logits, out, offset = 0, n = logits.length) {
  let max = -Infinity;
  for (let i = 0; i < n; i++) if (logits[offset + i] > max) max = logits[offset + i];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(logits[offset + i] - max);
    out[i] = e;
    sum += e;
  }
  const inv = 1 / (sum || 1e-9);
  for (let i = 0; i < n; i++) out[i] *= inv;
  return out;
}

export function l2normInPlace(a, offset = 0, n = a.length) {
  let s = 0;
  for (let i = 0; i < n; i++) s += a[offset + i] * a[offset + i];
  const inv = 1 / (Math.sqrt(s) + 1e-8);
  for (let i = 0; i < n; i++) a[offset + i] *= inv;
  return inv;
}

export function dot(a, b, n = a.length, ao = 0, bo = 0) {
  let s = 0;
  for (let i = 0; i < n; i++) s += a[ao + i] * b[bo + i];
  return s;
}

/** Deterministic hash for feature hashing (FNV-1a). */
export function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

export function seedRandom(seed) {
  let s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/* Compact weight encoding: float32 → base64. Keeps exported models small. */
export function f32ToB64(arr) {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(s);
}

export function b64ToF32(str) {
  if (Array.isArray(str)) return Float32Array.from(str);
  const bin = atob(str);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Float32Array(u8.buffer);
}
