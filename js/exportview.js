/* Export tab. */

import { h, icon, toast, download, fmtBytes } from './dom.js';
import * as model from './model.js';
import { buildBundle, modelJSON, safeName, modelCard } from './exporters.js';
import { openGuide } from './guide.js';

export function renderExport(rec, ctx) {
  const inst = model.getInstance(rec);
  const root = h('div', {});
  if (!inst || !rec.weights) {
    root.append(
      h('div', { class: 'panel glass' },
        h('h2', { style: { marginBottom: '8px' } }, 'Nothing to export yet'),
        h('p', { class: 'small muted', style: { marginBottom: '16px' } }, 'Train the model first, then come back. The export contains the trained weights.'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => ctx.go('teach') }, 'Go to Teach')
      )
    );
    return root;
  }

  const params = model.paramCount(inst);
  const bytes = model.approxWeightBytes(inst);
  const jsonSize = new Blob([modelJSON(inst, rec)]).size;

  const dl = h('button', { class: 'btn primary wide', type: 'button' }, icon('download'), ' Download model');
  const dlJson = h('button', { class: 'btn ghost wide', type: 'button' }, icon('download'), 'model.json only');
  const copyBtn = h('button', { class: 'btn ghost wide', type: 'button' }, icon('copy'), 'Copy JSON');

  dl.addEventListener('click', async () => {
    dl.disabled = true;
    dl.textContent = 'Packing…';
    try {
      const blob = await buildBundle(rec, inst);
      download(blob, `${safeName(rec.name)}.zip`);
      toast('Saved to your downloads');
    } catch (e) {
      toast('Could not build the download');
    } finally {
      dl.disabled = false;
      dl.innerHTML = '';
      dl.append(icon('download'), document.createTextNode(' Download model'));
    }
  });

  dlJson.addEventListener('click', () => {
    download(new Blob([modelJSON(inst, rec)], { type: 'application/json' }), `${safeName(rec.name)}.json`);
    toast('model.json saved');
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(modelJSON(inst, rec));
      toast('JSON copied');
    } catch (e) {
      toast('Copy not available — use the download');
    }
  });

  const row = (k, v) => h('div', { class: 'kv' }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v));

  root.append(
    h('div', { class: 'panel glass', style: { marginBottom: '14px' } },
      h('h2', { style: { marginBottom: '6px' } }, 'Take it with you'),
      h('p', { class: 'small muted', style: { marginBottom: '16px' } },
        'A zip with the weights, a model card, and a single page that runs the model offline. Keep it anywhere.'),
      dl,
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '10px' } },
        h('div', { style: { flex: '1' } }, dlJson),
        h('div', { style: { flex: '1' } }, copyBtn)
      )
    ),
    h('div', { class: 'panel quiet', style: { marginBottom: '14px' } },
      h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'In the box'),
      h('p', { class: 'small', style: { marginBottom: '10px' } },
        h('strong', {}, 'player.html '), '— double-click it and the model answers you. No server, no internet, no install.'),
      h('p', { class: 'small', style: { marginBottom: '10px' } },
        h('strong', {}, 'model.json '), '— architecture, weights and training data in one file.'),
      h('p', { class: 'small' }, h('strong', {}, 'README.md '), '— a model card: what it is, what it learned, what it cannot do.')
    ),
    h('div', { class: 'panel quiet' },
      h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'This model'),
      row('Type', rec.kind === 'chat' ? 'Dual encoder' : 'Character language model'),
      row('Parameters', params.toLocaleString()),
      row('Weights', fmtBytes(bytes)),
      row('model.json', fmtBytes(jsonSize)),
      row('Training steps', (inst.step || 0).toLocaleString()),
      rec.kind === 'chat'
        ? row('Examples', (inst.pairs || []).length)
        : row('Training text', (rec.corpus || '').length.toLocaleString() + ' chars')
    ),
    h('div', { style: { marginTop: '14px', display: 'flex', justifyContent: 'center' } },
      h('button', { class: 'btn quietbtn sm', type: 'button', onclick: () => openGuide('files') }, 'What exactly is in the file?')
    )
  );
  return root;
}
