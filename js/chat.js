/* Chat and generate. Answers come from the trained network in this tab. */

import { h, icon, toast } from './dom.js';
import * as model from './model.js';

function bubble(m, cls) {
  const el = h('div', { class: 'bubble ' + (cls || (m.role === 'me' ? 'me' : 'bot')) }, m.text);
  if (m.role === 'bot' && m.score != null) {
    el.append(h('span', { class: 'conf' }, `match ${m.score.toFixed(2)}`));
  }
  if (m.note) el.append(h('span', { class: 'conf' }, m.note));
  return el;
}

function autosize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
}

function saveChat(rec) {
  if (rec.chat && rec.chat.length > 80) rec.chat = rec.chat.slice(-60);
  clearTimeout(rec._ct);
  rec._ct = setTimeout(() => model.persist(rec).catch(() => {}), 400);
}

function emptyState(rec, ctx) {
  return h('div', { class: 'panel glass', style: { margin: '10px 0' } },
    h('h2', { style: { marginBottom: '8px' } }, 'Not trained yet'),
    h('p', { class: 'small muted', style: { marginBottom: '16px' } },
      'The chat only works once the network has weights. Teach it a few examples, press train, and come back.'),
    h('button', { class: 'btn primary', type: 'button', onclick: () => ctx.go('teach') }, 'Go to Teach')
  );
}

export function renderChat(rec, ctx) {
  if (!rec.weights) return emptyState(rec, ctx);
  const inst = model.getInstance(rec);
  if (!inst) return emptyState(rec, ctx);
  return rec.kind === 'text' ? textView(rec, ctx, inst) : chatView(rec, ctx, inst);
}

function chatView(rec, ctx, inst) {
  rec.chat = rec.chat || [];
  const scroll = h('div', { class: 'chat-scroll' });

  const renderAll = () => {
    scroll.innerHTML = '';
    if (!rec.chat.length) {
      scroll.append(
        h('div', { class: 'chat-empty' },
          icon('chat'),
          h('p', { class: 'small' }, 'Say something the way you would say it. It answers from the examples you taught it.'),
          h('p', { class: 'tiny', style: { marginTop: '10px', opacity: 0.7 } }, 'If an answer is wrong, go back to Teach and add the wording that failed.')
        )
      );
    } else {
      for (const m of rec.chat) scroll.append(bubble(m));
    }
  };
  renderAll();

  const input = h('textarea', {
    rows: 1,
    placeholder: 'Say something',
    enterkeyhint: 'send',
  });
  const send = h('button', { class: 'send', type: 'button', 'aria-label': 'Send' }, icon('send'));
  const composer = h('form', { class: 'composer' }, input, send);
  send.addEventListener('click', (e) => { e.preventDefault(); submit(); });

  const scrollDown = () => {
    requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
  };

  const submit = () => {
    const text = input.value.trim();
    if (!text) return;
    const mine = { role: 'me', text };
    rec.chat.push(mine);
    scroll.append(bubble(mine));
    input.value = '';
    autosize(input);
    scrollDown();

    const typing = h('div', { class: 'bubble bot' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')));
    scroll.append(typing);
    scrollDown();

    setTimeout(() => {
      let res;
      try {
        res = inst.predict(text);
      } catch (e) {
        typing.remove();
        const err = { role: 'bot', text: 'Something went wrong reading the model weights. Try training again.' };
        rec.chat.push(err);
        scroll.append(bubble(err));
        return;
      }
      typing.remove();
      let msg;
      if (res.score < 0.3) {
        msg = { role: 'bot', text: `I am not sure. The closest thing I know how to say: “${res.text}”`, score: res.score, note: 'add a closer example in Teach' };
        const el = bubble(msg, 'bot none');
        rec.chat.push(msg);
        scroll.append(el);
      } else {
        msg = { role: 'bot', text: res.text, score: res.score };
        rec.chat.push(msg);
        scroll.append(bubble(msg));
      }
      scrollDown();
      saveChat(rec);
    }, 200);
  };

  composer.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  input.addEventListener('input', () => autosize(input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  input.addEventListener('focus', () => setTimeout(scrollDown, 300));

  scrollDown();

  return h('div', { class: 'chatroot' },
    scroll,
    h('div', { class: 'chat-dock' },
      h('div', { class: 'status' },
        `${(inst.pairs || []).length} examples · ${inst.step ? inst.step.toLocaleString() + ' steps' : 'untrained'} · runs locally`),
      composer
    )
  );
}

function textView(rec, ctx, inst) {
  rec.chat = rec.chat || [];
  rec.temp = rec.temp != null ? rec.temp : 0.75;
  const scroll = h('div', { class: 'chat-scroll' });

  const renderAll = () => {
    scroll.innerHTML = '';
    if (!rec.chat.length) {
      scroll.append(
        h('div', { class: 'chat-empty' },
          icon('teach'),
          h('p', { class: 'small' }, 'Start a sentence and it will keep going, in the shape of the writing you gave it.'),
          h('p', { class: 'tiny', style: { marginTop: '10px', opacity: 0.7 } }, 'Mid-sentence prompts work best.')
        )
      );
    } else {
      for (const m of rec.chat) scroll.append(bubble(m));
    }
  };
  renderAll();

  const input = h('textarea', { rows: 1, placeholder: 'Start a sentence', enterkeyhint: 'send' });
  const send = h('button', { class: 'send', type: 'button', 'aria-label': 'Write' }, icon('send'));
  const composer = h('form', { class: 'composer' }, input, send);
  send.addEventListener('click', (e) => { e.preventDefault(); submit(); });

  const temp = h('input', { type: 'range', min: '0.15', max: '1.4', step: '0.05', value: String(rec.temp) });
  const tempOut = h('span', { class: 'mono', style: { minWidth: '34px', textAlign: 'right' } }, Number(rec.temp).toFixed(2));
  temp.addEventListener('input', () => {
    rec.temp = Number(temp.value);
    tempOut.textContent = rec.temp.toFixed(2);
    model.persist(rec).catch(() => {});
  });

  const scrollDown = () => requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });

  const submit = () => {
    const prompt = input.value.trim();
    if (!prompt) return;
    const mine = { role: 'me', text: prompt };
    rec.chat.push(mine);
    scroll.append(bubble(mine));
    input.value = '';
    autosize(input);
    scrollDown();
    const typing = h('div', { class: 'bubble bot' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')));
    scroll.append(typing);
    scrollDown();
    setTimeout(() => {
      let out = '';
      try {
        out = inst.sample(prompt, { maxTokens: 320, temperature: rec.temp, topK: 14 });
      } catch (e) {
        out = 'The model could not run. Try training again.';
      }
      typing.remove();
      const msg = { role: 'bot', text: prompt + out };
      rec.chat.push(msg);
      scroll.append(bubble(msg));
      scrollDown();
      saveChat(rec);
    }, 200);
  };

  composer.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  input.addEventListener('input', () => autosize(input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });

  return h('div', { class: 'chatroot' },
    scroll,
    h('div', { class: 'chat-dock' },
      h('div', { class: 'status', style: { display: 'flex', alignItems: 'center', gap: '10px' } },
        h('span', {}, 'Temperature'), temp, tempOut),
      composer
    )
  );
}
