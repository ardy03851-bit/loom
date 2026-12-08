/* Appearance. Four hand-mixed palettes; every other control is a single number. */

export const THEMES = [
  {
    id: 'sea',
    name: 'Sea glass',
    vars: {
      '--sky-a': '#b3dcd3', '--sky-b': '#f5d9b8', '--sky-c': '#b8d6e4',
      '--sky-d': '#edf3ee', '--sky-e': '#e2e5da',
      '--blob-a': '#8ec9bd', '--blob-b': '#efc395', '--blob-c': '#a3c4d8',
      '--accent': '#2f6f6b', '--accent-rgb': '47 111 107', '--accent-ink': '#ffffff',
      '--panel-solid': '255 255 255',
    },
    chip: 'linear-gradient(150deg,#d5ece7,#f2e2cd 60%,#cfe4e8)',
  },
  {
    id: 'clay',
    name: 'Clay',
    vars: {
      '--sky-a': '#f6d6c2', '--sky-b': '#e4cfe0', '--sky-c': '#f6d0ab',
      '--sky-d': '#fcf4ee', '--sky-e': '#f0ded1',
      '--blob-a': '#eaa985', '--blob-b': '#cbaed6', '--blob-c': '#f0c48f',
      '--accent': '#a1513b', '--accent-rgb': '161 81 59', '--accent-ink': '#ffffff',
      '--panel-solid': '255 255 255',
    },
    chip: 'linear-gradient(150deg,#f8e3d7,#edd9e6 60%,#f7ddc6)',
  },
  {
    id: 'moss',
    name: 'Moss',
    vars: {
      '--sky-a': '#d8e6bd', '--sky-b': '#cfe0d2', '--sky-c': '#d5dfb8',
      '--sky-d': '#f4f6ec', '--sky-e': '#e2e4d3',
      '--blob-a': '#aec98a', '--blob-b': '#bcd2c0', '--blob-c': '#d8d29b',
      '--accent': '#57693c', '--accent-rgb': '87 105 60', '--accent-ink': '#ffffff',
      '--panel-solid': '255 255 255',
    },
    chip: 'linear-gradient(150deg,#e6eed7,#dfe8df 55%,#dbe3c6)',
  },
  {
    id: 'ink',
    name: 'Ink',
    vars: {
      '--sky-a': '#1e4a52', '--sky-b': '#332a42', '--sky-c': '#1a3d33',
      '--sky-d': '#0b1113', '--sky-e': '#141e21',
      '--blob-a': '#2a6e72', '--blob-b': '#443c60', '--blob-c': '#275141',
      '--accent': '#7fb3a8', '--accent-rgb': '127 179 168', '--accent-ink': '#0b1113',
      '--panel-solid': '27 36 38',
    },
    chip: 'linear-gradient(150deg,#1d3b40,#2a2433 55%,#16302a)',
  },
];

export const DEFAULT_SETTINGS = {
  theme: 'sea',
  glass: 0.55,
  radius: 24,
  scale: 1,
  motion: true,
};

export function applyTheme(s) {
  const t = THEMES.find((x) => x.id === s.theme) || THEMES[0];
  const root = document.documentElement;
  root.dataset.theme = t.id;
  for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
  const alpha = t.id === 'ink' ? s.glass * 0.17 : s.glass;
  root.style.setProperty('--panel-a', String(alpha.toFixed(3)));
  root.style.setProperty('--r', s.radius + 'px');
  root.style.setProperty('--rs', Math.max(8, Math.round(s.radius * 0.6)) + 'px');
  root.style.setProperty('--fs', (16 * s.scale).toFixed(1) + 'px');
  root.style.setProperty('--blur', Math.round(10 + s.glass * 40) + 'px');
  root.style.setProperty('--panel-solid', t.vars['--panel-solid']);
  root.style.setProperty('--panel-rgb', t.id === 'ink' ? '255 255 255' : '255 255 255');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.id === 'ink' ? '#0e1417' : '#eef4f2');
}
