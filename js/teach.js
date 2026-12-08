/* The Teach tab. This is where the model actually comes from. */

import { h, icon, toast, sheet } from './dom.js';
import * as model from './model.js';
import { CHAT_STARTER, TEXT_STARTER } from './examples.js';
import { openGuide } from './guide.js';

function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 220) + 'px';
}

export function drawSpark(canvas, history) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 300;
  const hh = 52;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hh * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, hh);
  if (!history || history.length < 2) return;
  const vals = history.length > 400 ? history.filter((_, i) => i % Math.ceil(history.length / 400) === 0) : history;
  const lg = (v) => Math.log(1 + Math.max(v, 0));
  const vals2 = vals.map(lg);
  const max = Math.max(...vals2);
  const min = Math.min(...vals2);
  const span = max - min || 1;
  const x = (i) => (i / (vals2.length - 1)) * w;
  const y = (v) => hh - 5 - ((lg(v) - min) / span) * (hh - 12);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2f6f6b';

  c.beginPath();
  c.moveTo(x(0), y(vals[0]));
  for (let i = 1; i < vals.length; i++) c.lineTo(x(i), y(vals[i]));
  const grad = c.createLinearGradient(0, 0, 0, hh);
  grad.addColorStop(0, accent + '33');
  grad.addColorStop(1, accent + '00');
  c.lineTo(w, hh);
  c.lineTo(0, hh);
  c.closePath();
  c.fillStyle = grad;
  c.fill();

  c.beginPath();
  c.moveTo(x(0), y(vals[0]));
  for (let i = 1; i < vals.length; i++) c.lineTo(x(i), y(vals[i]));
  c.strokeStyle = accent;
  c.lineWidth = 1.6;
  c.lineJoin = 'round';
  c.stroke();
}

function effortPicker(current, onChange, kind) {
  const opts = kind === 'text'
    ? [
      { id: 'quick', label: 'Quick', steps: 600 },
      { id: 'standard', label: 'Standard', steps: 1600 },
      { id: 'thorough', label: 'Thorough', steps: 2600 },
    ]
    : [
      { id: 'quick', label: 'Quick', steps: 300 },
      { id: 'standard', label: 'Standard', steps: 900 },
      { id: 'thorough', label: 'Thorough', steps: 2400 },
    ];
  const seg = h('div', { class: 'seg', role: 'tablist', style: { marginBottom: '12px' } });
  let chosen = opts.find((o) => o.id === current) || opts[1];
  for (const o of opts) {
    const b = h('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(o.id === chosen.id),
      onclick: () => {
        chosen = o;
        [...seg.children].forEach((c) => c.setAttribute('aria-selected', String(c === b)));
        onChange(chosen);
      },
    }, o.label);
    seg.append(b);
  }
  return { el: seg, get: () => chosen };
}

function trainerPanel(rec, ctx) {
  const steps = rec.kind === 'chat' ? 900 : 1600;
  let effort = { id: 'standard', steps: rec.kind === 'text' ? 1600 : 900 };
  const picker = effortPicker(effort.id, (o) => { effort = o; }, rec.kind);

  const meterFill = h('i', {});
  const statusLine = h('div', { class: 'tiny muted', style: { marginTop: '8px' } }, 'Not trained yet.');
  const canvas = h('canvas', { class: 'spark', style: { display: 'none', marginTop: '12px' } });
  const trainBtn = h('button', { class: 'btn primary wide', type: 'button' }, icon('play'), 'Train');
  const trainWrap = h('div', { style: { marginTop: '14px' } });
  let busy = false;

  const updateStatus = () => {
    const t = rec.trained || {};
    if (!rec.weights) {
      statusLine.textContent = 'Not trained yet.';
    } else {
      statusLine.textContent = `Trained ${t.steps ? t.steps.toLocaleString() + ' steps' : ''}${t.at ? ' · ' + new Date(t.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}`;
    }
    trainBtn.innerHTML = '';
    trainBtn.append(icon('play'), document.createTextNode(rec.weights ? ' Train again' : ' Train'));
  };

  trainBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    trainBtn.disabled = true;
    trainBtn.textContent = 'Training…';
    meterFill.style.width = '0%';
    canvas.style.display = 'block';
    statusLine.textContent = 'Starting…';
    const t0 = performance.now();
    try {
      const onProgress = (p) => {
        const pct = Math.round(((p.step || 0) / (p.steps || 1)) * 100);
        meterFill.style.width = pct + '%';
        const loss = p.smooth != null ? p.smooth : p.loss;
        statusLine.textContent = `${pct}% · loss ${loss.toFixed(3)}`;
        drawSpark(canvas, p.history || []);
      };
      if (rec.kind === 'chat') {
        const valid = rec.pairs.filter((p) => p.input.trim() && p.output.trim()).length;
        if (valid < 2) throw new Error('Add at least two good example pairs first.');
        await model.trainChat(rec, { steps: effort.steps }, onProgress);
      } else {
        await model.trainText(rec, { steps: effort.steps }, onProgress);
      }
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      meterFill.style.width = '100%';
      toast(`Trained in ${secs}s`);
      updateStatus();
      if (ctx.onTrained) ctx.onTrained();
    } catch (e) {
      toast(e.message || 'Training failed');
      statusLine.textContent = 'Training failed.';
    } finally {
      busy = false;
      trainBtn.disabled = false;
      updateStatus();
      if (rec.weights && ctx.refreshChatState) ctx.refreshChatState();
    }
  });

  updateStatus();
  const paint = () => {
    if (!rec.history || !rec.history.length) return;
    canvas.style.display = 'block';
    drawSpark(canvas, rec.history);
  };
  if (rec.history && rec.history.length) requestAnimationFrame(paint);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => paint());
    ro.observe(canvas);
  }

  trainWrap.append(
    h('div', { class: 'meter' }, meterFill),
    statusLine,
    canvas
  );

  return h(
    'div',
    { class: 'panel glass stack' },
    h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'Training'),
    h('p', { class: 'small muted', style: { marginBottom: '12px' } }, 'Effort controls how many times the model revises itself. More effort, better recall — and a longer wait.'),
    picker.el,
    trainBtn,
    trainWrap
  );
}

function chatTeach(rec, ctx) {
  const root = h('div', {});
  const list = h('div', {});
  const countEl = h('span', { class: 'tag' }, '');
  const saveLater = (() => {
    let t = null;
    return () => {
      clearTimeout(t);
      t = setTimeout(() => { model.persist(rec).catch(() => {}); }, 500);
    };
  })();

  const updateCount = () => {
    const n = rec.pairs.filter((p) => p.input.trim() && p.output.trim()).length;
    countEl.textContent = n === 1 ? '1 example' : `${n} examples`;
  };

  const makeRow = (p) => {
    const inp = h('textarea', {
      rows: 1,
      placeholder: 'Something you might say',
      value: p.input,
      oninput: (e) => { p.input = e.target.value; autoGrow(e.target); saveLater(); updateCount(); },
    });
    const out = h('textarea', {
      rows: 1,
      placeholder: 'How it should answer',
      value: p.output,
      oninput: (e) => { p.output = e.target.value; autoGrow(e.target); saveLater(); updateCount(); },
    });
    requestAnimationFrame(() => { autoGrow(inp); autoGrow(out); });

    const del = h('button', {
      class: 'del', type: 'button', 'aria-label': 'Delete example',
      onclick: () => {
        rec.pairs = rec.pairs.filter((x) => x !== p);
        row.remove();
        updateCount();
        saveLater();
      },
    }, icon('trash'));

    const row = h('div', { class: 'pair' },
      h('div', { class: 'row' },
        h('div', { class: 'col' },
          h('div', { class: 'lab' }, 'You say'),
          inp,
          h('div', { class: 'divider' }),
          h('div', { class: 'lab' }, 'It should say'),
          out
        ),
        del
      )
    );
    return row;
  };

  const addBtn = h('button', {
    class: 'btn ghost wide', type: 'button',
    onclick: () => {
      const p = { id: 'p' + Math.random().toString(36).slice(2, 8), input: '', output: '' };
      rec.pairs.push(p);
      const row = makeRow(p);
      list.append(row);
      countEl.textContent = `${rec.pairs.length} examples`;
      saveLater();
      row.querySelector('textarea').focus();
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
  }, icon('plus'), 'Add example');

  if (!rec.pairs.length) {
    root.append(
      h('div', { class: 'panel glass', style: { marginBottom: '14px' } },
        h('h2', { style: { marginBottom: '8px' } }, 'Nothing taught yet'),
        h('p', { class: 'small muted', style: { marginBottom: '14px' } }, 'A model learns from pairs: what someone says, and what you want it to say back. Ten good pairs is a real start.'),
        h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
          h('button', {
            class: 'btn primary', type: 'button',
            onclick: async () => {
              const base = (rec.pairs[rec.pairs.length - 1] && rec.pairs[rec.pairs.length - 1].id) || 0;
              CHAT_STARTER.forEach(([q, a], i) => rec.pairs.push({ id: 's' + i + '_' + Math.random().toString(36).slice(2, 6), input: q, output: a }));
              await model.persist(rec);
              ctx.rerender();
            },
          }, 'Fill with a starter set'),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => openGuide('teach') }, 'Read the guide')
        )
      ),
      trainerPanel(rec, ctx)
    );
    return root;
  }

  rec.pairs.forEach((p) => {
    if (!p.id) p.id = 'p' + Math.random().toString(36).slice(2, 8);
    list.append(makeRow(p));
  });

  updateCount();

  const tip = h('div', { class: 'quiet', style: { padding: '14px', marginTop: '14px' } },
    h('div', { class: 'small' },
      h('strong', {}, 'What makes teaching work: '),
      'short questions, several ways of asking the same thing, answers in a consistent voice, and no contradictions. '
    ),
    h('button', { class: 'btn quietbtn sm', type: 'button', style: { paddingLeft: 0, marginTop: '2px' }, onclick: () => openGuide('teach') }, 'More on teaching →')
  );

  root.append(
    h('div', { class: 'panel glass stack' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' } },
        h('h2', { style: { flex: 1 } }, 'Examples'),
        countEl
      ),
      h('p', { class: 'small muted', style: { marginBottom: '4px' } }, 'Write it the way you would actually type it. Copy the same idea in a few different phrasings — that is what teaches the model to generalise.')
    ),
    trainerPanel(rec, ctx),
    h('div', { class: 'section-label', style: { margin: '20px 0 10px 4px' } }, 'Your examples'),
    list,
    h('div', { style: { marginTop: '10px' } }, addBtn),
    tip
  );
  return root;
}

function textTeach(rec, ctx) {
  const root = h('div', {});
  const countEl = h('div', { class: 'tiny muted', style: { marginTop: '6px', textAlign: 'right' } }, '');
  const ta = h('textarea', {
    placeholder: 'Paste the writing you want it to learn from. A few paragraphs minimum; a whole book is fine too.',
    style: { minHeight: '220px', fontSize: '0.95rem', lineHeight: '1.5' },
    value: rec.corpus || '',
  });
  const update = () => {
    const n = ta.value.length;
    const w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
    countEl.textContent = `${n.toLocaleString()} characters · ~${w.toLocaleString()} words`;
    rec.corpus = ta.value;
    clearTimeout(ta._t);
    ta._t = setTimeout(() => model.persist(rec).catch(() => {}), 600);
  };
  ta.addEventListener('input', update);
  update();

  const tail = h('div', { class: 'panel glass', style: { marginBottom: '14px' } });
  const trainBtnRow = h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
    h('button', {
      class: 'btn ghost', type: 'button',
      onclick: () => { ta.value = TEXT_STARTER; ta.dispatchEvent(new Event('input')); },
    }, 'Load a sample'),
    h('button', {
      class: 'btn ghost', type: 'button',
      onclick: async () => { ta.value = ''; ta.dispatchEvent(new Event('input')); await model.persist(rec); toast('Cleared'); },
    }, 'Clear')
  );

  tail.append(
    h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'Training text'),
    ta,
    countEl,
    h('div', { style: { marginTop: '12px' } }, trainBtnRow)
  );

  root.append(
    h('div', { class: 'panel glass', style: { marginBottom: '14px' } },
      h('h2', { style: { marginBottom: '6px' } }, 'Writing'),
      h('p', { class: 'small muted' }, 'This kind of model learns the shape of prose: rhythm, word length, punctuation, the way sentences turn. It continues whatever you start. Short texts get memorised; long ones get absorbed.'),
      h('button', { class: 'btn quietbtn sm', type: 'button', style: { paddingLeft: 0, marginTop: '6px' }, onclick: () => openGuide('text') }, 'How to get good output →')
    ),
    tail,
    trainerPanel(rec, ctx)
  );
  return root;
}

export function renderTeach(rec, ctx) {
  return rec.kind === 'chat' ? chatTeach(rec, ctx) : textTeach(rec, ctx);
}
