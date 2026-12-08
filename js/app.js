import { h, icon, toast, sheet, confirmSheet, timeAgo } from './dom.js';
import * as store from './store.js';
import * as model from './model.js';
import { DEFAULT_SETTINGS, applyTheme } from './theme.js';
import { renderTeach } from './teach.js';
import { renderChat } from './chat.js';
import { renderStyle } from './style.js';
import { renderExport } from './exportview.js';
import { openGuide } from './guide.js';
import { CHAT_STARTER, TEXT_STARTER } from './examples.js';

const appEl = document.getElementById('app');
const app = {
  settings: { ...DEFAULT_SETTINGS },
  models: [],
  route: { view: 'home' },
};

/* ---------------- settings ---------------- */
let saveSettingsTimer = null;
function setSettings(patch) {
  app.settings = { ...app.settings, ...patch };
  applyTheme(app.settings);
  document.documentElement.dataset.motion = app.settings.motion ? '' : 'off';
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(() => store.saveSettings(app.settings).catch(() => {}), 350);
}

/* ---------------- routing ---------------- */
function parseHash() {
  const hash = location.hash || '';
  const m = hash.match(/^#m\/([\w-]+)(?:\/(\w+))?/);
  if (m) {
    const rec = app.models.find((r) => r.id === m[1]);
    if (rec) return { view: 'model', id: rec.id, tab: m[2] || 'teach' };
  }
  return { view: 'home' };
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

/* ---------------- home ---------------- */
function countLabel(rec) {
  if (rec.kind === 'chat') {
    const n = rec.pairs.filter((p) => p.input.trim() && p.output.trim()).length;
    return n === 1 ? '1 example' : `${n} examples`;
  }
  const n = (rec.corpus || '').trim().length;
  return n ? `${n.toLocaleString()} characters` : 'no text yet';
}

function renderHome() {
  const grid = h('div', { class: 'grid' });

  for (const rec of app.models) {
    const trained = !!rec.weights;
    const card = h('button', {
      class: 'card', type: 'button',
      onclick: () => go(`#m/${rec.id}/${trained ? 'chat' : 'teach'}`),
    },
      h('div', { class: 'arrow' }, icon('chev')),
      h('div', { class: 'name' }, rec.name),
      h('div', { class: 'meta' }, `${rec.kind === 'chat' ? 'Chat' : 'Text'} · ${countLabel(rec)}`),
      h('div', { class: 'tags' },
        h('span', { class: 'tag' + (trained ? ' on' : '') }, trained ? 'trained' : 'not trained'),
        trained && rec.trained && rec.trained.steps
          ? h('span', { class: 'tag' }, `${rec.trained.steps.toLocaleString()} steps`)
          : null,
        trained && rec.trained && rec.trained.at ? h('span', { class: 'tag' }, timeAgo(rec.trained.at)) : null
      )
    );
    grid.append(card);
  }

  grid.append(
    h('button', { class: 'newcard', type: 'button', onclick: openNewModel },
      h('span', { class: 'plus' }, icon('plus')),
      h('span', {}, 'New model')
    )
  );

  const head = h('div', { class: 'home-head' },
    h('div', { class: 'mark' }, icon('mark')),
    h('h1', {}, app.models.length ? 'Your models' : 'Make a model that sounds like you'),
    h('p', {},
      app.models.length
        ? 'Pick one up where you left off, or start another.'
        : 'Teach it with examples you write. It trains here, on this iPad, and answers in its own chat.')
  );

  const top = h('div', { class: 'toprow' },
    h('span', { class: 'spacer' }),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Teaching guide', onclick: () => openGuide('teach') }, icon('book')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Appearance', onclick: openSettings }, icon('style'))
  );

  const view = h('div', { class: 'view' },
    h('div', { class: 'wrap' },
      top,
      head,
      grid,
      h('div', { class: 'center', style: { marginTop: '26px' } },
        h('p', { class: 'tiny muted' }, 'Models and training stay on this device. Nothing is uploaded.'),
        h('div', { style: { display: 'flex', gap: '14px', justifyContent: 'center', marginTop: '10px', flexWrap: 'wrap' } },
          h('button', { class: 'btn quietbtn sm', type: 'button', onclick: importModel }, 'Import model.json'),
          h('button', { class: 'btn quietbtn sm', type: 'button', onclick: () => openGuide('files') }, 'How exporting works')
        )
      )
    )
  );

  appEl.innerHTML = '';
  appEl.append(view);
  document.title = 'Loom';
}

/* ---------------- new model ---------------- */
function openNewModel() {
  sheet({
    title: 'New model',
    build: (root, close) => {
      let kind = 'chat';
      let useStarter = true;

      const starterBtn = h('button', {
        class: 'btn ghost sm', type: 'button',
        onclick: () => {
          useStarter = !useStarter;
          starterBtn.textContent = useStarter ? 'On' : 'Off';
        },
      }, 'On');

      const optChat = h('button', {
        class: 'card', type: 'button', style: { textAlign: 'left' },
        'aria-selected': 'true',
        onclick: () => { kind = 'chat'; pick(); },
      },
        h('div', { class: 'name' }, 'Chat model'),
        h('div', { class: 'meta', style: { marginTop: '6px', lineHeight: '1.4' } },
          'Learns to answer. You write question-and-answer pairs, it finds the meaning and replies in your voice.')
      );

      const optText = h('button', {
        class: 'card', type: 'button', style: { textAlign: 'left' },
        onclick: () => { kind = 'text'; pick(); },
      },
        h('div', { class: 'name' }, 'Text model'),
        h('div', { class: 'meta', style: { marginTop: '6px', lineHeight: '1.4' } },
          'Learns a writing style. Give it prose and it continues in the same rhythm.')
      );

      function pick() {
        optChat.style.borderColor = kind === 'chat' ? 'rgb(var(--accent-rgb) / 0.6)' : '';
        optText.style.borderColor = kind === 'text' ? 'rgb(var(--accent-rgb) / 0.6)' : '';
        optChat.style.background = kind === 'chat' ? 'rgb(var(--accent-rgb) / 0.08)' : '';
        optText.style.background = kind === 'text' ? 'rgb(var(--accent-rgb) / 0.08)' : '';
      }
      pick();

      const nameInput = h('input', { type: 'text', placeholder: 'Name it something', maxlength: '40' });

      const create = h('button', {
        class: 'btn primary wide', type: 'button',
        onclick: async () => {
          const rec = model.blank(kind);
          const same = app.models.filter((r) => r.kind === kind).length;
          rec.name = nameInput.value.trim() || model.defaultName(kind, same);
          if (useStarter) {
            if (kind === 'chat') {
              rec.pairs = CHAT_STARTER.map(([q, a], i) => ({ id: 's' + i, input: q, output: a }));
            } else {
              rec.corpus = TEXT_STARTER;
            }
          }
          await model.persist(rec);
          app.models.push(rec);
          close();
          go(`#m/${rec.id}/teach`);
        },
      }, 'Create');

      root.append(
        h('div', { class: 'stack', style: { marginBottom: '18px' } }, optChat, optText),
        h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'Name'),
        nameInput,
        h('div', { class: 'srow' },
          h('span', { class: 'lab' }, 'Start with example material'),
          starterBtn
        ),
        h('div', { style: { marginTop: '18px' } }, create),
        h('p', { class: 'tiny muted center', style: { marginTop: '12px' } }, 'You can change or delete all of it afterwards.')
      );
      setTimeout(() => nameInput.focus(), 350);
    },
  });
}

/* ---------------- import ---------------- */
function importModel() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  document.body.append(input);
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      if (!obj.format || !obj.kind || !obj.weights) throw new Error('Not a model file');
      const rec = model.blank(obj.kind);
      rec.name = (obj.meta && obj.meta.name) || file.name.replace(/\.json$/i, '');
      rec.note = (obj.meta && obj.meta.note) || '';
      rec.weights = text;
      rec.pairs = (obj.pairs || []).map((p, i) => ({ id: 'i' + i, input: p.input, output: p.output }));
      rec.corpus = (obj.kind === 'text' && obj.meta && obj.meta.corpus) || '';
      rec.trained = {
        steps: (obj.trained && obj.trained.steps) || 0,
        loss: 0,
        at: Date.now(),
        examples: rec.pairs.length,
        corpusLen: null,
      };
      if (obj.kind === 'text') rec.trained.corpusLen = rec.corpus.length;
      await model.persist(rec);
      app.models.push(rec);
      toast('Model imported');
      go(`#m/${rec.id}/${obj.kind === 'chat' ? 'chat' : 'export'}`);
      render();
    } catch (e) {
      toast('That file could not be read as a model');
    } finally {
      input.remove();
    }
  });
  input.click();
}

/* ---------------- settings sheet ---------------- */
function openSettings() {
  sheet({
    title: 'Appearance',
    build: (root) => {
      // lazy import to keep things simple
      import('./style.js').then(({ appearancePanel }) => {
        root.append(appearancePanel(app.settings, setSettings));
        root.append(
          h('div', { class: 'divider' }),
          h('p', { class: 'tiny muted' },
            'Loom runs entirely in the browser. Your models live in this device’s storage — export them to keep a copy.')
        );
      });
    },
  });
}

/* ---------------- model screen ---------------- */
function modelMenu(rec) {
  sheet({
    title: rec.name,
    build: (root, close) => {
      const action = (label, fn, danger) => h('button', {
        class: 'btn' + (danger ? '' : ' ghost'),
        type: 'button',
        style: { width: '100%', justifyContent: 'flex-start', marginBottom: '8px', background: danger ? '#a4443a' : '', color: danger ? '#fff' : '' },
        onclick: async () => { close(); await fn(); },
      }, label);

      const nameInput = h('input', { type: 'text', value: rec.name, maxlength: '40' });

      root.append(
        h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'Name'),
        nameInput,
        h('div', { style: { margin: '14px 0 18px' } },
          h('button', {
            class: 'btn primary wide', type: 'button',
            onclick: async () => {
              const v = nameInput.value.trim();
              if (v) { rec.name = v; await model.persist(rec); }
              close();
              render();
            },
          }, 'Save name')
        ),
        action('Duplicate model', async () => {
          const copy = JSON.parse(JSON.stringify(rec));
          copy.id = store.newId();
          copy.name = rec.name + ' copy';
          copy.created = Date.now();
          await model.persist(copy);
          app.models.push(copy);
          toast('Duplicated');
          render();
        }),
        action('Teaching guide', async () => openGuide(rec.kind === 'chat' ? 'teach' : 'text')),
        action('Delete model', async () => {
          const ok = await confirmSheet('Delete this model?', 'The weights, examples and chat history on this device will be removed. Anything you exported stays in your files.', 'Delete');
          if (!ok) return;
          await store.removeModel(rec.id);
          model.dropInstance(rec.id);
          app.models = app.models.filter((r) => r.id !== rec.id);
          go('#');
          render();
        }, true)
      );
    },
  });
}

async function renderModel(route) {
  const rec = app.models.find((r) => r.id === route.id);
  if (!rec) { go('#'); return; }
  await model.load(rec);

  const tab = ['teach', 'chat', 'style', 'export'].includes(route.tab) ? route.tab : 'teach';
  const ctx = {
    rec,
    settings: app.settings,
    setSettings,
    go: (t) => go(`#m/${rec.id}/${t}`),
    rerender: () => render(),
  };

  let content;
  if (tab === 'teach') content = renderTeach(rec, ctx);
  else if (tab === 'chat') content = renderChat(rec, ctx);
  else if (tab === 'style') content = renderStyle(rec, ctx);
  else content = renderExport(rec, ctx);

  const nameBtn = h('button', {
    class: 'model-name', type: 'button',
    onclick: () => modelMenu(rec),
  }, rec.name);

  const top = h('div', { class: 'model-top' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Back', onclick: () => go('#') }, icon('back')),
    nameBtn,
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Model options', onclick: () => modelMenu(rec) }, icon('more'))
  );

  const sub = h('div', { class: 'tiny muted center', style: { padding: '2px 0 12px' } },
    `${rec.kind === 'chat' ? 'Chat model' : 'Text model'} · ${countLabel(rec)}${rec.weights ? ' · ' + (rec.trained.steps || 0).toLocaleString() + ' steps' : ''}`);

  const wrap = h('div', { class: 'wrap' }, top, tab === 'chat' ? null : sub, content);
  const view = h('div', { class: 'view' + (tab === 'chat' ? ' chatmode' : '') }, wrap);

  const tabs = [
    { id: 'teach', label: 'Teach', icon: 'teach' },
    { id: 'chat', label: rec.kind === 'chat' ? 'Chat' : 'Write', icon: 'chat' },
    { id: 'style', label: 'Style', icon: 'style' },
    { id: 'export', label: 'Export', icon: 'download' },
  ];
  const bar = h('div', { class: 'tabbar' },
    ...tabs.map((t) => h('button', {
      type: 'button',
      'aria-selected': String(t.id === tab),
      onclick: () => go(`#m/${rec.id}/${t.id}`),
    }, icon(t.icon), h('span', {}, t.label)))
  );

  appEl.innerHTML = '';
  appEl.append(view, bar);
  document.title = rec.name;
}

/* ---------------- boot ---------------- */
async function render() {
  app.route = parseHash();
  if (app.route.view === 'home') renderHome();
  else await renderModel(app.route);
}

async function boot() {
  try {
    const saved = await store.loadSettings();
    if (saved) app.settings = { ...DEFAULT_SETTINGS, ...saved };
  } catch (e) { /* defaults are fine */ }
  applyTheme(app.settings);
  document.documentElement.dataset.motion = app.settings.motion ? '' : 'off';
  try {
    app.models = await store.loadModels();
  } catch (e) {
    app.models = [];
  }
  await render();
  window.addEventListener('hashchange', render);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
