/* Turning a model into files you own. */

import { makeZip } from './zip.js';

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function safeName(s) {
  return (s || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'model';
}

export function modelJSON(inst, rec) {
  const meta = { name: rec.name, note: rec.note, created: rec.created, app: 'Loom' };
  if (rec.kind === 'text') meta.corpus = rec.corpus || '';
  return JSON.stringify(inst.toJSON(meta), null, 2);
}

function architecture(rec, inst) {
  if (rec.kind === 'chat') {
    const c = inst.cfg;
    return [
      `- Type: dual encoder (twin neural networks trained with a contrastive objective)`,
      `- Feature space: ${c.dim} hashed dimensions (unigrams, word bigrams, character trigrams)`,
      `- Hidden layer: ${c.hidden} units, tanh`,
      `- Embedding: ${c.emb} dimensions, L2 normalised`,
      `- Optimiser: Adam, learning rate ${c.lr}`,
      `- Training steps taken: ${inst.step}`,
    ].join('\n');
  }
  const c = inst.cfg;
  return [
    `- Type: character-level neural language model`,
    `- Context window: ${c.ctx} characters`,
    `- Embedding: ${c.emb} dimensions per character`,
    `- Hidden layer: ${c.hidden} units, tanh`,
    `- Output: softmax over ${inst.V} characters`,
    `- Optimiser: Adam, learning rate ${c.lr}`,
    `- Training steps taken: ${inst.step}`,
  ].join('\n');
}

export function modelCard(rec, inst) {
  const params = inst.params.reduce((a, p) => a + p.p.length, 0);
  const size = (params * 4 / 1024).toFixed(0);
  const lines = [];
  lines.push(`# ${rec.name}`);
  if (rec.note) lines.push(`\n${rec.note}`);
  lines.push(`\nA small ${rec.kind === 'chat' ? 'conversational' : 'text'} model, trained on an iPad in the browser.`);
  lines.push(`\n## What it is\n`);
  lines.push(architecture(rec, inst));
  lines.push(`\nTotal parameters: ${params.toLocaleString()} (~${size} KB as float32).`);
  lines.push(`\n## What it learned from\n`);
  if (rec.kind === 'chat') {
    const n = (inst.pairs || []).length;
    lines.push(`${n} example pairs. Each pair maps something you might say to something it should say back.`);
    lines.push(`\nThe model does not store your sentences as a lookup table. It learns a vector for the *meaning* of what you type and a vector for each answer, then returns the answer whose vector is nearest. That is why it can handle phrasing that was never in the training data.`);
  } else {
    lines.push(`${(rec.corpus || '').length.toLocaleString()} characters of your text, used as a training corpus.`);
    lines.push(`\nThe model learns the probability of each character given the previous ${inst.cfg.ctx}. Longer, more varied corpora produce more flexible text; short corpora are memorised almost exactly.`);
  }
  lines.push(`\n## Files\n`);
  lines.push(`- \`model.json\` — architecture, configuration, weights (base64 float32) and training data.`);
  lines.push(`- \`player.html\` — a single self-contained page. Double-click it, no server, no internet.`);
  lines.push(`\n## Using it elsewhere\n`);
  lines.push('The weights are plain float32 numbers. To load them in your own code, decode each base64 string with `atob` into a `Float32Array`, then follow the forward pass described above. The inference code inside `player.html` is short and readable — copy it.');
  lines.push(`\n## Limits\n`);
  lines.push(`- This is a very small model. It is good at the kind of thing you taught it and unreliable outside that.`);
  lines.push(`- It has no world knowledge unless your training data contained it.`);
  lines.push(`- Answers are drawn from your examples, so anything you would not write, it will not write either.`);
  lines.push(`\n## Licence\n`);
  lines.push(`The weights and training data are yours. No pretrained weights from anyone else are included.`);
  return lines.join('\n');
}

export async function buildBundle(rec, inst) {
  const title = rec.name || 'Model';
  const files = [];
  files.push({ path: 'model.json', data: modelJSON(inst, rec) });
  files.push({ path: 'README.md', data: modelCard(rec, inst) });

  try {
    const res = await fetch('./standalone/player.html', { cache: 'force-cache' });
    if (res.ok) {
      let html = await res.text();
      const subtitle =
        (rec.kind === 'chat' ? 'Chat model' : 'Text model') +
        ' · ' +
        (rec.kind === 'chat' ? `${(inst.pairs || []).length} examples` : `${(rec.corpus || '').length.toLocaleString()} characters`) +
        ' · trained on your device';
      const meta = { name: rec.name, note: rec.note, created: rec.created, app: 'Loom' };
      if (rec.kind === 'text') meta.corpus = rec.corpus || '';
      const payload = JSON.stringify(inst.toJSON(meta)).replace(/</g, '\\u003c');
      html = html
        .split('__TITLE__').join(esc(title))
        .split('__SUBTITLE__').join(esc(subtitle))
        .split('__MODEL__').join(payload);
      files.push({ path: 'player.html', data: html });
    }
  } catch (e) {
    console.warn('player template unavailable', e);
  }

  return makeZip(files);
}
