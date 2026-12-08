/* Chat model: a dual-encoder neural network trained with contrastive loss.
   Question and answer are each mapped to a learned vector; training pulls a
   matching pair together and pushes mismatched pairs apart. At inference the
   model embeds what you typed and finds the answer vector closest to it.

   Everything here is real gradient descent on real weights. No API calls. */

import { param, zeros, Adam, zeroGrads, l2normInPlace, dot, hashStr, f32ToB64, b64ToF32 } from './nn.js';

export const DEFAULT_CFG = {
  dim: 768,       // hashed feature space
  hidden: 64,
  emb: 48,
  temperature: 0.1,
  steps: 600,
  batch: 24,
  lr: 0.01,
};

const TOKEN_RE = /[\p{L}\p{N}']+/gu;

export function tokenize(text) {
  const s = String(text).toLowerCase();
  const out = [];
  let m;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(s))) out.push(m[0]);
  return out;
}

/** Signed feature hashing over unigrams and bigrams → {idx: Int32Array, val: Float32Array} */
export function featurize(text, dim) {
  const toks = tokenize(text);
  const seen = new Map();
  const add = (key, w) => {
    const h = hashStr(key);
    const idx = h % dim;
    const sign = (h >>> 16) & 1 ? 1 : -1;
    seen.set(idx, (seen.get(idx) || 0) + sign * w);
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    add('u:' + t, 1);
    if (i + 1 < toks.length) add('b:' + t + '_' + toks[i + 1], 0.6);
    // character trigrams let the model generalise to words it never saw
    if (t.length >= 3) {
      const p = '^' + t + '$';
      for (let k = 0; k + 3 <= p.length; k++) add('c:' + p.slice(k, k + 3), 0.35);
    }
  }
  const idx = new Int32Array(seen.size);
  const val = new Float32Array(seen.size);
  let k = 0;
  for (const [i, v] of seen) { idx[k] = i; val[k] = v; k++; }
  return { idx, val };
}

class Encoder {
  constructor(cfg, tag, scale) {
    this.cfg = cfg;
    this.W1 = param(tag + '.W1', cfg.dim * cfg.hidden, scale);
    this.b1 = param(tag + '.b1', cfg.hidden, 0);
    this.W2 = param(tag + '.W2', cfg.hidden * cfg.emb, scale);
    this.b2 = param(tag + '.b2', cfg.emb, 0);
    this.params = [this.W1, this.b1, this.W2, this.b2];
  }

  forward(feats) {
    const { dim, hidden, emb } = this.cfg;
    const W1 = this.W1.p, b1 = this.b1.p, W2 = this.W2.p, b2 = this.b2.p;
    const h = new Float32Array(hidden);
    for (let j = 0; j < hidden; j++) h[j] = b1[j];
    const { idx, val } = feats;
    for (let f = 0; f < idx.length; f++) {
      const base = idx[f] * hidden;
      const w = val[f];
      for (let j = 0; j < hidden; j++) h[j] += w * W1[base + j];
    }
    for (let j = 0; j < hidden; j++) h[j] = Math.tanh(h[j]);

    const raw = new Float32Array(emb);
    raw.set(b2);
    for (let j = 0; j < hidden; j++) {
      const hj = h[j];
      if (hj === 0) continue;
      const base = j * emb;
      for (let e = 0; e < emb; e++) raw[e] += hj * W2[base + e];
    }
    let sq = 0;
    for (let e = 0; e < emb; e++) sq += raw[e] * raw[e];
    const norm = Math.sqrt(sq) + 1e-8;
    const v = new Float32Array(emb);
    for (let e = 0; e < emb; e++) v[e] = raw[e] / norm;
    return { h, raw, v, norm, feats };
  }

  backward(cache, dv) {
    const { dim, hidden, emb } = this.cfg;
    const { h, v, norm, feats } = cache;
    const dRaw = new Float32Array(emb);
    const proj = dot(v, dv, emb);
    for (let e = 0; e < emb; e++) dRaw[e] = (dv[e] - v[e] * proj) / norm;

    const W2 = this.W2.p, dW2 = this.W2.g, db2 = this.b2.g;
    const dh = new Float32Array(hidden);
    for (let e = 0; e < emb; e++) db2[e] += dRaw[e];
    for (let j = 0; j < hidden; j++) {
      const base = j * emb;
      let s = 0;
      for (let e = 0; e < emb; e++) {
        dW2[base + e] += h[j] * dRaw[e];
        s += W2[base + e] * dRaw[e];
      }
      dh[j] = s * (1 - h[j] * h[j]);
    }
    const W1 = this.W1.p, dW1 = this.W1.g, db1 = this.b1.g;
    for (let j = 0; j < hidden; j++) db1[j] += dh[j];
    const { idx, val } = feats;
    for (let f = 0; f < idx.length; f++) {
      const base = idx[f] * hidden;
      const w = val[f];
      for (let j = 0; j < hidden; j++) dW1[base + j] += w * dh[j];
    }
  }
}

export class ChatModel {
  constructor(cfg = {}) {
    this.cfg = { ...DEFAULT_CFG, ...cfg };
    const s = 1 / Math.sqrt(this.cfg.hidden);
    this.q = new Encoder(this.cfg, 'q', s);
    this.r = new Encoder(this.cfg, 'r', s);
    this.params = [...this.q.params, ...this.r.params];
    this.opt = new Adam(this.params, this.cfg.lr);
    this.pairs = [];
    this.step = 0;
    this.history = [];
    this.index = { q: [], r: [] };
    this.lex = null;
  }

  setPairs(pairs) {
    this.pairs = pairs.filter((p) => p.input.trim() && p.output.trim());
    this.reindex();
    return this;
  }

  reindex() {
    this.index.q = this.pairs.map((p) => this.q.forward(featurize(p.input, this.cfg.dim)).v);
    this.index.r = this.pairs.map((p) => this.r.forward(featurize(p.output, this.cfg.dim)).v);
    this.buildLexical();
  }

  /** Plain word-overlap index. Kept alongside the network so a brand-new
      model still behaves sensibly before it has learned much. */
  buildLexical() {
    const df = new Map();
    const docs = this.pairs.map((p) => {
      const toks = tokenize(p.input);
      const tf = new Map();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
      return tf;
    });
    const N = Math.max(1, docs.length);
    const vocab = new Set(df.keys());
    const vecs = docs.map((tf) => {
      const v = new Map();
      let n = 0;
      for (const [t, c] of tf) {
        const idf = Math.log((N + 1) / ((df.get(t) || 0) + 0.5));
        const w = (1 + Math.log(c)) * idf;
        v.set(t, w);
        n += w * w;
      }
      n = Math.sqrt(n) || 1;
      for (const [t, w] of v) v.set(t, w / n);
      return v;
    });
    this.lex = { vocab, vecs, df, N };
  }

  lexicalScore(text, i) {
    if (!this.lex) return 0;
    const toks = tokenize(text);
    if (!toks.length) return 0;
    const qv = new Map();
    for (const t of toks) {
      if (!this.lex.vocab.has(t)) continue;
      const idf = Math.log((this.lex.N + 1) / ((this.lex.df.get(t) || 0) + 0.5));
      qv.set(t, (qv.get(t) || 0) + (1 + Math.log(1 + toks.filter((x) => x === t).length)) * idf);
    }
    let n = 0;
    for (const w of qv.values()) n += w * w;
    n = Math.sqrt(n) || 1;
    let s = 0;
    const dv = this.lex.vecs[i];
    for (const [t, w] of qv) s += (w / n) * (dv.get(t) || 0);
    return s;
  }

  /** One optimisation step over a batch. Returns the batch loss. */
  trainBatch(pairs) {
    const cfg = this.cfg;
    const B = pairs.length;
    if (B === 0) return 0;
    zeroGrads(this.params);
    const qc = [], rc = [];
    for (const p of pairs) {
      qc.push(this.q.forward(featurize(p.input, cfg.dim)));
      rc.push(this.r.forward(featurize(p.output, cfg.dim)));
    }
    const S = new Float32Array(B * B);
    for (let i = 0; i < B; i++) {
      for (let j = 0; j < B; j++) S[i * B + j] = dot(qc[i].v, rc[j].v, cfg.emb) / cfg.temperature;
    }
    // softmax cross entropy, both directions, targets on the diagonal
    let loss = 0;
    const dS = new Float32Array(B * B);
    const tmp = new Float32Array(B);
    for (let i = 0; i < B; i++) {
      let mx = -Infinity;
      for (let j = 0; j < B; j++) if (S[i * B + j] > mx) mx = S[i * B + j];
      let sum = 0;
      for (let j = 0; j < B; j++) { tmp[j] = Math.exp(S[i * B + j] - mx); sum += tmp[j]; }
      loss += -Math.log(tmp[i] / sum + 1e-9);
      for (let j = 0; j < B; j++) dS[i * B + j] += (tmp[j] / sum - (i === j ? 1 : 0)) / B / cfg.temperature / 2;
    }
    for (let j = 0; j < B; j++) {
      let mx = -Infinity;
      for (let i = 0; i < B; i++) if (S[i * B + j] > mx) mx = S[i * B + j];
      let sum = 0;
      for (let i = 0; i < B; i++) { tmp[i] = Math.exp(S[i * B + j] - mx); sum += tmp[i]; }
      loss += -Math.log(tmp[j] / sum + 1e-9);
      for (let i = 0; i < B; i++) dS[i * B + j] += (tmp[i] / sum - (i === j ? 1 : 0)) / B / cfg.temperature / 2;
    }

    const dq = qc.map(() => new Float32Array(cfg.emb));
    const dr = rc.map(() => new Float32Array(cfg.emb));
    for (let i = 0; i < B; i++) {
      for (let j = 0; j < B; j++) {
        const g = dS[i * B + j];
        if (g === 0) continue;
        const qv = qc[i].v, rv = rc[j].v;
        for (let e = 0; e < cfg.emb; e++) {
          dq[i][e] += g * rv[e];
          dr[j][e] += g * qv[e];
        }
      }
    }
    for (let i = 0; i < B; i++) {
      this.q.backward(qc[i], dq[i]);
      this.r.backward(rc[i], dr[i]);
    }
    this.opt.step();
    this.step++;
    return loss / (2 * B);
  }

  /** Train for a number of passes over the data, yielding to the UI. */
  async train(onProgress, opts = {}) {
    const steps = opts.steps || this.cfg.steps;
    const B = Math.min(this.cfg.batch, Math.max(2, this.pairs.length));
    let order = [...Array(this.pairs.length).keys()];
    let cursor = 0;
    const hist = [];
    for (let s = 0; s < steps; s++) {
      const batch = [];
      for (let k = 0; k < B; k++) {
        if (cursor >= order.length) {
          // reshuffle, keeping every example in play
          for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
          }
          cursor = 0;
        }
        batch.push(this.pairs[order[cursor++]]);
      }
      const l = this.trainBatch(batch);
      if (!Number.isFinite(l)) break;
      hist.push(l);
      if (onProgress && (s % 8 === 0 || s === steps - 1)) {
        onProgress({ step: s + 1, steps, loss: l, history: hist });
        await new Promise((r) => setTimeout(r, 0));
      }
      if (s > 5 && !Number.isFinite(l)) break;
    }
    this.history = hist;
    this.reindex();
    return { finalLoss: hist.length ? hist[hist.length - 1] : 0, history: hist };
  }

  predict(text) {
    if (!this.pairs.length) return { text: null, score: 0, id: -1 };
    const qv = this.q.forward(featurize(text, this.cfg.dim)).v;
    const toks = tokenize(text).length;
    let best = -Infinity, bestId = -1;
    for (let i = 0; i < this.pairs.length; i++) {
      const neural = dot(qv, this.index.r[i], this.cfg.emb);
      const lex = this.lexicalScore(text, i);
      // blend: the network carries meaning, word overlap keeps it grounded
      const score = neural * 0.62 + lex * 0.38;
      if (score > best) { best = score; bestId = i; }
    }
    // very short inputs are dominated by noise in the lexical part
    const conf = toks <= 2 ? best * 0.9 : best;
    return { text: this.pairs[bestId].output, score: conf, id: bestId };
  }

  toJSON(meta = {}) {
    return {
      format: 'glassbox.chat/v1',
      kind: 'chat',
      meta,
      cfg: this.cfg,
      weights: {
        q: this.q.params.map((p) => f32ToB64(p.p)),
        r: this.r.params.map((p) => f32ToB64(p.p)),
      },
      pairs: this.pairs.map((p) => ({ input: p.input, output: p.output })),
      trained: { steps: this.step, history: this.history.slice(-200) },
    };
  }

  loadJSON(obj) {
    this.cfg = { ...DEFAULT_CFG, ...obj.cfg };
    const set = (enc, arrs) => enc.params.forEach((p, i) => { if (arrs[i]) p.p.set(b64ToF32(arrs[i])); });
    set(this.q, obj.weights.q);
    set(this.r, obj.weights.r);
    this.pairs = (obj.pairs || []).map((p) => ({ input: p.input, output: p.output }));
    this.step = (obj.trained && obj.trained.steps) || 0;
    this.history = (obj.trained && obj.trained.history) || [];
    this.reindex();
    return this;
  }
}
