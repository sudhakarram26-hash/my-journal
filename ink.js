// Handwriting. A stretch of handwriting is one block on the page: { id, w, h, s: strokes }, measured in the page's own pixels
// when it was written, so a narrower screen shows the same ink scaled down. A stroke is { n: id, k: 'p' pen or 'h' highlighter,
// c: colour, z: width, p: points }, with points as "x,y,pressure" and then steps from the point before, in fifths of a pixel.
const U = 5, NS = 'http://www.w3.org/2000/svg';
export const PENS = ['blue', 'black', 'red', 'green', 'purple', 'brown'], MARKS = ['yellow', 'pink', 'mint', 'sky'], WIDE = { p: [1.7, 2.6, 4.2], h: [13, 19, 27] };
export const encode = pts => { let x = 0, y = 0; return pts.map(q => { const a = Math.round(q[0] * U), b = Math.round(q[1] * U), s = (a - x) + ',' + (b - y) + ',' + Math.round(Math.min(1, Math.max(0, q[2])) * 9); x = a; y = b; return s; }).join(' '); };
const seen = new WeakMap();
export function points(s) { let r = seen.get(s); if (!r) { let x = 0, y = 0; seen.set(s, r = s.p.split(' ').map(t => { const [a, b, c] = t.split(',').map(Number); return [(x += a) / U, (y += b) / U, c / 9]; })); } return r; }
const f = n => n.toFixed(1);
/** The outline of a stroke: thicker where the pen pressed harder. */
export function shape(raw, z, mark) {
  const p = [raw[0]]; for (const q of raw) { const l = p.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .35) p.push(q); }
  const thick = q => mark ? z / 2 : z / 2 * (.5 + 1.0 * q[2]);
  if (p.length === 1) { const [x, y] = p[0], r = Math.max(thick(p[0]), .7); return `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`; }
  const n = p.length, L = [], R = [], w = p.map(thick); for (let k = 1; k < n; k++) w[k] = w[k - 1] * .6 + w[k] * .4;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; L.push([p[i][0] - dy * w[i], p[i][1] + dx * w[i]]); R.push([p[i][0] + dy * w[i], p[i][1] - dx * w[i]]); }
  const run = a => { let s = ''; for (let i = 1; i < a.length - 1; i++) s += `Q${f(a[i][0])} ${f(a[i][1])} ${f((a[i][0] + a[i + 1][0]) / 2)} ${f((a[i][1] + a[i + 1][1]) / 2)}`; return s + `L${f(a.at(-1)[0])} ${f(a.at(-1)[1])}`; }, e = w[n - 1], b = w[0]; R.reverse();
  return `M${f(L[0][0])} ${f(L[0][1])}${run(L)}A${f(e)} ${f(e)} 0 0 0 ${f(R[0][0])} ${f(R[0][1])}${run(R)}A${f(b)} ${f(b)} 0 0 0 ${f(L[0][0])} ${f(L[0][1])}z`;
}
const el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
export const tone = s => (s.k === 'h' ? '--mark-' : '--pen-') + ((s.k === 'h' ? MARKS : PENS).includes(s.c) ? s.c : s.k === 'h' ? 'yellow' : 'blue');
export function add(svg, s) { const e = el('path', { d: shape(points(s), s.z, s.k === 'h'), 'data-n': s.n }); e.style.fill = `var(${tone(s)})`; svg.children[s.k === 'h' ? 0 : 1].append(e); }
export const fitTo = (svg, i) => { svg.setAttribute('viewBox', `0 0 ${i.w} ${i.h}`); svg.style.width = `min(100%,${i.w}px)`; svg.style.aspectRatio = i.w + '/' + i.h; };
export function draw(i) { const svg = el('svg', { class: 'ink', role: 'img', 'aria-label': 'Handwriting' }); svg.append(el('g', { class: 'marks' }), el('g', {})); fitTo(svg, i); for (const s of i.s) add(svg, s); return svg; }
export const lowest = i => Math.max(0, ...i.s.map(s => Math.max(...points(s).map(q => q[1])) + s.z / 2));
/** Strokes that a rubber of radius r at (x, y) touches. */
export const touched = (i, x, y, r) => i.s.filter(s => { const p = points(s), m = r + s.z / 2; return p.some((q, k) => { const a = p[Math.max(0, k - 1)], dx = q[0] - a[0], dy = q[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y) < m; }); });

/* ---------- the pen case: which pen, colour and width ---------- */
let now = { tool: 'p', c: { p: 'blue', h: 'yellow' }, z: { p: 1, h: 1 }, finger: false, met: false }; try { now = { ...now, ...JSON.parse(localStorage.getItem('mj-pen')) }; } catch {}
export const pen = () => now, setPen = v => { now = { ...now, ...v }; try { localStorage.setItem('mj-pen', JSON.stringify(now)); } catch {} };
