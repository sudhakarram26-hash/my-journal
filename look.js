// How the journal looks: fonts, colours and page style. Each device keeps its own choice, so a phone and a computer can differ.
const KEY = 'mj-look';
export const FONTS = {
  kalam: ['Handwriting', 'Kalam,Kavivanar', 21], caveat: ['Loopy pen', 'Caveat,"Kavivanar small"', 25], patrick: ['Neat print', '"Patrick Hand",Kavivanar', 21],
  courier: ['Typewriter', '"Courier Prime","Mukta Malar"', 18, .8], lora: ['Book', 'Lora,"Mukta Malar"', 18, .9], mukta: ['Plain', '"Mukta Malar"', 19]
};
export const SIZES = { s: ['Small', 30, .88], m: ['Medium', 34, 1], l: ['Large', 40, 1.2], x: ['Extra large', 48, 1.45] };
export const PAGES = { ruled: 'Ruled', dotted: 'Dotted', squared: 'Squared', plain: 'Plain' };
export const STYLUS = { ink: 'Writes by hand', text: 'Turns into typing' };
const MARKERS = { yellow: ['#ffe45c', '#7d6a10'], pink: ['#ffb8d2', '#8a3f5e'], mint: ['#a9ecc0', '#2f6e4a'], sky: ['#aadcff', '#2f5f86'] };
export const MODES = { auto: 'Same as phone', light: 'Light', dark: 'Dark' };
// name: [label, in light mode, in dark mode]
export const INKS = { blue: ['Blue', '#1b3272', '#dbe4ff'], black: ['Black', '#26232b', '#f1edf5'], green: ['Green', '#1c5a3a', '#bfe8cd'], purple: ['Purple', '#5a2a86', '#e3cbfa'], red: ['Red', '#9a1f2c', '#ffc4c4'], teal: ['Teal', '#0d5a66', '#b4e6ec'], brown: ['Brown', '#633a1c', '#eed3bb'] };
// name: [label, paper light, lines light, paper dark, lines dark]
export const PAPERS = { white: ['White', '#fffefa', '#c9dcec', '#26232d', '#3c3b4d'], cream: ['Cream', '#fdf3d8', '#dccfa5', '#2e2a20', '#48422f'], pink: ['Pink', '#ffeef0', '#efc9d0', '#33242a', '#523a43'], blue: ['Sky', '#eaf5fd', '#b9d6ea', '#1e2935', '#344657'], mint: ['Mint', '#eaf8ee', '#bcdcc6', '#1f2d26', '#36493e'], lilac: ['Lilac', '#f4eefd', '#d5c6ec', '#2a2438', '#453b5a'], kraft: ['Kraft', '#ead7b7', '#c9ad80', '#362b1f', '#54442f'] };
// name: [label, desk, cover, accent, highlight, writing on the desk]; each is "light" or "light|dark"
export const COVERS = {
  tabs: ['Changes with the section'], sky: ['Sky', '#83cdef|#17455a', '#0b5a78|#0b2c3b', '#0b5a78|#8fd3f2', '#ffe980|#6a5c14', '#0b2a39|#f2fbff'],
  coral: ['Coral', '#ff9d7d|#70301e', '#a83216|#3d150a', '#a83216|#ffab8f', '#ffd3c2|#6b3325', '#3b0e04|#fff3ee'], plum: ['Plum', '#3a2256|#3a2256', '#7a2a6b|#1c0f2c', '#7a2a6b|#eeb0e0', '#f3d9f0|#5b3458', '#fbf2ff|#fbf2ff'],
  forest: ['Forest', '#8cc9a1|#1d4632', '#1d5c3b|#0e2a1c', '#1d5c3b|#a5e0ba', '#d9f0c8|#3c5a2c', '#0b2c1b|#f0fff5'], rose: ['Rose', '#f5a9bf|#6a2a40', '#a12a55|#3a1022', '#a12a55|#ffb3cc', '#ffdbe6|#6b3046', '#3d0a1e|#fff0f5'],
  mustard: ['Mustard', '#f3c64b|#5c460f', '#7a5600|#2f2304', '#7a5600|#f7d77c', '#ffeeb0|#5e4a14', '#332400|#fff8e2'], slate: ['Slate', '#aab4c0|#2f363f', '#37424f|#171b20', '#37424f|#c6d2df', '#e2e8ef|#46505c', '#161c23|#f3f6f9']
};
const START = { font: 'kalam', size: 'm', page: 'ruled', mode: 'auto', ink: 'blue', paper: 'white', cover: 'tabs', stylus: 'ink', margin: true, rings: true };
export let look = { ...START }; try { look = { ...START, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}

const lum = h => { const c = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const gap = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** Moves an ink towards black or white until it can be read on this paper. */
function readable(ink, paper) { const to = lum(paper) > .4 ? 0 : 255; let c = ink; for (let k = 0; gap(c, paper) < 4.8 && k < 20; k++) c = '#' + [1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16); return Math.round(v + (to - v) * .12).toString(16).padStart(2, '0'); }).join(''); return c; }
const has = (o, k, d) => Object.hasOwn(o, k) ? k : d, subs = new Set();
export const onLook = f => subs.add(f);
export let line = 34;

export async function apply() {
  const r = document.documentElement, s = r.style, b = document.body, F = FONTS[has(FONTS, look.font, 'kalam')], Z = SIZES[has(SIZES, look.size, 'm')], P = PAPERS[has(PAPERS, look.paper, 'white')], C = COVERS[has(COVERS, look.cover, 'tabs')];
  const ink = look.ink?.[0] === '#' ? [0, look.ink, look.ink] : INKS[has(INKS, look.ink, 'blue')], two = (a, z) => `light-dark(${a},${z})`;
  for (const k in INKS) s.setProperty('--pen-' + k, two(readable(INKS[k][1], P[1]), readable(INKS[k][2], P[3]))); for (const k in MARKERS) s.setProperty('--mark-' + k, two(...MARKERS[k]));
  look.mode === 'auto' ? r.removeAttribute('data-theme') : r.dataset.theme = look.mode;
  s.setProperty('--font', F[1]); s.setProperty('--ui', F[3] || 1); s.setProperty('--write', Math.round(F[2] * Z[2]) + 'px'); s.setProperty('--line', (line = Z[1]) + 'px');
  s.setProperty('--paper', two(P[1], P[3])); s.setProperty('--rule', two(P[2], P[4])); s.setProperty('--pen', two(readable(ink[1], P[1]), readable(ink[2], P[3])));
  ['desk', 'cover', 'acc', 'hi', 'on'].forEach((n, i) => C[i + 1] ? b.style.setProperty('--' + n, two(...C[i + 1].split('|'))) : b.style.removeProperty('--' + n));
  b.dataset.page = has(PAGES, look.page, 'ruled'); b.classList.toggle('nomargin', !look.margin); b.classList.toggle('norings', !look.rings);
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch {}
  tint(); await Promise.all([document.fonts.load('400 20px ' + F[1]), document.fonts.load('700 20px ' + F[1])]).catch(() => {});
  // the ruled line sits just under the letters, wherever this font puts them
  const t = document.createElement('div'), m = document.createElement('span'); t.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${s.getPropertyValue('--write')}/${line}px ${F[1]}`; m.style.cssText = 'display:inline-block;width:1px;height:0'; t.append('Hg', m); b.append(t);
  s.setProperty('--drop', Math.round(m.getBoundingClientRect().bottom - t.getBoundingClientRect().top + Math.max(3, line * .12) - line + 1) + 'px'); t.remove(); subs.forEach(f => f());
}
/** The phone's status bar takes the desk's colour. */
export const tint = () => document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
export const change = v => { look = { ...look, ...v }; return apply(); };
export const reset = () => { look = { ...START }; return apply(); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', tint);
