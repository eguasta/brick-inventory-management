// Appearance: colour theme, accent colour, logo, font, text size, light/dark. Chosen in Settings,
// synced through inventory.json and remembered on the device so the page opens in the right look.
const LOOK_KEY = 'bim.look';

export const THEMES = {
  classic: { label: 'Classic', header: '#ffd500', ink: '#1b1b1f', accent: '#d01012', line: '' },
  blue: { label: 'Blue', header: '#1e5aa8', ink: '#ffffff', accent: '#1e5aa8', line: '#ffd500' },
  green: { label: 'Green', header: '#237841', ink: '#ffffff', accent: '#237841', line: '#ffd500' },
  dark: { label: 'Night', header: '#1f2229', ink: '#f1f1f3', accent: '#e3342f', line: '#ffd500' },
  minimal: { label: 'Minimal', header: '#ecece8', ink: '#1b1b1f', accent: '#4b4e56', line: '#1b1b1f' },
};

export const FONTS = {
  rubik: { label: 'Rubik (default)', css: 'Rubik, system-ui, sans-serif', google: '' },
  system: { label: 'System', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', google: '' },
  nunito: { label: 'Nunito (rounded)', css: 'Nunito, system-ui, sans-serif', google: 'Nunito:wght@400;500;700;800' },
  lora: { label: 'Lora (serif)', css: 'Lora, Georgia, serif', google: 'Lora:wght@400;500;700' },
  mono: { label: 'JetBrains Mono', css: '"JetBrains Mono", Consolas, monospace', google: 'JetBrains+Mono:wght@400;500;700;800' },
};
// App logos (icons/logos/<key>.svg): shown in the header and as the browser tab icon.
export const LOGOS = {
  classic: 'Classic', top: 'From above', stack: 'Stack', check: 'Check', tag: 'Tag', monogram: 'Monogram B',
};
const SIZES = { small: 0.92, normal: 1, large: 1.1 };

// Readable text colour on a background colour.
const inkOn = hex => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#1b1b1f' : '#ffffff';
};

const loaded = new Set();
function loadFont(f) {
  if (!f.google || loaded.has(f.google)) return;
  loaded.add(f.google);
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(l);
}

let last = '';
export function applyLook(look) {
  look = look || {};
  const key = JSON.stringify(look);
  if (key === last) return;
  last = key;
  const t = THEMES[look.theme] || THEMES.classic;
  const accent = /^#[0-9a-f]{6}$/i.test(look.accent || '') ? look.accent : t.accent;
  const f = FONTS[look.font] || FONTS.rubik;
  const root = document.documentElement, st = root.style;
  st.setProperty('--y', t.header);
  st.setProperty('--yi', t.ink);
  st.setProperty('--r', accent);
  st.setProperty('--ri', inkOn(accent));
  st.setProperty('--nl', t.line || accent);
  st.setProperty('--font', f.css);
  st.setProperty('--zoom', SIZES[look.size] || 1);
  root.dataset.mode = ['light', 'dark'].includes(look.mode) ? look.mode : 'auto';
  root.dataset.theme = look.theme || 'classic';
  loadFont(f);
  const logo = `icons/logos/${LOGOS[look.logo] ? look.logo : 'classic'}.svg`;
  st.setProperty('--logo', `url("${logo}")`);
  document.querySelector('link[rel=icon]')?.setAttribute('href', logo);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.header);
  try { localStorage.setItem(LOOK_KEY, key); } catch {}
}

// Before the data is loaded, use the look saved on this device.
try { applyLook(JSON.parse(localStorage.getItem(LOOK_KEY))); } catch {}
