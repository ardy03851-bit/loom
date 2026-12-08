/* Appearance controls. Shared by the Style tab and the settings sheet. */

import { h, icon } from './dom.js';
import { THEMES } from './theme.js';

export function appearancePanel(settings, update) {
  const root = h('div', {});

  const themes = h('div', { class: 'themes' });
  for (const t of THEMES) {
    const b = h('button', {
      class: 'swatch',
      type: 'button',
      'aria-selected': String(t.id === settings.theme),
      onclick: () => {
        update({ theme: t.id });
        [...themes.children].forEach((c) => c.setAttribute('aria-selected', String(c === b)));
      },
    },
      h('div', { class: 'chip', style: { background: t.chip } }),
      h('div', { class: 'nm' }, t.name)
    );
    themes.append(b);
  }

  const glass = h('input', { type: 'range', min: '0.12', max: '0.95', step: '0.01', value: String(settings.glass) });
  const glassOut = h('output', {}, Math.round(settings.glass * 100) + '%');
  glass.addEventListener('input', () => {
    glassOut.textContent = Math.round(Number(glass.value) * 100) + '%';
    update({ glass: Number(glass.value) });
  });

  const radius = h('input', { type: 'range', min: '8', max: '34', step: '1', value: String(settings.radius) });
  const radiusOut = h('output', {}, settings.radius + 'px');
  radius.addEventListener('input', () => {
    radiusOut.textContent = radius.value + 'px';
    update({ radius: Number(radius.value) });
  });

  const scale = h('input', { type: 'range', min: '0.9', max: '1.25', step: '0.01', value: String(settings.scale) });
  const scaleOut = h('output', {}, Math.round(settings.scale * 100) + '%');
  scale.addEventListener('input', () => {
    scaleOut.textContent = Math.round(Number(scale.value) * 100) + '%';
    update({ scale: Number(scale.value) });
  });

  const motion = h('button', {
    class: 'btn ghost sm',
    type: 'button',
    style: { minWidth: '88px' },
    onclick: () => {
      const next = !settings.motion;
      update({ motion: next });
      motion.textContent = next ? 'On' : 'Off';
      document.documentElement.dataset.motion = next ? '' : 'off';
    },
  }, settings.motion ? 'On' : 'Off');

  root.append(
    h('div', { class: 'panel glass' },
      h('div', { class: 'section-label', style: { marginLeft: 0 } }, 'Palette'),
      themes,
      h('div', { class: 'divider' }),
      h('div', { class: 'srow' }, h('span', { class: 'lab' }, 'Glass'), glass, glassOut),
      h('div', { class: 'srow' }, h('span', { class: 'lab' }, 'Corners'), radius, radiusOut),
      h('div', { class: 'srow' }, h('span', { class: 'lab' }, 'Text size'), scale, scaleOut),
      h('div', { class: 'srow' }, h('span', { class: 'lab' }, 'Background drift'), motion)
    ),
    h('p', { class: 'tiny muted center', style: { marginTop: '14px' } },
      'Set on this device only. It does not change your models.')
  );
  return root;
}

export function renderStyle(rec, ctx) {
  return appearancePanel(ctx.settings, ctx.setSettings);
}
