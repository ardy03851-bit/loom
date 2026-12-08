/* Model records: create, load into memory, train, persist. */

import { ChatModel } from '../engine/chat.js';
import { CharLM, buildVocab, encode } from '../engine/lm.js';
import * as store from './store.js';

const cache = new Map();

export function blank(kind) {
  const now = Date.now();
  return {
    id: store.newId(),
    kind,
    name: '',
    note: '',
    created: now,
    updated: now,
    pairs: [],
    corpus: '',
    cfg: {},
    weights: null,
    trained: { steps: 0, loss: 0, at: 0, examples: 0 },
  };
}

export function defaultName(kind, count) {
  const n = count + 1;
  return kind === 'chat' ? `Chat model ${n}` : `Text model ${n}`;
}

export function getInstance(rec) {
  return cache.get(rec.id) || null;
}

export function setInstance(rec, inst) {
  cache.set(rec.id, inst);
  return inst;
}

export function dropInstance(id) {
  cache.delete(id);
}

/** Build (or rebuild) the live model object from the record. */
export function build(rec) {
  if (rec.kind === 'chat') {
    const m = new ChatModel(rec.cfg || {});
    if (rec.weights) {
      try {
        m.loadJSON(JSON.parse(rec.weights));
      } catch (e) {
        console.warn('weights unreadable, starting fresh', e);
      }
    }
    m.setPairs(rec.pairs.filter((p) => p.input.trim() && p.output.trim()));
    return m;
  }
  const corpus = rec.corpus || '';
  if (rec.weights) {
    try {
      return CharLM.fromJSON(JSON.parse(rec.weights));
    } catch (e) {
      console.warn('weights unreadable, starting fresh', e);
    }
  }
  const chars = buildVocab(corpus || ' ');
  const m = new CharLM({ V: chars.length || 2, chars: chars.length ? chars : [' ', '\n'] });
  return m;
}

export async function load(rec) {
  let inst = cache.get(rec.id);
  if (!inst) inst = setInstance(rec, build(rec));
  return inst;
}

export function paramCount(inst) {
  let n = 0;
  for (const p of inst.params) n += p.p.length;
  return n;
}

export function approxWeightBytes(inst) {
  let n = 0;
  for (const p of inst.params) n += p.p.length;
  return n * 4;
}

export async function trainChat(rec, opts, onProgress) {
  const inst = await load(rec);
  inst.setPairs(rec.pairs.filter((p) => p.input.trim() && p.output.trim()));
  if (opts && opts.reset) {
    const fresh = new ChatModel(rec.cfg || {});
    fresh.setPairs(inst.pairs);
    setInstance(rec, fresh);
    return finishChat(rec, fresh, await fresh.train(onProgress, opts));
  }
  const res = await inst.train(onProgress, opts);
  return finishChat(rec, inst, res);
}

async function finishChat(rec, inst, res) {
  rec.weights = JSON.stringify(inst.toJSON({ name: rec.name, note: rec.note }));
  rec.history = (res.history || []).slice(-200);
  rec.trained = {
    steps: inst.step,
    loss: res.finalLoss,
    at: Date.now(),
    examples: rec.pairs.filter((p) => p.input.trim() && p.output.trim()).length,
    corpusLen: null,
  };
  rec.updated = Date.now();
  await store.saveModel(rec);
  return res;
}

export async function trainText(rec, opts, onProgress) {
  const corpus = rec.corpus || '';
  if (corpus.trim().length < 40) throw new Error('Add a bit more text — at least a paragraph.');
  let inst = cache.get(rec.id);
  const chars = buildVocab(corpus);
  if (!inst || !inst.chars || inst.chars.length !== chars.length || inst.cfg.ctx !== (rec.cfg && rec.cfg.ctx ? rec.cfg.ctx : inst.cfg.ctx)) {
    inst = new CharLM({ ...(rec.cfg || {}), V: chars.length, chars });
    setInstance(rec, inst);
  }
  const ids = encode(corpus, chars);
  const res = await inst.train(ids, onProgress, opts);
  rec.weights = JSON.stringify(inst.toJSON({ name: rec.name, note: rec.note, corpus }));
  rec.history = (res.history || []).slice(-200);
  rec.trained = {
    steps: inst.step,
    loss: res.finalLoss,
    at: Date.now(),
    examples: 0,
    corpusLen: corpus.length,
  };
  rec.updated = Date.now();
  await store.saveModel(rec);
  return res;
}

export function isTrained(rec) {
  return !!rec.weights;
}

export function needsRetrain(rec) {
  if (!rec.weights) return true;
  if (rec.kind === 'text') return rec.trained.corpusLen !== (rec.corpus || '').length;
  const live = rec.pairs.filter((p) => p.input.trim() && p.output.trim()).length;
  return rec.trained.examples !== live;
}

export async function persist(rec) {
  rec.updated = Date.now();
  await store.saveModel(rec);
  return rec;
}
