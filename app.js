import { pages, media, drive, merge, arrive, appUrl, unsent, wipe, clientId, setClientId, validId } from './sync.js?v=3';
import { FONTS, SIZES, PAGES, MODES, INKS, STYLUS, PAPERS, COVERS, look as looks, line as LH, apply, change, reset, onLook, tint } from './look.js?v=3';
import * as lock from './lock.js?v=3';
import * as ink from './ink.js?v=3';
const $ = id => document.getElementById(id);
const h = (tag, p = {}, ...kids) => { const e = document.createElement(tag); for (const k in p) k.startsWith('on') ? e[k] = p[k] : p[k] === false || p[k] == null ? 0 : e.setAttribute(k, p[k]); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
const pad = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date()), day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }, plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const nice = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => day(s).toLocaleDateString('en-GB', o), long = s => nice(s, { day: 'numeric', month: 'long', year: 'numeric' }), short = s => nice(s, { day: 'numeric', month: 'short' });
const size = b => b > 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b > 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const count = (n, a, b) => n + ' ' + (n === 1 ? a : b), newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const MOODS = [['Rough', '#8f9bd8', -7], ['Low', '#8cc4e0', -3], ['Okay', '#a9dcb0', 0], ['Good', '#ffd84d', 5], ['Great', '#ff9e5e', 9]];
const face = n => svg(`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${MOODS[n][1]}"/><circle cx="13.5" cy="17" r="2.3" fill="#2a1d2e"/><circle cx="26.5" cy="17" r="2.3" fill="#2a1d2e"/><path d="M12 ${26 - MOODS[n][2] / 3}Q20 ${26 + MOODS[n][2]} 28 ${26 - MOODS[n][2] / 3}" fill="none" stroke="#2a1d2e" stroke-width="2.4" stroke-linecap="round"/></svg>`);
const HINT = { daily: 'Dear today…', win: 'One good thing, however small…', wish: 'I am so glad that…' };

/* ---------- pages: one per day for daily and wins, one per wish. blocks: {t: words} or {f: taped-in file} ---------- */
let seg = 'daily', cur, ready = false, month = today().slice(0, 7);
let docs = new Map();
const at = { daily: today(), win: today(), wish: '' }, work = new Map();
const fresh = (kind, id, date = '') => ({ id, kind, date, blocks: [], mood: null, doneOn: '', seen: null, createdAt: Date.now(), updatedAt: 0 });
const words = p => p.blocks.map(b => b.t || '').filter(x => x.trim()), full = p => words(p).length || p.blocks.some(b => b.f || b.i) || p.mood != null, tally = p => words(p).length + p.blocks.filter(b => b.i).length, solid = b => !('t' in b);
function build(s) {
  const m = new Map();
  for (const [id, d] of docs) if (d.kind === s) m.set(id, work.get(id) || { ...fresh(s, id), ...structuredClone(d), seen: d });
  for (const [id, p] of work) if (p.kind === s) m.set(id, p);
  return m;
}
const listOf = s => [...build(s).values()].filter(full).sort((a, b) => s === 'wish' ? a.createdAt - b.createdAt : b.date.localeCompare(a.date));
const tidy = p => { const o = []; for (const b of p.blocks) { const l = o.at(-1); if (b.i && !b.i.s.length) continue; if (!solid(b) && l && !solid(l) && p.kind !== 'win') l.t = l.t && b.t ? l.t + '\n' + b.t : l.t || b.t; else o.push(b); } if (!o.length || solid(o.at(-1))) o.push({ t: '' }); p.blocks = o; };

/* ---------- saving, by itself, a moment after you stop typing ---------- */
const status = t => $('saved').textContent = t;
const serial = p => ({ kind: p.kind, date: p.date, mood: p.mood, doneOn: p.doneOn, createdAt: p.createdAt, updatedAt: p.updatedAt, blocks: p.blocks.filter(b => b.f || b.t || (solid(b) && !b.up)).map(b => b.i ? { i: b.i } : b.f ? { f: { id: b.f.id, name: b.f.name, kind: b.f.kind, size: b.f.size } } : 't' in b ? { t: b.t } : b) });
const hold = (p, on) => { const u = store.get('journal-unsaved', {}); if (on) u[p.id] = serial(p); else delete u[p.id]; store.set('journal-unsaved', u); };
function changed(p) { p.dirty = true; p.updatedAt = Date.now(); work.set(p.id, p); hold(p, true); if (p === cur) { status('Writing…'); if ($('tear').hidden === !!full(p)) labels(); } clearTimeout(p.timer); p.timer = setTimeout(() => flush(p), 700); }
async function flush(p) {
  clearTimeout(p.timer); if (p.saving || !p.dirty || !ready || p.torn) return;
  const out = serial(p); p.dirty = false;
  p.saving = pages.put(p.id, out, p.seen).then(now => { docs.set(p.id, now); if (now.updatedAt === out.updatedAt) p.seen = now; else bring(p, now); if (!p.dirty) { hold(p, false); if (p === cur) status('Saved'); } index(); }, e => {
    p.dirty = true; status(e?.name === 'QuotaExceededError' ? 'This device is out of space, so this isn’t saved yet.' : 'Not saved yet. Trying again…'); p.timer = setTimeout(() => flush(p), 5000); throw e;
  }).then(() => { p.saving = null; if (p.dirty) flush(p); }, () => { p.saving = null; });
  await p.saving;
}
/** Another device or window wrote on a page that is open here: join the two and keep the cursor where it was. */
let composing = false; addEventListener('compositionstart', () => composing = true); addEventListener('compositionend', () => composing = false);
function bring(p, now) {
  if (now.updatedAt === p.seen?.updatedAt) return;
  const j = merge(p.seen, serial(p), now), same = d => JSON.stringify([d.blocks, d.mood ?? null, d.doneOn || '']); p.seen = now;
  if (same(j) !== same(serial(p))) {
    const t = p === cur && document.activeElement?.closest?.('#lines') ? document.activeElement : null, v = t?.value, n = t?.selectionStart ?? 0, from = v ? v.lastIndexOf('\n', n - 1) + 1 : 0, line = v?.slice(from, n);
    p.blocks = [...j.blocks.map(b => ({ ...b })), ...p.blocks.filter(b => b.up)]; p.mood = j.mood; p.doneOn = j.doneOn;
    if (p === cur) { moods(); paint(); labels(); if (t) { let b, k = -1; for (const x of p.blocks) if ('t' in x && line && (k = x.t.indexOf(line)) >= 0) { b = x; break; } caret(b || p.blocks.at(-1), b ? k + line.length : undefined); } }
  }
  if (same(j) !== same(now)) changed(p); else p.updatedAt = now.updatedAt;
}
addEventListener('pagehide', () => work.forEach(flush)); addEventListener('visibilitychange', () => { if (document.hidden) work.forEach(flush); else index(); });

/* ---------- writing on the page ---------- */
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.7 6.2 6.6.6-5 4.5 1.5 6.6-5.8-3.4-5.7 3.5 1.4-6.7-5-4.4 6.7-.7z"/></svg>';
const grows = CSS.supports('field-sizing', 'content'), fit = t => { if (!grows) { t.style.height = '0'; t.style.height = Math.max(LH, t.scrollHeight) + 'px'; } };
const snap = new ResizeObserver(l => { for (const e of l) e.target.parentNode && (e.target.parentNode.style.height = Math.ceil(e.target.offsetHeight / LH) * LH + 'px'); });
let spot = null;
const caret = (b, n) => { const t = b?.el; if (t) { t.focus({ preventScroll: false }); t.setSelectionRange(n ?? t.value.length, n ?? t.value.length); } };
function area(b, first) {
  const p = cur, t = h('textarea', { rows: 1, 'aria-label': p.kind === 'win' ? 'A little win' : 'Write here', placeholder: first ? HINT[p.kind] : null, readonly: ready ? null : '', spellcheck: 'true', handwriting: looks.stylus === 'text' ? null : 'false' }); t.value = b.t; b.el = t;
  const near = k => { const l = p.blocks.filter(x => x.el), i = l.indexOf(b) + k; return l[i]; };
  t.onfocus = t.onselect = t.onkeyup = t.onclick = () => { spot = { b, n: t.selectionStart }; };
  t.oninput = () => {
    b.t = t.value; spot = { b, n: t.selectionStart }; fit(t);
    if (p.kind === 'win') { t.parentNode.classList.toggle('blank', !b.t.trim()); if (p.blocks.length > 1 || b.t) t.placeholder = ''; }
    changed(p);
  };
  t.onkeydown = e => {
    if (e.isComposing) return; const s = t.selectionStart, z = t.selectionEnd, i = p.blocks.indexOf(b);
    if (p.kind === 'win' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!b.t.trim()) return; const n = { t: b.t.slice(z) }; b.t = b.t.slice(0, s); p.blocks.splice(i + 1, 0, n); paint(); caret(n, 0); changed(p); }
    else if (e.key === 'Backspace' && !s && !z && i > 0 && 't' in p.blocks[i - 1] && p.kind === 'win') { e.preventDefault(); const q = p.blocks[i - 1], n = q.t.length; q.t += b.t; p.blocks.splice(i, 1); paint(); caret(q, n); changed(p); }
    else if (e.key === 'ArrowUp' && !s && !z && near(-1)) { e.preventDefault(); caret(near(-1)); }
    else if (e.key === 'ArrowDown' && s === t.value.length && near(1)) { e.preventDefault(); caret(near(1), 0); }
  };
  if (p.kind === 'win') t.onpaste = e => { const l = (e.clipboardData.getData('text/plain') || '').split(/\r?\n/).map(x => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean); if (l.length < 2 || e.clipboardData.files.length) return; e.preventDefault(); const i = p.blocks.indexOf(b), a = b.t.slice(0, t.selectionStart), z = b.t.slice(t.selectionEnd), n = l.map(t => ({ t })); n[0].t = a + n[0].t; n.at(-1).t += z; p.blocks.splice(i, 1, ...n); paint(); caret(n.at(-1)); changed(p); };
  return p.kind === 'win' ? h('div', { class: 'win' + (b.t.trim() ? '' : ' blank') }, svg(STAR), t) : t;
}
const urls = new Map(), waiting = new Set();
const address = async (f, step) => urls.get(f.id) || (urls.set(f.id, URL.createObjectURL(await media.open(f.id, step))), urls.get(f.id));
function taped(b) {
  const p = cur, f = b.f || b.up, off = h('button', { class: 'off', 'aria-label': 'Take out ' + f.name, onclick: () => takeOut(p, b) }, h('i', {}, '×'));
  if (!b.f) return h('figure', { class: 'wide' }, h('figcaption', {}, f.name, h('br'), h('span', { class: f.err ? 'bad' : '' }, f.err || 'Taping it in…')), off);
  const cap = h('figcaption', {}, f.kind === 'image' || f.kind === 'video' ? '' : f.name), fig = h('figure', { class: f.kind === 'image' ? '' : 'wide' }), big = f.kind === 'video' && f.size > 2e7;
  const swap = (...kids) => fig.replaceChildren(...kids, off), tell = (t, ...more) => swap(h('figcaption', {}, f.name, h('br'), t, ...more));
  const drop = async () => { const l = await media.link(f.id); tell('This can’t be shown here. ', l ? h('a', { href: l, target: '_blank', rel: 'noopener' }, 'Open it in Google Drive') : 'Connect to Drive to open it there.'); };
  const load = async () => {
    tell('Loading…');
    try {
      const src = await address(f, v => tell('Loading ' + Math.round(v * 100) + '%')); waiting.delete(load);
      if (f.kind === 'image') swap(h('button', { class: 'open', 'aria-label': 'Open ' + f.name, onclick() { const l = p.blocks.filter(x => x.f?.kind === 'image').map(x => x.f); look(l, l.indexOf(f)); } }, h('img', { src, alt: f.name, onerror: drop })));
      else if (f.kind === 'video') swap(h('video', { src: src + '#t=0.1', controls: '', preload: 'metadata', playsinline: '', 'aria-label': f.name, onerror: drop }));
      else if (f.kind === 'audio') swap(h('audio', { src, controls: '', preload: 'metadata', 'aria-label': f.name, onerror: drop }), cap);
      else swap(h('figcaption', {}, h('a', { href: src, download: f.name }, f.name), ' (' + size(f.size) + ')'));
    } catch (e) { waiting.add(load); tell(e.code === 'connect' ? 'Connect to Drive to see this.' : e.code === 'later' || e.code === 'gone' ? 'Still on its way from your other device.' : e.code === 'offline' ? 'You’re offline. It will show when you’re back.' : 'This didn’t load. Turn back to this page to try again.'); }
  };
  if (big || f.kind === 'file') media.saved(f.id).then(s => s || urls.has(f.id) ? load() : tell('', h('button', { class: 'text', onclick: load }, 'Get it from Drive, ' + size(f.size)))); else load();
  return fig;
}
const p_win = e => cur.kind === 'win' ? h('div', { class: 'win' }, svg(STAR), e) : e;
function paint() {
  tidy(cur); const box = $('lines'); snap.disconnect(); waiting.clear(); let g = null; const only = cur.blocks.length === 1, els = [];
  for (const b of cur.blocks) { if (b.f || b.up) { if (!g) { g = h('div'); els.push(h('div', { class: 'stuck' }, g)); snap.observe(g); } g.append(taped(b)); b.box = g.parentNode; } else if (b.i) { g = null; const d = h('div', { class: 'inkbox' }, b.svg = ink.draw(b.i)), r = h('div', { class: 'stuck' }, d); snap.observe(d); els.push(b.box = p_win(r)); } else { g = null; els.push(b.box = area(b, only && !b.t)); } }
  if (cur.doneOn) els.push(h('div', { class: 'stamp' }, 'It came true', h('small', {}, long(cur.doneOn))));
  box.replaceChildren(...els); box.querySelectorAll('textarea').forEach(fit);
}
$('lines').onclick = e => { if (Date.now() - nib < 700 || e.target.closest('textarea,figure') || (penning && ink.pen().finger)) return; const l = cur.blocks.at(-1); if (cur.kind === 'win' && l.t?.trim()) { const n = { t: '' }; cur.blocks.push(n); paint(); caret(n); } else caret(l); };

function moods() {
  $('moods').hidden = seg !== 'daily';
  $('moods').replaceChildren(...(seg === 'daily' ? MOODS.map((m, i) => h('button', { title: m[0], 'aria-label': m[0], 'aria-pressed': cur.mood === i, onclick() { if (!ready) return; cur.mood = cur.mood === i ? null : i; [...$('moods').children].forEach((b, j) => b.setAttribute('aria-pressed', cur.mood === j)); changed(cur); } }, face(i))) : []));
}
function labels() {
  const any = full(cur); $('tear').hidden = !any; $('true').hidden = seg !== 'wish' || !any; $('true').textContent = cur.doneOn ? 'Not yet after all' : 'It came true';
  if (seg === 'wish') { const wishes = listOf('wish'), i = wishes.findIndex(p => p.id === cur.id); $('title').textContent = 'I am calling in…'; $('prev').textContent = '‹ Page before'; $('prev').hidden = i === 0 || !wishes.length; $('next').textContent = i === wishes.length - 1 ? 'Fresh page ›' : 'Next page ›'; $('next').hidden = i < 0; }
  else { const t = today(); $('title').textContent = nice(at[seg]) + (at[seg].slice(0, 4) !== t.slice(0, 4) ? ' ' + at[seg].slice(0, 4) : ''); $('prev').hidden = false; $('prev').textContent = '‹ ' + short(plus(at[seg], -1)); $('next').hidden = at[seg] >= t; $('next').textContent = plus(at[seg], 1) === t ? 'Today ›' : short(plus(at[seg], 1)) + ' ›'; }
}
function open(focus, from) {
  const all = build(seg), wishes = seg === 'wish' ? listOf('wish') : null, id = seg === 'wish' ? at.wish || wishes.at(-1)?.id || (at.wish = 'p-wish-' + newId()) : `p-${seg}-${at[seg]}`;
  if (seg === 'wish') at.wish = id;
  if (cur?.id !== id) past = [], ahead = [];
  cur = all.get(id) || fresh(seg, id, seg === 'wish' ? '' : at[seg]); work.set(id, cur); spot = null;
  labels();
  moods();
  paint(); if (penning) tray(); if (ready) status(cur.dirty ? 'Writing…' : full(cur) ? 'Saved' : '');
  if (from) { const l = $('lines'); l.style.setProperty('--from', from * 24 + 'px'); l.classList.remove('go'); void l.offsetWidth; l.classList.add('go'); }
  index(); if (focus && ready) caret(cur.blocks.at(-1));
}
function turn(k) {
  flush(cur);
  if (seg === 'wish') { const l = listOf('wish'), i = l.findIndex(p => p.id === cur.id); at.wish = (k < 0 ? l[i < 0 ? l.length - 1 : i - 1] : l[i + 1])?.id || 'p-wish-' + newId(); }
  else { const d = plus(at[seg], k); if (d > today()) return; at[seg] = d; month = d.slice(0, 7); }
  open(matchMedia('(hover:hover)').matches, k);
}
$('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1);
const go = (key, focus) => { flush(cur); at[seg] = key; document.body.classList.remove('idx'); open(focus, 1); };
$('toindex').onclick = () => { document.body.classList.add('idx'); index(); scrollTo(0, 0); }; $('topage').onclick = () => document.body.classList.remove('idx');

/* ---------- writing by hand ---------- */
// A stylus writes wherever the page is empty, and a finger scrolls. Without a stylus, "Write by hand" lets a finger or the mouse draw.
let penning = false, nib = 0, wet = null, past = [], ahead = [], apart = false; const room = $('lines'), film = $('wet');
const GLYPH = { p: '<path d="M4 20l1-5L16 4l4 4L9 19z M14 6l4 4"/>', h: '<path d="M7 14l8-9 5 4-8 9H7z M4 21h9"/>', e: '<path d="M8 19l-4-4L14 5l6 6-8 8z M10 9l6 6 M8 19h12"/>', undo: '<path d="M9 6L4 11l5 5 M4 11h10a5 5 0 0 1 0 10h-2"/>', redo: '<path d="M15 6l5 5-5 5 M20 11H10a5 5 0 0 0 0 10h2"/>' };
const glyph = k => svg(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[k]}</svg>`);
function tray() {
  const s = ink.pen(), k = s.tool === 'h' ? 'h' : 'p', tool = (t, name) => h('button', { type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(s.tool === t), onclick() { ink.setPen({ tool: t }); tray(); } }, glyph(t));
  const act = (g, name, on, fn) => h('button', { type: 'button', title: name, 'aria-label': name, disabled: on ? null : '', onclick: fn }, glyph(g));
  $('tray').replaceChildren(h('div', {}, tool('p', 'Pen'), tool('h', 'Highlighter'), tool('e', 'Rubber')),
    s.tool === 'e' ? h('div', {}, h('button', { type: 'button', class: 'text', onclick: rubAll, disabled: cur.blocks.some(b => b.i) ? null : '' }, 'Rub out all')) : h('div', {}, ...(k === 'h' ? ink.MARKS : ink.PENS).map(c => { const d = h('i'); d.style.background = `var(--${k === 'h' ? 'mark' : 'pen'}-${c})`; return h('button', { type: 'button', class: 'hue', 'aria-label': c, 'aria-pressed': String(s.c[k] === c), onclick() { ink.setPen({ c: { ...s.c, [k]: c } }); tray(); } }, d); })),
    s.tool === 'e' ? null : h('div', {}, ...['Thin', 'Medium', 'Thick'].map((n, i) => { const d = h('i'); d.style.cssText = `width:${[5, 9, 15][i]}px;height:${[5, 9, 15][i]}px;background:currentColor`; return h('button', { type: 'button', class: 'hue', 'aria-label': n, 'aria-pressed': String(s.z[k] === i), onclick() { ink.setPen({ z: { ...s.z, [k]: i } }); tray(); } }, d); })),
    h('div', {}, act('undo', 'Undo', past.length, () => rewind(past, ahead)), act('redo', 'Redo', ahead.length, () => rewind(ahead, past))),
    h('div', {}, cur.kind === 'win' && cur.blocks.some(b => b.i) ? h('button', { type: 'button', class: 'text', 'aria-pressed': String(apart), onclick() { apart = !apart; tray(); } }, 'Next win') : null,
      h('button', { type: 'button', class: 'text', 'aria-pressed': String(s.finger), onclick() { ink.setPen({ finger: !s.finger }); tray(); } }, 'Finger draws'), h('button', { type: 'button', class: 'text', onclick: () => pens(false) }, 'Done')));
}
function pens(on) { penning = on; document.body.classList.toggle('penning', on); $('tray').hidden = !on; $('hand').hidden = on; if (on) tray(); else apart = false; }
$('hand').onclick = () => { if (!ready) return; if (!ink.pen().met) ink.setPen({ finger: true }); document.activeElement?.blur?.(); pens(true); const r = room.getBoundingClientRect(); if (r.top > innerHeight * .6) room.scrollIntoView({ block: 'start' }); };

/* each change remembers the handwriting before and after it */
const copy = i => i && { ...i, s: [...i.s] };
function note(p, id, before, after) { past.push({ p, id, before, after }); if (past.length > 200) past.shift(); ahead = []; }
function rewind(from, to) {
  const c = from.pop(); if (!c) return; to.push({ p: c.p, id: c.id, before: c.after, after: c.before }); const p = c.p, k = p.blocks.findIndex(b => b.i?.id === c.id);
  if (!c.before) { if (k >= 0) p.blocks.splice(k, 1); } else if (k >= 0) p.blocks[k].i = copy(c.before); else p.blocks.splice(!solid(p.blocks.at(-1)) && !p.blocks.at(-1).t ? p.blocks.length - 1 : p.blocks.length, 0, { i: copy(c.before) });
  if (p === cur) { paint(); labels(); } changed(p); tray();
}
function rubAll() { for (const b of cur.blocks.filter(b => b.i)) note(cur, b.i.id, copy(b.i), null); cur.blocks = cur.blocks.filter(b => !b.i); paint(); labels(); changed(cur); tray(); }

/** Where the words of a block really end, leaving out the empty space it stretches into. */
function endOf(l) { if (!l.el) return l.box.getBoundingClientRect().bottom; const c = l.el.style, g = c.flexGrow, m = c.minHeight; c.flexGrow = 0; c.minHeight = 'var(--L)'; const y = l.el.getBoundingClientRect().bottom; c.flexGrow = g; c.minHeight = m; return y; }
/** Where a stroke that starts here belongs: a stretch of handwriting, 'new' for empty page, or null for typed words and taped-in things. */
function place(y) {
  for (const b of cur.blocks) if (b.i) { const r = b.svg.getBoundingClientRect(); if (y >= r.top && y < r.bottom) return b; }
  const l = cur.blocks.findLast(b => solid(b) || b.t.trim()); if (!l) return 'new'; if (l.i) return y >= l.box.getBoundingClientRect().top ? (apart ? 'new' : l) : null;
  return y >= endOf(l) - 3 ? 'new' : null;
}
/** Page position of a stretch of handwriting, or of the empty space where a new one will go. */
function origin(b) {
  if (b?.svg?.isConnected) { const r = b.svg.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / b.i.w, w: room.clientWidth - parseFloat(getComputedStyle(room).paddingLeft) }; }
  const r = room.getBoundingClientRect(), pad = parseFloat(getComputedStyle(room).paddingLeft), l = cur.blocks.findLast(b => solid(b) || b.t.trim()); const y = l ? endOf(l) : r.top;
  return { x: r.left + pad, y, k: 1, w: r.width - pad };
}
const at_ = (e, o) => [(e.clientX - o.x) / o.k, (e.clientY - o.y) / o.k, e.pointerType === 'pen' ? e.pressure || .3 : .5];
room.addEventListener('pointerdown', e => {
  const pencil = e.pointerType === 'pen'; if (!ready || (pencil && looks.stylus === 'text')) return;
  if (pencil) { nib = Date.now(); if (!ink.pen().met) ink.setPen({ met: true, finger: false }); }
  if (wet) { if (!pencil && wet.type === 'touch') dry(); return; }
  if (!pencil && !(penning && ink.pen().finger && e.isPrimary && !(e.button > 0))) return; if (e.target.closest('figure,button,a')) return;
  const b = place(e.clientY); if (!b) return; e.preventDefault(); if (document.activeElement?.closest?.('#lines')) document.activeElement.blur(); if (!penning) pens(true);
  const s = ink.pen(), rub = s.tool === 'e' || !!(e.buttons & 34), k = s.tool === 'h' ? 'h' : 'p'; if (rub && b === 'new') return;
  wet = { id: e.pointerId, type: e.pointerType, p: cur, b: b === 'new' ? null : b, rub, k, c: s.c[k], z: ink.WIDE[k][s.z[k]], pts: [], was: b === 'new' ? null : copy(b.i), base: null }; composing = true; try { room.setPointerCapture(e.pointerId); } catch {}
  film.width = innerWidth * devicePixelRatio; film.height = innerHeight * devicePixelRatio; film.style.color = `var(${ink.tone(wet)})`; wet.tone = getComputedStyle(film).color; trace(e);
});
function trace(e) {
  const o = wet.o = origin(wet.b); for (const v of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const q = at_(v, o), l = wet.pts.at(-1);
    if (wet.rub) { for (const s of ink.touched(wet.b.i, q[0], q[1], 9 / o.k)) { wet.b.i.s.splice(wet.b.i.s.indexOf(s), 1); wet.b.svg.querySelector(`[data-n="${s.n}"]`)?.remove(); wet.hit = true; } }
    else if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > .6) wet.pts.push(l ? [l[0] + (q[0] - l[0]) * .72, l[1] + (q[1] - l[1]) * .72, q[2]] : q);
  }
  if (!wet.rub && !wet.due) wet.due = requestAnimationFrame(show_);
}
function show_() { if (!wet) return; wet.due = 0; const x = film.getContext('2d'), o = wet.o, d = devicePixelRatio; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, film.width, film.height); x.setTransform(d * o.k, 0, 0, d * o.k, d * o.x, d * o.y); x.globalAlpha = wet.k === 'h' ? .55 : 1; x.fillStyle = wet.tone; x.fill(new Path2D(ink.shape(wet.pts, wet.z, wet.k === 'h'))); }
function dry() { if (wet?.due) cancelAnimationFrame(wet.due); wet = null; composing = false; film.width = 0; }
room.addEventListener('pointermove', e => { if (e.pointerType === 'pen') nib = Date.now(); if (wet?.id === e.pointerId) { e.preventDefault(); trace(e); } });
function lift(e) {
  if (wet?.id !== e.pointerId) return; if (e.pointerType === 'pen') nib = Date.now(); const w = wet, p = w.p; if (e.type === 'pointerup') trace(e); else if (e.pointerType === 'pen') room.style.touchAction = 'none';
  if (p !== cur || (e.type === 'pointercancel' && w.pts.length < 9 && !w.hit)) return dry();
  if (w.rub) { if (w.hit) { const i = w.b.i; note(p, i.id, w.was, i.s.length ? copy(i) : null); if (!i.s.length) paint(); labels(); changed(p); tray(); } return dry(); }
  const s = { n: newId(), k: w.k, c: w.c, z: w.z, p: ink.encode(w.pts) }; let b = w.b; const made = !b, wide = Math.round(w.o.w);
  if (made) { b = { i: { id: newId(), w: wide, h: LH, s: [] } }; const l = p.blocks.at(-1); p.blocks.splice(l && !solid(l) && !l.t.trim() ? p.blocks.length - 1 : p.blocks.length, 0, b); apart = false; }
  const i = b.i; if (!made && w.o.k > .995 && wide > i.w) i.w = wide; i.s.push(s); i.h = Math.max(i.h, Math.ceil((ink.lowest({ s: [s] }) + 4) / LH) * LH);
  if (made) { paint(); labels(); } else { ink.fitTo(b.svg, i); ink.add(b.svg, s); } note(p, i.id, w.was, copy(i)); dry(); changed(p); tray();
}
room.addEventListener('pointerup', lift); room.addEventListener('pointercancel', lift);
/* the pen must not scroll the page or open the keyboard, and a resting palm must not either */
let two = 0; room.addEventListener('touchstart', e => { if (wet || Date.now() - nib < 500) e.preventDefault(); if (e.touches.length === 2) { if (wet?.type === 'touch') dry(); two = e.touches[0].clientY + e.touches[1].clientY; } }, { passive: false });
room.addEventListener('touchmove', e => { if (wet) e.preventDefault(); else if (penning && ink.pen().finger && e.touches.length === 2) { const y = e.touches[0].clientY + e.touches[1].clientY; scrollBy(0, (two - y) / 2); two = y; } }, { passive: false });
room.addEventListener('contextmenu', e => { if (wet || Date.now() - nib < 900) e.preventDefault(); });
addEventListener('keydown', e => { if (penning && (e.ctrlKey || e.metaKey) && !e.target.closest('textarea,input') && /^[zy]$/i.test(e.key)) { e.preventDefault(); /y/i.test(e.key) || e.shiftKey ? rewind(ahead, past) : rewind(past, ahead); } });

/* ---------- toast ---------- */
let toastT;
function toast(msg, act, fn, ms = 7000) { const t = $('toast'), b = t.lastElementChild; t.firstElementChild.textContent = msg; b.hidden = !act; b.textContent = act || ''; b.onclick = () => { t.hidden = true; fn(); }; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }

/* ---------- taping things in ---------- */
let queue = Promise.resolve();
const EXT = { heic: 'image', heif: 'image', mov: 'video', mkv: 'video', '3gp': 'video', m4a: 'audio', opus: 'audio', amr: 'audio', aac: 'audio', flac: 'audio' };
const kindOf = f => /^(image|video|audio)\//.exec(f.type)?.[1] || EXT[f.name?.split('.').pop().toLowerCase()] || 'file';
/** Photos over 4 MB, or in a format browsers can't show, become a JPEG of up to 2560 px. Everything else is kept exactly as it is. */
async function prepare(file, kind) {
  if (file.size > 1e9) throw new Error('That file is over 1 GB. Put it in Drive yourself and paste its link here.');
  if (kind !== 'image' || (/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type) && (file.size < 4194304 || /gif|svg/.test(file.type)))) return { blob: file, kind };
  let b; try { b = await createImageBitmap(file); } catch { return { blob: file, kind: 'file' }; }
  const k = Math.min(1, 2560 / Math.max(b.width, b.height)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); return blob && blob.size < file.size ? { blob, kind } : { blob: file, kind };
}
const trash = ids => ids.length && store.set('journal-trash', [...new Set([...store.get('journal-trash', []), ...ids])]), untrash = ids => store.set('journal-trash', store.get('journal-trash', []).filter(x => !ids.includes(x)));
async function emptyTrash() { for (const id of store.get('journal-trash', [])) { await media.remove(id); untrash([id]); } }
let binT;
function takeOut(p, b) {
  const i = p.blocks.indexOf(b); p.blocks.splice(i, 1); if (p === cur) { paint(); labels(); } if (!b.f) return; changed(p); trash([b.f.id]); clearTimeout(binT); binT = setTimeout(emptyTrash, 7500);
  toast('Taken out.', 'Put it back', () => { untrash([b.f.id]); p.blocks.splice(Math.min(i, p.blocks.length), 0, b); if (p === cur) paint(); changed(p); });
}
function tape(files) {
  if (!ready || !files.length) return; const p = cur; document.body.classList.remove('idx');
  const add = [...files].map(file => { const f = { name: file.name || 'Screenshot.png', kind: kindOf(file), size: file.size }; if (/^image\.(png|jpe?g)$/.test(f.name)) f.name = 'Screenshot.png'; return { up: f, file }; });
  const i = spot ? p.blocks.indexOf(spot.b) : -1;
  if (i < 0) p.blocks.splice(p.blocks.at(-1).t ? p.blocks.length : p.blocks.length - 1, 0, ...add);
  else { const b = spot.b, n = p.kind === 'win' ? b.t.length : spot.n, a = b.t.slice(0, n).replace(/\n$/, ''), z = b.t.slice(n).replace(/^\n/, ''); p.blocks.splice(i, 1, ...(a ? [{ t: a }] : []), ...add, ...(z || p.kind !== 'win' ? [{ t: z }] : [])); }
  tidy(p); const after = p.blocks[p.blocks.indexOf(add.at(-1)) + 1]; paint(); if (matchMedia('(hover:hover)').matches) caret(after, 0); if (i >= 0) changed(p);
  for (const b of add) queue = queue.then(async () => {
    const f = b.up; if (!p.blocks.includes(b)) return;
    try {
      const r = await prepare(b.file, f.kind), id = newId() + newId(), m = await media.add(id, r.blob, f.name);
      b.f = { id, name: f.name, kind: r.kind, size: m.size }; delete b.up; delete b.file; if (p.blocks.includes(b)) changed(p); else { trash([id]); emptyTrash(); }
    } catch (e) { f.err = e?.name === 'QuotaExceededError' ? 'This device is out of space.' : /^That/.test(e?.message) ? e.message : 'This file couldn’t be read. Try adding it again.'; }
    if (p === cur) { const a = document.activeElement, k = p.blocks.find(x => x.el && x.el === a), n = a?.selectionStart; paint(); if (k) caret(k, n); }
  });
}
$('clip').onclick = () => { if (!ready) return; lock.passing(); $('file').click(); }; $('file').onchange = e => { tape([...e.target.files]); e.target.value = ''; };
addEventListener('paste', e => { if (e.defaultPrevented || $('view').open) return; const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); tape(f); } });
addEventListener('dragover', e => { e.preventDefault(); if ([...e.dataTransfer.types].includes('Files')) $('page').classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('page').classList.remove('over'); });
addEventListener('drop', e => { $('page').classList.remove('over'); if (e.dataTransfer.files.length) { e.preventDefault(); tape([...e.dataTransfer.files]); } });

/* ---------- tearing out, coming true ---------- */
$('tear').onclick = async () => {
  const p = cur, copy = serial(p); p.torn = true; clearTimeout(p.timer); await p.saving;
  try { await pages.remove(p.id); } catch { p.torn = false; return toast('That page didn’t tear out. Try again.'); }
  docs.delete(p.id); work.delete(p.id); hold(p, false); const ids = p.blocks.filter(b => b.f).map(b => b.f.id); trash(ids); clearTimeout(binT); binT = setTimeout(emptyTrash, 7500);
  if (p.kind === 'wish') at.wish = ''; if (cur === p) open();
  toast('Page torn out.', 'Put it back', async () => { untrash(ids); try { docs.set(p.id, await pages.put(p.id, { ...copy, updatedAt: Date.now() }, null)); } catch { toast('That didn’t go back in. Try again.', 'Try again', $('toast').lastElementChild.onclick); return; } work.delete(p.id); if (p.kind === 'wish') at.wish = p.id; if (seg === p.kind) open(); });
};
$('true').onclick = () => {
  const p = cur; p.doneOn = p.doneOn ? '' : today(); paint(); labels(); changed(p); index();
  if (p.doneOn) toast('It came true.', 'Write it in little wins', () => { const id = 'p-win-' + today(), w = build('win').get(id) || fresh('win', id, today()); w.blocks = [...w.blocks.filter(b => solid(b) || b.t), { t: 'It came true: ' + (words(p)[0] || 'a wish of mine').split('\n')[0] }]; changed(w); toast('Written in today’s little wins.', '', null, 3000); });
};

/* ---------- index page ---------- */
const rnd = s => { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; };
const spark = (x, y, r, f) => `<path fill="${f}" d="M${x} ${y - r}Q${x + r * .14} ${y - r * .14} ${x + r} ${y}Q${x + r * .14} ${y + r * .14} ${x} ${y + r}Q${x - r * .14} ${y + r * .14} ${x - r} ${y}Q${x - r * .14} ${y - r * .14} ${x} ${y - r}"/>`;
function jar(n) {
  const C = ['#ffd23f', '#1f8a8c', '#ff8763', '#d6336c', '#5b8def', '#7ac74f'], J = 'M952 128h140q0 14 14 26 14 14 14 32v106q0 20-20 20H944q-20 0-20-20V186q0-18 14-32 14-12 14-26z'; let m = '';
  for (let i = 0, y = 0, x = 0; i < Math.min(n, 70); i++) { const cx = 949 + (y % 2 ? 10.5 : 0) + x * 21, cy = 298 - y * 18; m += `<circle cx="${cx}" cy="${cy}" r="10.5" fill="${C[(i * 7 + y * 3) % 6]}"/><circle cx="${cx - 3.5}" cy="${cy - 3.5}" r="3" fill="#fff" opacity=".7"/>`; if (++x >= (y % 2 ? 7 : 8)) x = 0, y++; }
  return `<svg class="pic jar" viewBox="900 100 244 226" aria-hidden="true"><ellipse cx="1022" cy="314" rx="112" ry="8" fill="#0002"/><path d="${J}" fill="light-dark(#e6f3f6,#3b4550)"/>${m}<path d="${J}" fill="none" stroke="light-dark(#3a7f8c,#a9d3dc)" stroke-width="4"/><path d="M938 196v84" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/><path d="M940 110h164v22H940z" fill="#1f8a8c"/><path d="M940 110h164v7H940z" fill="#53b9b7"/></svg>`;
}
function sky(list) {
  let s = ''; const r0 = rnd('sky'); for (let i = 0; i < 45; i++) s += `<circle cx="${(r0() * 480).toFixed()}" cy="${(r0() * 150).toFixed()}" r="${(.6 + r0()).toFixed(1)}" fill="#fff" opacity=".55"/>`;
  list.slice(0, 48).forEach((p, i) => { const r = rnd(p.id), c = i % 8, x = 26 + (c * 3 % 8) * 46 + r() * 22, y = 26 + (Math.floor(i / 8) * 41 + c * 53 % 104 + r() * 14) % 118; s += p.doneOn ? `<circle cx="${x}" cy="${y}" r="20" fill="#ffd66b" opacity=".22"/>` + spark(x, y, 16, '#ffd66b') : spark(x, y, 11, '#fff'); });
  return `<svg class="pic sky" viewBox="0 0 480 220" aria-hidden="true"><path fill="#2c1941" d="M0 0h480v220H0z"/><circle cx="430" cy="48" r="26" fill="#ffc7dd"/><circle cx="420" cy="42" r="22" fill="#2c1941"/>${s}<path d="M0 182l70-34 60 28 78-42 74 46 72-36 62 28 64-30v78H0z" fill="#4b2a63"/><path d="M0 204q100-26 210-8t270-10v34H0z" fill="#1c0f2c"/></svg>`;
}
let idxT; const index = () => { clearTimeout(idxT); idxT = setTimeout(drawIndex, 30); };
function drawIndex() {
  const all = listOf(seg), t = today(), q = $('find').value.trim().toLowerCase(), top = $('top');
  if (seg === 'daily') {
    const [y, m] = month.split('-').map(Number), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, has = new Set(all.map(p => p.date));
    const mv = k => { month = iso(new Date(y, m - 1 + k, 1)).slice(0, 7); drawIndex(); $(k < 0 ? 'mprev' : 'mnext').focus(); };
    const a = document.activeElement?.id;
    top.replaceChildren(h('div', { class: 'mon' }, h('button', { id: 'mprev', 'aria-label': 'Previous month', onclick: () => mv(-1) }, '‹'), h('h2', {}, new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })), h('button', { id: 'mnext', 'aria-label': 'Next month', onclick: () => mv(1) }, '›')),
      h('div', { class: 'cal' }, ...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => h('span', {}, d)), ...Array.from({ length: first }, () => h('span')), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => { const d = month + '-' + pad(i + 1); return h('button', { class: (has.has(d) ? 'has ' : '') + (d === t ? 'now' : ''), disabled: d > t ? '' : null, 'aria-label': nice(d) + (has.has(d) ? ', written' : ''), 'aria-current': d === at.daily ? 'page' : null, onclick: () => go(d, true) }, i + 1); })));
    if (/^m(prev|next)$/.test(a)) $(a).focus();
    let s = 0, d = has.has(t) ? t : plus(t, -1); while (has.has(d)) s++, d = plus(d, -1);
    $('say').textContent = !ready ? '' : s > 1 ? `Written ${s} days in a row.` : s ? '' : 'Tap any day to turn to its page.';
  } else if (seg === 'win') {
    const n = all.filter(p => p.date.slice(0, 7) === t.slice(0, 7)).reduce((a, p) => a + tally(p), 0), sum = all.reduce((a, p) => a + tally(p), 0);
    top.replaceChildren(h('h2', {}, count(n, 'little win', 'little wins') + ' this month'), svg(jar(n))); $('say').textContent = !ready ? '' : sum > n ? `${sum} since you started.` : n ? '' : 'Write one on the page and a marble drops in.';
  } else { const n = all.filter(p => p.doneOn).length; top.replaceChildren(h('h2', {}, 'My sky'), svg(sky(all))); $('say').textContent = !ready ? '' : !all.length ? 'Each page you write lights a star.' : count(all.length - n, 'star', 'stars') + ' still waiting' + (n ? `, ${n} came true.` : '.'); }
  const hit = all.filter(p => !q || (words(p).join(' ') + ' ' + p.blocks.map(b => b.f?.name || '').join(' ') + (p.date ? ' ' + nice(p.date) : '')).toLowerCase().includes(q)), show = seg === 'wish' ? hit : hit.slice(0, q ? 60 : 8);
  $('find').hidden = !all.length;
  $('toc').replaceChildren(...show.map(p => { const w = words(p), i = q ? w.join(' ').toLowerCase().indexOf(q) : 0, txt = w.join(' ').replace(/\s+/g, ' '); return h('li', {}, h('button', { 'aria-current': p.id === cur?.id ? 'page' : null, onclick: () => go(seg === 'wish' ? p.id : p.date) }, seg === 'wish' ? h('b', { class: p.doneOn ? 'st' : '' }, p.doneOn ? '★ true' : 'p. ' + (all.indexOf(p) + 1)) : h('b', {}, short(p.date)), h('span', {}, (i > 24 ? '…' + txt.slice(i - 16) : txt).slice(0, 120) || (p.blocks.some(b => b.i) ? 'Written by hand' : p.blocks.some(b => b.f) ? count(p.blocks.filter(b => b.f).length, 'thing', 'things') + ' taped in' : MOODS[p.mood]?.[0] || '')))); }), ...(q && !show.length ? [h('li', {}, 'Nothing with that word yet.')] : []));
  $('backup').hidden = !docs.size;
}
$('find').oninput = index;

/* ---------- photo viewer ---------- */
let set = [], ph = 0;
const look = (l, i) => { set = l; ph = i; address(l[i]).then(u => $('viewimg').src = u, () => {}); $('viewimg').alt = l[i].name; $('vprev').hidden = $('vnext').hidden = l.length < 2; if (!$('view').open) $('view').showModal(); };
const step = k => set.length > 1 && look(set, (ph + k + set.length) % set.length);
$('vprev').onclick = () => step(-1); $('vnext').onclick = () => step(1); $('shut').onclick = () => $('view').close();
$('view').onkeydown = e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };

/* ---------- divider tabs ---------- */
const HASH = { daily: 'daily', win: 'wins', wish: 'manifestation' }, SEGS = Object.keys(HASH);
function show(s, focusTab, write) {
  if (cur) flush(cur); seg = s; document.body.dataset.seg = s; tint(); $('find').value = '';
  for (const b of document.querySelectorAll('nav button')) { const on = b.dataset.to === s; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focusTab) b.focus(); }
  open(write, 1);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => { document.body.classList.remove('idx'); const s = b.dataset.to; if (s === seg) { if (s !== 'wish') at[s] = today(); return open(true); } show(s, false, matchMedia('(hover:hover)').matches); location.hash = HASH[s]; };
document.querySelector('nav').onkeydown = e => { const k = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (k) { const s = SEGS[(SEGS.indexOf(seg) + k) % 3]; show(s, true); location.hash = HASH[s]; } };
const fromHash = () => SEGS.find(k => '#' + HASH[k] === location.hash);
addEventListener('hashchange', () => { const s = fromHash() || 'daily'; if (s !== seg) show(s); });

/* ---------- copies ---------- */
$('backup').onclick = async () => {
  const part = (s, name) => { const l = listOf(s); if (s !== 'wish') l.reverse(); return l.length ? `# ${name}\n\n` + l.map((p, i) => `## ${p.date ? nice(p.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Page ' + (i + 1)}\n` + (p.mood != null ? `Mood: ${MOODS[p.mood][0]}\n` : '') + (p.doneOn ? `Came true: ${long(p.doneOn)}\n` : '') + '\n' + p.blocks.filter(b => solid(b) || b.t).map(b => b.f ? `[${b.f.name}]` : solid(b) ? '[handwriting]' : s === 'win' ? '- ' + b.t.replace(/\n/g, '\n  ') : b.t).join('\n') + '\n').join('\n') : ''; };
  const text = [part('daily', 'Daily update'), part('win', 'Little wins'), part('wish', 'Manifestation')].filter(Boolean).join('\n'), u = URL.createObjectURL(new Blob([text], { type: 'text/plain' })), a = h('a', { href: u, download: 'My journal ' + today() + '.txt' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000);
};

/* ---------- Google Drive: the button at the top, and its panel ---------- */
const box = $('panel'), clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
let was = '';
drive.watch(s => {
  const b = $('drive'), t = { setup: 'Set up Google Drive', need: s.email ? 'Tap to connect to Drive' : 'Connect to Google Drive', ok: 'Saved to Drive', away: 'Offline, saved on this device', stop: 'Drive needs a look', other: 'Different Google account', off: 'Google Drive' };
  const quiet = s.at === 'busy' && !s.left; if (!quiet) b.textContent = s.at === 'busy' ? 'Saving to Drive…' + (s.part ? ' ' + Math.round(s.part * 100) + '%' : '') : t[s.at];
  b.className = s.at === 'ok' || s.at === 'busy' ? 'fine' : s.at === 'away' ? 'calm' : 'ask';
  if (s.at === 'ok' && was !== 'ok') { [...waiting].forEach(f => f()); if (box.open && box.dataset.at !== 'ok') { box.close(); toast('Connected. Your journal is now kept in your Drive.', '', null, 4000); } }
  if ((s.at === 'need' && s.why && was !== 'need') || (s.at === 'other' && was !== 'other')) panel(s.at);
  $('why').textContent = s.why; $('why').hidden = !s.why; $('who').textContent = s.email; $('whonew').textContent = drive.state.other || ''; $('whoold').textContent = s.email;
  $('lastsync').textContent = s.last ? 'Last saved to Drive ' + (iso(new Date(s.last)) === today() ? 'today' : 'on ' + short(iso(new Date(s.last)))) + ' at ' + clock(s.last) + '.' : '';
  $('room').textContent = s.space?.limit ? `Google storage: ${size(s.space.used)} of ${size(s.space.limit)} used` : s.at === 'setup' || s.at === 'need' ? 'Your pages are on this device only until Drive is connected.' : '';
  was = s.at === 'busy' ? was : s.at;
});
function panel(at = drive.state.at) {
  at = at === 'busy' || at === 'away' ? 'ok' : at === 'off' ? 'setup' : at; box.dataset.at = at;
  for (const e of box.querySelectorAll('[data-for]')) e.hidden = !e.dataset.for.split(' ').includes(at);
  if (!box.open) box.showModal();
}
$('drive').onclick = () => { const s = drive.state; lock.passing(); if (s.at === 'need' && s.email && !s.why) drive.connect(); else panel(); };
$('origin').textContent = location.origin; $('address').textContent = appUrl;
for (const b of box.querySelectorAll('[data-copy]')) b.onclick = async () => { try { await navigator.clipboard.writeText($(b.dataset.copy).textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren($(b.dataset.copy)); b.textContent = 'Press copy'; } setTimeout(() => b.textContent = 'Copy', 2000); };
$('idform').onsubmit = e => { e.preventDefault(); const v = $('cid').value.trim(); if (!validId(v)) { $('idbad').hidden = false; return; } $('idbad').hidden = true; setClientId(v); arrive(); panel('need'); };
$('go').onclick = () => { lock.passing(); drive.connect(); }; $('gohere').onclick = () => drive.connectHere(); $('syncnow').onclick = () => { drive.sync(); box.close(); };
$('useold').onclick = () => drive.useAccount(false); $('usenew').onclick = () => { box.close(); drive.useAccount(true); };
$('unlink').onclick = () => { drive.forget(); box.close(); }; $('redo').onclick = () => { $('cid').value = clientId(); panel('setup'); }; $('panelshut').onclick = () => box.close();
$('phone').onclick = async () => { const url = appUrl + '#setup=' + clientId(); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'My journal', url }); else { await navigator.clipboard.writeText(url); $('phone').textContent = 'Link copied. Send it to your other device'; } } catch (e) { if (e.name !== 'AbortError') { $('phonelink').textContent = url; $('phonelink').hidden = false; } } };

/* ---------- installing, and working offline ---------- */
let offer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('app').hidden = false; });
addEventListener('appinstalled', () => { $('app').hidden = true; });
$('app').onclick = async () => { offer?.prompt(); await offer?.userChoice; offer = null; $('app').hidden = true; };
if ('serviceWorker' in navigator) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => had && toast('The journal has been updated.', 'Reload', async () => { work.forEach(flush); await Promise.all([...work.values()].map(p => p.saving)); location.reload(); }, 60000)); }

/* ---------- settings ---------- */
const dot = c => { const e = h('span', { class: 'dot' }); e.style.background = c; return e; };
function choices() {
  const group = (id, key, all, make) => $('o-' + id).replaceChildren(...Object.entries(all).map(([k, v]) => { const b = h('button', { type: 'button', 'aria-pressed': String(looks[key] === k), onclick: async () => { await change({ [key]: k }); choices(); $('o-' + id).querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); } }, ...[make(v, k)].flat()); if (key === 'font') b.style.fontFamily = v[1]; return b; }));
  group('font', 'font', FONTS, v => v[0]); group('size', 'size', SIZES, v => v[0]); group('page', 'page', PAGES, v => v); group('stylus', 'stylus', STYLUS, v => v); group('mode', 'mode', MODES, (v, k) => k === 'auto' && !matchMedia('(pointer:coarse)').matches ? 'Same as computer' : v);
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark' || (looks.mode === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
  group('ink', 'ink', INKS, v => [dot(v[dark ? 2 : 1]), v[0]]); group('paper', 'paper', PAPERS, v => [dot(v[dark ? 3 : 1]), v[0]]); group('cover', 'cover', COVERS, v => v[1] ? [dot(v[1].split('|')[dark ? 1 : 0]), v[0]] : v[0]);
  const own = looks.ink?.[0] === '#', pick = h('input', { type: 'color', 'aria-label': 'Your own ink colour', onchange: async e => { await change({ ink: e.target.value }); choices(); } }); pick.value = own ? looks.ink : '#1b3272'; $('o-ink').append(h('label', { class: own ? 'on' : '' }, pick, 'My own'));
  for (const k of ['margin', 'rings']) { $('o-' + k).checked = looks[k]; $('o-' + k).onchange = e => change({ [k]: e.target.checked }); }
}
async function lockView(show = '') {
  const on = lock.isOn(), s = lock.settings(); $('lockoff').hidden = on || !!show; $('pinform').hidden = show !== 'pin'; $('codeshow').hidden = show !== 'code'; $('lockset').hidden = !on || !!show; $('pinbad').textContent = $('touchbad').textContent = ''; $('pin1').value = $('pin2').value = '';
  if (!on || show) return; $('touch').checked = s.touch; $('touchrow').hidden = !(s.touch || await lock.canTouch());
  $('o-wait').replaceChildren(...Object.entries(lock.WAITS).map(([k, v]) => h('button', { type: 'button', 'aria-pressed': String(s.wait === +k), onclick() { lock.setWait(k); lockView(); } }, v)));
}
$('gear').onclick = () => { choices(); lockView(); $('settings').showModal(); $('settings').scrollTop = 0; }; $('setshut').onclick = () => $('settings').close(); $('lookreset').onclick = async () => { await reset(); choices(); };
$('lockon').onclick = () => { lockView('pin'); $('pin1').focus(); }; $('pincancel').onclick = () => lockView();
$('pinform').onsubmit = async e => { e.preventDefault(); const a = $('pin1').value, b = $('pin2').value; if (!/^\d{4,8}$/.test(a)) return $('pinbad').textContent = 'Use 4 to 8 digits.'; if (a !== b) return $('pinbad').textContent = 'The two PINs don’t match.'; if (/^(\d)\1+$|^(0123|1234|2345|3456|4567|5678|6789)\d*$/.test(a)) return $('pinbad').textContent = 'That one is easy to guess. Pick another.'; $('code').textContent = await lock.setPin(a); lockView('code'); $('codeshow').scrollIntoView({ block: 'center' }); };
$('codecopy').onclick = async () => { try { await navigator.clipboard.writeText($('code').textContent); $('codecopy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('code')); } }; $('codedone').onclick = () => { $('code').textContent = ''; $('codecopy').textContent = 'Copy'; lockView(); };
$('touch').onchange = async e => { try { await lock.setTouch(e.target.checked); $('touchbad').textContent = ''; } catch { e.target.checked = false; $('touchbad').textContent = 'That didn’t work on this device. Your PIN still works.'; } };
$('locknow').onclick = () => { $('settings').close(); lock.shut(); };
$('pinchange').onclick = async () => { if (await lock.confirm('Enter your PIN now')) { lockView('pin'); $('pin1').focus(); } };
$('lockstop').onclick = async () => { if (await lock.confirm('Enter your PIN to turn off the lock')) { lock.turnOff(); lockView(); } };
lock.onForgot(async how => {
  if (how === 'code') { choices(); lockView('pin'); $('settings').showModal(); $('pinform').scrollIntoView({ block: 'center' }); $('pinbad').textContent = 'Choose a new PIN. Your old one stops working when you save.'; return; }
  const n = await unsent(); $('wipesay').textContent = (n ? `Careful: ${count(n, 'page or file has', 'pages or files have')} not been saved to Google Drive yet and will be lost for good. ` : 'Everything on this device is also in your Google Drive. ') + 'This removes the journal, its PIN and its Drive connection from this device. To bring your pages back, open your set-up link again and connect to Drive.'; $('wipe').showModal();
});
$('wipeno').onclick = () => $('wipe').close(); $('wipeyes').onclick = async () => { $('wipeyes').disabled = true; for (const p of work.values()) { clearTimeout(p.timer); p.torn = true; } await wipe(); location.replace(appUrl); };
onLook(() => { if (penning) tray(); if (cur) document.querySelectorAll('#lines textarea').forEach(fit); snap.disconnect(); document.querySelectorAll('.stuck>div').forEach(e => snap.observe(e)); });

/* ---------- opening the journal ---------- */
await apply(); if (lock.isOn()) { const opened = lock.shut(); document.body.classList.remove('wait'); await opened; } else document.body.classList.remove('wait');
arrive();
docs = await pages.all().catch(() => null);
if (!docs) status('This browser is blocking storage, perhaps in a private window. Open the journal in a normal one.');
else {
  ready = true;
  for (const [id, u] of Object.entries(store.get('journal-unsaved', {}))) { if ((docs.get(id)?.updatedAt || 0) < u.updatedAt) docs.set(id, await pages.put(id, u, docs.get(id) || null)); hold({ id }, false); }
  emptyTrash().catch(() => {});
}
pages.watch(function news(m) {
  if (composing) return setTimeout(async () => news(await pages.all()), 800);
  docs = m;
  for (const [id, p] of work) { const now = docs.get(id); if (now) bring(p, now); else if (p.seen && !p.dirty && !p.saving && !p.torn) { work.delete(id); if (p === cur) { if (p.kind === 'wish') at.wish = ''; open(); } } }
  for (const [id, p] of work) if (p !== cur && !p.dirty && !p.saving && !p.blocks.some(b => b.up)) work.delete(id);
  if (cur) labels(); index();
});
let last = today(); setInterval(() => { if (today() !== last) { if (at.daily === last && seg === 'daily' && !full(cur)) { at.daily = today(); open(); } last = today(); if (at.win !== last && seg !== 'win') at.win = last; index(); } }, 30000);
show(fromHash() || 'daily');
