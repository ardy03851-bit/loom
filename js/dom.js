/* Small DOM helpers. Everything is built as nodes, so user text is never
   injected as HTML. */

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v);
    }
  }
  for (const kid of kids.flat(4)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const P = {
  back: '<path d="M15 5L8 12l7 7"/>',
  chat: '<path d="M20 12a7.5 7.5 0 0 1-10.8 6.7L4 20l1.3-4.9A7.5 7.5 0 1 1 20 12Z"/>',
  teach: '<path d="M4 20l4.5-1.2 9.6-9.6a2.1 2.1 0 0 0-3-3l-9.6 9.6L4 20Z"/><path d="M13.5 7.5l3 3"/>',
  download: '<path d="M12 4v9"/><path d="M8.5 10.5L12 14l3.5-3.5"/><path d="M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  style: '<path d="M4 7h9"/><path d="M17 7h3"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7"/><path d="M6.5 7l.8 11.2A1.8 1.8 0 0 0 9.1 20h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/>',
  send: '<path d="M5 12.5l14-7-4.2 14-3.2-5.4-6.6-1.6Z"/><path d="M11.6 14.1L19 5.5"/>',
  close: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a1.7 1.7 0 1 1-3.4 0v-.1a1.6 1.6 0 0 0-2.8-1.1l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.2a1.7 1.7 0 1 1 0-3.4h.1a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.6 1.6 0 0 0 2.8-1.1V4a1.7 1.7 0 1 1 3.4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.6 1.6 0 0 0 1.1 2.8h.2a1.7 1.7 0 1 1 0 3.4h-.1a1.6 1.6 0 0 0-1.3.8Z"/>',
  book: '<path d="M12 6.6C10.5 5.3 8.4 4.6 5.5 4.6v13c2.9 0 5 .7 6.5 2 1.5-1.3 3.6-2 6.5-2v-13c-2.9 0-5 .7-6.5 2Z"/><path d="M12 6.6v13"/>',
  spark: '<path d="M12 4l1.6 4.9L18.5 10.5l-4.9 1.6L12 17l-1.6-4.9L5.5 10.5l4.9-1.6L12 4Z"/>',
  play: '<path d="M7 5.5v13l11-6.5-11-6.5Z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/>',
  dice: '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6.5A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14"/>',
  more: '<circle cx="5.5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18.5" cy="12" r="1.5"/>',
  mark: '<path d="M4 8h16"/><path d="M4 16h16"/><path d="M9 4v16"/><path d="M15 4v16"/>',
};

export function icon(name, cls) {
  const el = document.createElement('span');
  el.style.display = 'contents';
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''} aria-hidden="true">${P[name] || ''}</svg>`;
  return el.firstChild;
}

export function svgString(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
}

let toastTimer = null;
export function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.transition = 'opacity 240ms ease, transform 240ms ease';
    el.style.opacity = '0';
    el.style.transform = 'translate(-50%, 6px)';
    setTimeout(() => el.remove(), 260);
  }, 2200);
}

/** Bottom sheet. Returns a controller with close(). */
export function sheet({ title, build, onClose }) {
  const content = h('div', {});
  const head = h('div', { class: 'sheet-head' }, h('h2', {}, title));
  const closeBtn = h(
    'button',
    { class: 'icon-btn', type: 'button', 'aria-label': 'Close' },
    icon('close')
  );
  head.append(closeBtn);
  const panel = h('div', { class: 'sheet' }, h('div', { class: 'grab' }), head, content);
  const back = h('div', { class: 'sheet-back' }, panel);
  const scrim = h('div', { class: 'sheet-scrim' });
  back.prepend(scrim);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    panel.style.transition = 'transform 220ms ease, opacity 220ms ease';
    panel.style.transform = 'translateY(24px)';
    panel.style.opacity = '0';
    back.style.opacity = '0';
    back.style.transition = 'opacity 220ms ease';
    setTimeout(() => {
      back.remove();
      if (onClose) onClose();
    }, 230);
  };
  closeBtn.addEventListener('click', close);
  scrim.addEventListener('click', close);
  document.body.append(back);
  build(content, close);
  return { close };
}

export function confirmSheet(title, message, actionLabel, danger = true) {
  return new Promise((resolve) => {
    let answered = false;
    const s = sheet({
      title,
      build: (root, close) => {
        root.append(
          h('p', { class: 'muted', style: { marginBottom: '18px' } }, message),
          h(
            'div',
            { style: { display: 'flex', gap: '10px' } },
            h('button', { class: 'btn ghost', type: 'button', style: { flex: '1' }, onclick: () => { answered = true; close(); resolve(false); } }, 'Cancel'),
            h(
              'button',
              {
                class: 'btn',
                type: 'button',
                style: {
                  flex: '1',
                  background: danger ? '#a4443a' : 'var(--accent)',
                  color: '#fff',
                },
                onclick: () => { answered = true; close(); resolve(true); },
              },
              actionLabel
            )
          )
        );
      },
      onClose: () => { if (!answered) resolve(false); },
    });
    return s;
  });
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

export function fmtBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

export function timeAgo(ts) {
  if (!ts) return 'never';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : d + ' days ago';
}
