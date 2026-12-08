/* A small neural language model (character level, fixed context window).
   Embedding table → concatenated context → tanh hidden layer → softmax over the
   next character. Trained by backpropagation with Adam. Real weights all the
   way down; generation samples from the network's own distribution. */

import { param, zeros, Adam, zeroGrads, f32ToB64, b64ToF32 } from './nn.js';

export const LM_CFG = {
  ctx: 10,
  emb: 16,
  hidden: 112,
  batch: 16,
  steps: 1200,
  lr: 0.006,
};

export function buildVocab(text) {
  const set = new Set();
  for (const ch of text) set.add(ch);
  const chars = Array.from(set).sort();
  return chars;
}

export function encode(text, chars) {
  const map = new Map();
  chars.forEach((c, i) => map.set(c, i));
  const ids = new Int32Array(text.length);
  for (let i = 0; i < text.length; i++) ids[i] = map.has(text[i]) ? map.get(text[i]) : 0;
  return ids;
}

export class CharLM {
  constructor(cfg = {}) {
    this.cfg = { ...LM_CFG, ...cfg };
    this.V = cfg.V || 2;
    this.chars = cfg.chars || ['\n', ' '];
    const c = this.cfg;
    const s = 1 / Math.sqrt(c.ctx * c.emb);
    this.E = param('E', this.V * c.emb, 0.08);
    this.W1 = param('W1', c.ctx * c.emb * c.hidden, s);
    this.b1 = param('b1', c.hidden, 0);
    this.W2 = param('W2', c.hidden * this.V, 1 / Math.sqrt(c.hidden));
    this.b2 = param('b2', this.V, 0);
    this.params = [this.E, this.W1, this.b1, this.W2, this.b2];
    this.opt = new Adam(this.params, c.lr);
    this.history = [];
    this.step = 0;
  }

  forward(ctxIds, wantProbs = false) {
    const { ctx, emb, hidden } = this.cfg;
    const V = this.V;
    const CD = ctx * emb;
    const x = new Float32Array(CD);
    for (let t = 0; t < ctx; t++) {
      const base = ctxIds[t] * emb;
      for (let d = 0; d < emb; d++) x[t * emb + d] = this.E.p[base + d];
    }
    const h = new Float32Array(hidden);
    const W1 = this.W1.p;
    h.set(this.b1.p);
    for (let k = 0; k < hidden; k++) {
      let s = 0;
      for (let i = 0; i < CD; i++) s += W1[k * CD + i] * x[i];
      h[k] = Math.tanh(s + this.b1.p[k]);
    }
    const logits = new Float32Array(V);
    const W2 = this.W2.p;
    logits.set(this.b2.p);
    for (let k = 0; k < hidden; k++) {
      const hk = h[k];
      if (hk === 0) continue;
      const base = k * V;
      for (let j = 0; j < V; j++) logits[j] += hk * W2[base + j];
    }
    const cache = { ctxIds, x, h, logits };
    if (!wantProbs) return { logits, cache, probs: null };
    return { logits, cache, probs: softmaxArr(logits) };
  }

  lossAndBackward(ctxIds, target) {
    const { ctx, emb, hidden } = this.cfg;
    const V = this.V;
    const CD = ctx * emb;
    const { cache } = this.forward(ctxIds, false);
    const { x, h, logits } = cache;
    const p = softmaxArr(logits);
    const loss = -Math.log(Math.max(p[target], 1e-9));

    const dlogits = p;
    dlogits[target] -= 1;

    const W2 = this.W2.p, dW2 = this.W2.g, db2 = this.b2.g;
    const dh = new Float32Array(hidden);
    for (let j = 0; j < V; j++) db2[j] += dlogits[j];
    for (let k = 0; k < hidden; k++) {
      const base = k * V;
      let s = 0;
      for (let j = 0; j < V; j++) {
        dW2[base + j] += h[k] * dlogits[j];
        s += W2[base + j] * dlogits[j];
      }
      dh[k] = s * (1 - h[k] * h[k]);
    }
    const W1 = this.W1.p, dW1 = this.W1.g, db1 = this.b1.g;
    for (let k = 0; k < hidden; k++) db1[k] += dh[k];
    const dx = new Float32Array(CD);
    for (let k = 0; k < hidden; k++) {
      const g = dh[k];
      if (g === 0) continue;
      const base = k * CD;
      for (let i = 0; i < CD; i++) dW1[base + i] += g * x[i];
    }
    for (let i = 0; i < CD; i++) {
      let s = 0;
      for (let k = 0; k < hidden; k++) s += W1[k * CD + i] * dh[k];
      dx[i] = s;
    }
    const dE = this.E.g;
    for (let t = 0; t < ctx; t++) {
      const base = ctxIds[t] * emb;
      for (let d = 0; d < emb; d++) dE[base + d] += dx[t * emb + d];
    }
    return loss;
  }

  async train(ids, onProgress, opts = {}) {
    const steps = opts.steps || this.cfg.steps;
    const B = this.cfg.batch;
    const ctx = this.cfg.ctx;
    const n = ids.length - ctx - 1;
    if (n < 1) throw new Error('Not enough text to train on.');
    const hist = [];
    for (let s = 0; s < steps; s++) {
      zeroGrads(this.params);
      let loss = 0;
      for (let b = 0; b < B; b++) {
        const start = Math.floor(Math.random() * n);
        const ctxIds = ids.subarray(start, start + ctx);
        loss += this.lossAndBackward(ctxIds, ids[start + ctx]);
      }
      const avg = loss / B;
      const inv = 1 / B;
      for (const q of this.params) for (let i = 0; i < q.g.length; i++) q.g[i] *= inv;
      this.opt.step();
      this.step++;
      hist.push(avg);
      if (!Number.isFinite(avg)) break;
      if (onProgress && (s % 10 === 0 || s === steps - 1)) {
        const recent = hist.slice(-40);
        const running = recent.reduce((a, b) => a + b, 0) / recent.length;
        onProgress({ step: s + 1, steps, loss: avg, smooth: running, history: hist });
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    this.history = hist;
    return { finalLoss: hist.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, hist.length) };
  }

  sample(prompt, opts = {}) {
    const { ctx, emb } = this.cfg;
    const temp = opts.temperature != null ? opts.temperature : 0.75;
    const max = opts.maxTokens || 220;
    const topK = opts.topK || 12;
    const map = this.map || (this.map = new Map(this.chars.map((c, i) => [c, i])));
    const seed = String(prompt || '');
    let window = [];
    for (const ch of seed) window.push(map.has(ch) ? map.get(ch) : 0);
    while (window.length < ctx) window.unshift(window.length ? window[0] : 0);
    let out = '';
    for (let i = 0; i < max; i++) {
      const ctxIds = Int32Array.from(window.slice(-ctx));
      const { probs } = this.forward(ctxIds, true);
      const id = sampleFrom(probs, temp, topK);
      const ch = this.chars[id];
      out += ch;
      window.push(id);
      if (opts.stopAt && ch === opts.stopAt) break;
    }
    return out;
  }

  toJSON(meta = {}) {
    return {
      format: 'glassbox.lm/v1',
      kind: 'text',
      meta,
      cfg: this.cfg,
      vocab: this.chars,
      weights: {
        E: f32ToB64(this.E.p),
        W1: f32ToB64(this.W1.p),
        b1: f32ToB64(this.b1.p),
        W2: f32ToB64(this.W2.p),
        b2: f32ToB64(this.b2.p),
      },
      trained: { steps: this.step, history: this.history.slice(-200) },
    };
  }

  static fromJSON(obj) {
    const m = new CharLM({ ...obj.cfg, V: obj.vocab.length, chars: obj.vocab });
    m.E.p.set(b64ToF32(obj.weights.E));
    m.W1.p.set(b64ToF32(obj.weights.W1));
    m.b1.p.set(b64ToF32(obj.weights.b1));
    m.W2.p.set(b64ToF32(obj.weights.W2));
    m.b2.p.set(b64ToF32(obj.weights.b2));
    m.step = (obj.trained && obj.trained.steps) || 0;
    m.history = (obj.trained && obj.trained.history) || [];
    return m;
  }
}

function softmaxArr(logits) {
  let mx = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > mx) mx = logits[i];
  let sum = 0;
  const p = new Float32Array(logits.length);
  for (let i = 0; i < logits.length; i++) { p[i] = Math.exp(logits[i] - mx); sum += p[i]; }
  const inv = 1 / (sum || 1e-9);
  for (let i = 0; i < p.length; i++) p[i] *= inv;
  return p;
}

function sampleFrom(probs, temp, k) {
  if (temp <= 0.01) {
    let best = 0;
    for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
    return best;
  }
  const idx = Array.from(probs.keys()).sort((a, b) => probs[b] - probs[a]).slice(0, k);
  const scaled = idx.map((i) => Math.pow(probs[i], 1 / temp));
  const sum = scaled.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let j = 0; j < idx.length; j++) {
    r -= scaled[j];
    if (r <= 0) return idx[j];
  }
  return idx[0];
}
