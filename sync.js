// Where the journal is kept. Every page and file is saved on this device first, in IndexedDB, so writing works
// with no internet. When Google Drive is connected, the same things are copied to a "My journal" folder there,
// and changes from your other devices are brought in. The app asks only for the drive.file permission: it can
// reach the files it made, and nothing else in the Drive.

/* ---------- joining two versions of a page ---------- */
const text = b => 't' in b, itemKey = b => b.f ? 'f:' + b.f.id : b.i ? 'i:' + b.i.id : text(b) ? 't:' + b.t : 'o:' + JSON.stringify(b);
const split = d => (d?.blocks || []).flatMap(b => !text(b) ? [b.f ? { f: b.f } : b] : d.kind === 'win' ? [{ t: b.t }] : b.t.split('\n').map(t => ({ t })));
function gather(items, kind) {
  const out = [];
  for (const i of items) { const l = out.at(-1); if (text(i) && kind !== 'win' && l && text(l)) l.t += '\n' + i.t; else out.push({ ...i }); }
  return out.filter(b => !text(b) || b.t);
}
function pairs(a, b) { // longest common run of items, as index pairs
  const n = a.length, m = b.length, w = m + 1, L = new Uint32Array((n + 1) * w), A = a.map(itemKey), B = b.map(itemKey), out = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = A[i] === B[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) if (A[i] === B[j]) out.push([i++, j++]); else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) i++; else j++;
  return out;
}
/** Handwriting is joined stroke by stroke: what either side wrote stays, and what either side rubbed out goes. */
function joinInk(id, ...sides) {
  const [b, m, t] = sides.map(d => d?.blocks.find(x => x.i?.id === id)?.i); if (!m || !t) return m || t;
  const had = new Set(b?.s.map(s => s.n)), M = new Set(m.s.map(s => s.n)), T = new Set(t.s.map(s => s.n));
  return { ...m, w: Math.max(m.w, t.w), h: Math.max(m.h, t.h), s: [...m.s.filter(s => T.has(s.n) || !had.has(s.n)), ...t.s.filter(s => !M.has(s.n) && !had.has(s.n))] };
}
const same = (a, b) => a.length === b.length && a.every((x, i) => itemKey(x) === itemKey(b[i]));
/** Three-way join. `base` is the last version both sides had (or null). Nothing written on either side is dropped. */
export function merge(base, mine, theirs) {
  if (!mine) return theirs; if (!theirs) return mine;
  const b = split(base), m = split(mine), t = split(theirs), M = new Map(pairs(b, m)), T = new Map(pairs(b, t)), out = [];
  let i = 0, j = 0, k = 0;
  const join = (B, X, Y) => {
    if (same(X, B)) return out.push(...Y); if (same(Y, B) || same(X, Y)) return out.push(...X);
    const holds = (l, x) => l.some(y => !text(x) ? itemKey(y) === itemKey(x) : text(y) && (y.t === x.t || (x.t && y.t.startsWith(x.t))));
    const left = X.filter(x => !Y.some(y => text(x) && text(y) && x.t && y.t !== x.t && y.t.startsWith(x.t)));
    out.push(...left, ...Y.filter(y => !holds(left, y)));
  };
  for (let n = 0; n < b.length; n++) if (M.has(n) && T.has(n)) { join(b.slice(i, n), m.slice(j, M.get(n)), t.slice(k, T.get(n))); out.push(b[n]); i = n + 1; j = M.get(n) + 1; k = T.get(n) + 1; }
  join(b.slice(i), m.slice(j), t.slice(k));
  const pick = f => (mine[f] ?? null) !== (base?.[f] ?? null) ? mine[f] : theirs[f], seen = new Set();
  return { ...theirs, ...mine, mood: pick('mood') ?? null, doneOn: pick('doneOn') || '', createdAt: Math.min(mine.createdAt, theirs.createdAt), updatedAt: Math.max(mine.updatedAt, theirs.updatedAt) + 1,
    blocks: gather(out, mine.kind).filter(x => text(x) || (!seen.has(itemKey(x)) && seen.add(itemKey(x)))).map(x => x.i ? { i: joinInk(x.i.id, base, mine, theirs) } : x).filter(x => !x.i || x.i.s.length) };
}
const content = d => JSON.stringify([d.blocks, d.mood ?? null, d.doneOn || '']);

/* ---------- on this device ---------- */
const DB = new Promise((ok, no) => { const r = indexedDB.open('my-journal', 1); r.onupgradeneeded = () => { r.result.createObjectStore('pages', { keyPath: 'id' }); r.result.createObjectStore('media', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const all = async s => ask((await DB).transaction(s).objectStore(s).getAll()), get = async (s, id) => ask((await DB).transaction(s).objectStore(s).get(id));
/** Reads a record, lets `fn` change it, and writes it back with nothing in between. `fn` returns null to delete, undefined to leave alone. */
async function edit(s, id, fn) {
  const tx = (await DB).transaction(s, 'readwrite'), o = tx.objectStore(s), done = new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
  const next = fn(await ask(o.get(id))); if (next === null) o.delete(id); else if (next !== undefined) o.put(next); await done; return next;
}
const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem('mj-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('mj-' + k) : localStorage.setItem('mj-' + k, JSON.stringify(v)); } catch {} } };

const pageSubs = new Set(), statusSubs = new Set(), chan = 'BroadcastChannel' in self ? new BroadcastChannel('my-journal') : null;
async function pagesNow() { const m = new Map(); for (const r of await all('pages')) if (!r.deleted) m.set(r.id, r.data); return m; }
async function tell(others = true) { const m = await pagesNow(); pageSubs.forEach(f => f(m)); if (others) chan?.postMessage('pages'); }
if (chan) chan.onmessage = () => tell(false);

export const pages = {
  all: pagesNow, watch(f) { pageSubs.add(f); },
  /** Saves a page. `seen` is the stored version the writer started from, so that a newer one is joined, not overwritten. */
  async put(id, data, seen) {
    let out = data;
    await edit('pages', id, r => {
      const now = r && !r.deleted ? r.data : null;
      if (now && now.updatedAt !== seen?.updatedAt) out = merge(seen || null, data, now);
      if (r && out.updatedAt <= r.data.updatedAt) out = { ...out, updatedAt: r.data.updatedAt + 1 };
      return { ...r, id, data: out, dirty: true, deleted: false };
    });
    chan?.postMessage('pages'); soon(); return out;
  },
  async remove(id) { await edit('pages', id, r => !r ? undefined : r.driveId || r.syncedU ? { ...r, deleted: true, dirty: true } : null); chan?.postMessage('pages'); soon(); }
};
export const media = {
  async add(id, blob, name) { await edit('media', id, () => ({ id, blob, name, type: blob.type, size: blob.size, dirty: true })); navigator.storage?.persist?.().catch(() => {}); soon(1500); return { id, size: blob.size }; },
  async remove(id) { await edit('media', id, r => r?.driveId || !r ? { ...r, id, blob: null, deleted: true, dirty: true } : null); soon(); },
  /** The file itself: from this device, or from Drive the first time. */
  async open(id, step) {
    const r = await get('media', id); if (r?.blob) return r.blob;
    const driveId = r?.driveId || keep.get('files', {})[id]; if (!driveId) throw say(state.at === 'ok' ? 'later' : 'connect');
    if (!token()) throw say('connect');
    const res = await call(API + '/files/' + driveId + '?alt=media'), total = +res.headers.get('content-length') || 0, parts = []; let got = 0;
    for (const rd = res.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) step?.(got / total); }
    const blob = new Blob(parts, { type: r?.type || res.headers.get('content-type') || '' });
    if (blob.size < 60e6) await edit('media', id, o => o?.deleted ? undefined : { name: '', dirty: false, ...o, id, blob, driveId, type: blob.type, size: blob.size }).catch(() => {});
    return blob;
  },
  link: async id => { const d = (await get('media', id))?.driveId || keep.get('files', {})[id]; return d ? 'https://drive.google.com/file/d/' + d + '/view' : ''; },
  saved: async id => { const r = await get('media', id); return !!r?.blob; }
};

/** How many pages and files are on this device but not in Drive yet. */
export const unsent = async () => [...await all('pages'), ...await all('media')].filter(r => r.dirty).length;
/** Removes the journal from this device. The copy in Drive is not touched. */
export async function wipe() { clearTimeout(timer); again = false; keep.set('token', null); const d = await DB, tx = d.transaction(['pages', 'media'], 'readwrite'); tx.objectStore('pages').clear(); tx.objectStore('media').clear(); await new Promise(r => tx.oncomplete = tx.onabort = r); for (const k of Object.keys(localStorage)) if (/^(mj-|journal-)/.test(k)) localStorage.removeItem(k); }

/* ---------- signing in to Google ---------- */
const API = self.__driveApi || 'https://www.googleapis.com/drive/v3', UP = self.__driveUpload || 'https://www.googleapis.com/upload/drive/v3', SCOPE = 'https://www.googleapis.com/auth/drive.file';
const say = (code, message) => Object.assign(new Error(message || code), { code });
export const appUrl = location.origin + location.pathname.replace(/[^/]*$/, '');
export const clientId = () => keep.get('client', ''), setClientId = v => keep.set('client', v || null), validId = v => /^[\w-]+\.apps\.googleusercontent\.com$/.test(v);
const token = () => { const t = keep.get('token', null); return t && t.end > Date.now() + 60e3 ? t.t : null; };
const state = { at: 'off', why: '', email: keep.get('email', ''), space: keep.get('space', null), left: 0, last: keep.get('last', 0) };
const show = (at, why = '') => { state.at = at; state.why = why; statusSubs.forEach(f => f({ ...state })); };
export const drive = {
  watch(f) { statusSubs.add(f); f({ ...state }); }, get state() { return { ...state }; }, sync: () => run(), connect, connectHere, useAccount, forget
};
let gis; const loadGis = () => gis ||= new Promise((ok, no) => { if (self.google?.accounts?.oauth2) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { gis = null; no(say('offline', 'Google’s sign-in didn’t load. Check your internet.')); }; document.head.append(s); });
async function got(t, seconds) { keep.set('token', { t, end: Date.now() + seconds * 1000 }); await run(); }
/** Google's own sign-in window. Call it from a tap. */
async function connect(choose) {
  if (!clientId()) return show('setup'); if (token() && !choose && state.at !== 'other') return run();
  try { await loadGis(); } catch (e) { return show('need', e.message); }
  google.accounts.oauth2.initTokenClient({ client_id: clientId(), scope: SCOPE, login_hint: choose ? undefined : keep.get('email', '') || undefined, prompt: choose ? 'select_account' : '',
    callback: r => r.access_token && google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE) ? got(r.access_token, +r.expires_in) : show('need', r.error === 'access_denied' ? 'Google sign-in was cancelled.' : 'Drive access wasn’t ticked. Connect again and allow it.'),
    error_callback: e => show('need', e.type === 'popup_closed' ? 'The Google window closed before it finished.' : 'The Google window didn’t open.') }).requestAccessToken();
}
/** The same sign-in without a pop-up window, for phones where the window doesn't open. */
function connectHere() {
  const s = crypto.randomUUID(); keep.set('state', s);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId(), redirect_uri: appUrl, response_type: 'token', scope: SCOPE, state: s, ...(keep.get('email', '') ? { login_hint: keep.get('email', '') } : {}) }));
}
/** When the page opens: a returning sign-in, or a set-up link from another device. */
export function arrive() {
  const p = new URLSearchParams(location.hash.slice(1)); let note = '';
  if (p.has('state')) { const ok = p.get('state') === keep.get('state', null); keep.set('state', null); history.replaceState(null, '', appUrl); if (ok && p.get('access_token')) keep.set('token', { t: p.get('access_token'), end: Date.now() + (+p.get('expires_in') || 3000) * 1000 }); else note = 'Google sign-in was cancelled.'; }
  else if (p.has('setup')) { const v = p.get('setup'); history.replaceState(null, '', appUrl); if (validId(v) && !clientId()) setClientId(v); }
  if (!clientId()) show('setup'); else if (token()) { show('ok'); run(); } else show('need', note);
  if (clientId() && navigator.onLine) loadGis().catch(() => {});
}
function forget() { const t = token(); if (t) self.google?.accounts?.oauth2?.revoke?.(t); keep.set('token', null); show('need'); }
async function useAccount(yes) { const o = state.other; if (yes && o) { keep.set('email', state.email = o); keep.set('folder', null); keep.set('files', null); await restart(); state.other = null; show('ok'); return run(); } keep.set('token', null); state.other = null; show('need'); return connect(true); }
async function restart() { for (const s of ['pages', 'media']) for (const r of await all(s)) await edit(s, r.id, o => o.deleted ? null : { ...o, driveId: null, syncedU: 0, base: null, dirty: true, session: null }); }

/* ---------- talking to Drive ---------- */
async function call(url, o = {}) {
  let r; const t = token(); if (!t) throw say('need');
  try { r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + t } }); } catch { throw say('offline'); }
  if (r.ok || r.status === 308) return r;
  const e = (await r.json().catch(() => ({}))).error || {}, why = e.errors?.[0]?.reason || e.status || '';
  if (r.status === 401) { keep.set('token', null); throw say('need'); }
  if (r.status === 404 || r.status === 410) throw say('gone');
  if (/storageQuota|quotaExceeded/i.test(why) && !/rate|user/i.test(why)) throw say('stop', 'Your Google storage is full. Your writing is safe on this device.');
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(why + JSON.stringify(e.details || ''))) throw say('stop', 'The Google Drive API isn’t switched on yet. Turn it on in Google Cloud, wait a few minutes, then try again.');
  if (/insufficient/i.test(why)) { keep.set('token', null); throw say('need', 'Drive access wasn’t ticked. Connect again and allow it.'); }
  throw say(r.status === 429 || r.status >= 500 || /rate/i.test(why) ? 'busy' : 'stop', e.message || 'Google Drive answered with error ' + r.status + '.');
}
const json = async (u, o) => (await call(u, o)).json();
const F = 'id,name,size,mimeType,createdTime,appProperties,trashed', body = d => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
async function folder(kind, name, parent) {
  const f = keep.get('folder', {}) || {}; if (f[kind]) return f[kind];
  const l = await json(API + '/files?' + new URLSearchParams({ q: `appProperties has { key='mjtype' and value='${kind}' } and trashed=false`, fields: 'files(id)', orderBy: 'createdTime' }));
  const id = l.files[0]?.id || (await json(API + '/files?fields=id', { method: 'POST', ...body({ name, mimeType: 'application/vnd.google-apps.folder', appProperties: { mjtype: kind }, ...(parent ? { parents: [parent] } : {}) }) })).id;
  keep.set('folder', { ...keep.get('folder', {}), [kind]: id }); return id;
}
async function listing() {
  const out = []; let pageToken = '';
  do { const r = await json(API + '/files?' + new URLSearchParams({ q: "(appProperties has { key='mjtype' and value='page' } or appProperties has { key='mjtype' and value='media' }) and trashed=false", fields: `nextPageToken,files(${F})`, pageSize: 1000, ...(pageToken ? { pageToken } : {}) })); out.push(...r.files); pageToken = r.nextPageToken; } while (pageToken);
  return out;
}
const NAMES = { daily: 'Daily update', win: 'Little wins', wish: 'Manifestation' };
const plain = d => d.blocks.map(b => (d.kind === 'win' && !b.f ? '* ' : '') + (b.f ? `[${b.f.name}]` : b.i ? '[handwriting]' : b.t ?? '')).join('\n');
function envelope(d) {
  const first = (d.blocks.find(b => b.t)?.t || (d.blocks.some(b => b.i) ? 'handwritten' : 'a wish')).split('\n')[0].replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 50);
  return { name: `${NAMES[d.kind]} ${d.date || '- ' + first}.json`, text: JSON.stringify({ page: NAMES[d.kind], date: d.date || undefined, words: plain(d), data: d }, null, 1) };
}
async function sendPage(id, d, driveId) {
  const e = envelope(d), edge = 'mj' + crypto.randomUUID(), meta = { name: e.name, trashed: false, appProperties: { mjtype: 'page', mjid: id, mju: String(d.updatedAt), mjdel: null } };
  if (!driveId) { delete meta.trashed; delete meta.appProperties.mjdel; meta.parents = [await folder('root', 'My journal')]; }
  const parts = `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${e.text}\r\n--${edge}--`;
  return (await json(`${UP}/files${driveId ? '/' + driveId : ''}?uploadType=multipart&fields=id`, { method: driveId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + edge }, body: parts })).id;
}
const bin = async id => { try { await call(API + '/files/' + id, { method: 'PATCH', ...body({ trashed: true, appProperties: { mjdel: '1' } }) }); } catch (e) { if (e.code !== 'gone') throw e; } };
const CHUNK = 8 * 1048576;
async function sendMedia(r) {
  let url = r.session, at = 0; const size = r.blob.size;
  if (url) try { const q = await call(url, { method: 'PUT', headers: { 'Content-Range': `bytes */${size}` } }); if (q.ok) return (await q.json()).id; at = +(q.headers.get('range')?.split('-')[1] ?? -1) + 1; } catch (e) { if (e.code !== 'gone' && e.code !== 'stop') throw e; url = null; }
  if (!url) {
    const q = await call(UP + '/files?uploadType=resumable&fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': r.type || 'application/octet-stream' }, body: JSON.stringify({ name: r.name, parents: [await folder('files', 'Photos, audio and video', await folder('root', 'My journal'))], appProperties: { mjtype: 'media', mjid: r.id } }) });
    url = q.headers.get('location'); at = 0; await edit('media', r.id, o => o ? { ...o, session: url } : undefined);
  }
  while (true) {
    const end = Math.min(size, at + CHUNK), q = await call(url, { method: 'PUT', headers: { 'Content-Range': `bytes ${at}-${end - 1}/${size}` }, body: r.blob.slice(at, end) });
    if (q.ok) return (await q.json()).id;
    at = +(q.headers.get('range')?.split('-')[1] ?? -1) + 1; state.part = at / size; show('busy');
  }
}

/* ---------- one round of syncing ---------- */
let running = null, again = false, timer;
export const soon = (ms = 3000) => { if (ms === 3000 && state.at === 'ok') { state.left = 1; show('busy'); } clearTimeout(timer); timer = setTimeout(run, ms); };
function run() {
  if (running) { again = true; return running; }
  if (state.at === 'other' || !clientId()) return Promise.resolve();
  if (!token()) { show('need', state.at === 'need' ? state.why : ''); return Promise.resolve(); }
  const go = () => round().then(() => { state.last = Date.now(); keep.set('last', state.last); show('ok'); }, e => {
    if (e.code === 'need') show('need', e.message === 'need' ? '' : e.message); else if (e.code === 'offline') show('away'); else if (e.code === 'other') show('other'); else if (e.code === 'gone' && keep.get('folder', null)) { keep.set('folder', null); show('away'); soon(2000); } else if (e.code === 'busy') { show('away', 'Drive is busy. Trying again shortly.'); soon(20000); } else { console.error(e); show('stop', e.code === 'stop' ? e.message : 'Something went wrong while syncing. Your writing is safe on this device.'); }
  });
  running = (navigator.locks ? navigator.locks.request('my-journal-sync', go) : go()).finally(() => { running = null; state.part = 0; if (again) { again = false; soon(300); } });
  return running;
}
async function round() {
  show('busy');
  const me = await json(API + '/about?fields=user(emailAddress),storageQuota(limit,usage)');
  if (state.email && me.user.emailAddress !== state.email) { state.other = me.user.emailAddress; throw say('other'); }
  keep.set('email', state.email = me.user.emailAddress); keep.set('space', state.space = { used: +me.storageQuota?.usage || 0, limit: +me.storageQuota?.limit || 0 });
  const files = await listing(), there = new Map(), where = {}; let news = false;
  for (const f of files) { const p = f.appProperties || {}; if (p.mjtype === 'media') where[p.mjid] = f.id; else (there.get(p.mjid) || there.set(p.mjid, []).get(p.mjid)).push(f); }
  keep.set('files', { ...keep.get('files', {}), ...where });
  const read = async id => (await json(API + '/files/' + id + '?alt=media')).data;
  // what other devices wrote
  for (const [id, l] of there) {
    l.sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id));
    const r = await get('pages', id), f = l[0], u = +f.appProperties.mju, moved = !r || r.driveId !== f.id;
    if (r?.deleted && r.driveId === f.id && u <= r.syncedU) continue;
    if (l.length === 1 && !moved && u <= r.syncedU) continue;
    let d = await read(f.id), first = d.updatedAt; for (const x of l.slice(1)) d = merge(null, d, await read(x.id));
    await edit('pages', id, o => {
      if (o && !o.deleted && (o.dirty || o.driveId !== f.id)) { const m = content(o.data) === content(d) ? { ...d, updatedAt: Math.max(d.updatedAt, o.data.updatedAt) } : merge(o.driveId === f.id ? o.base : null, o.data, d); const diff = m.updatedAt !== first || content(m) !== content(d); news = true; return { ...o, data: m, driveId: f.id, syncedU: first, base: d, dirty: diff }; }
      news = true; return { id, data: d, driveId: f.id, syncedU: first, base: d, dirty: l.length > 1, deleted: false };
    });
    if (l.length > 1) { const o = await get('pages', id); await sendPage(id, o.data, f.id); await edit('pages', id, x => x.data.updatedAt === o.data.updatedAt ? { ...x, dirty: false, base: o.data, syncedU: o.data.updatedAt } : { ...x, base: o.data, syncedU: o.data.updatedAt }); for (const x of l.slice(1)) await bin(x.id); }
  }
  // pages that are no longer listed: torn out on another device, or removed by hand in Drive (those are put back)
  for (const r of await all('pages')) if (r.driveId && !there.has(r.id) && !r.deleted) {
    let f = null; try { f = await json(API + '/files/' + r.driveId + '?fields=' + F); } catch (e) { if (e.code !== 'gone') throw e; }
    if (f && !f.trashed) continue;
    if (f?.appProperties?.mjdel === '1' && !r.dirty) { await edit('pages', r.id, o => o.dirty ? { ...o, driveId: null, syncedU: 0, base: null } : null); news = true; }
    else await edit('pages', r.id, o => ({ ...o, driveId: null, syncedU: 0, base: null, dirty: true }));
  }
  if (news) await tell();
  // what was written here
  const out = (await all('pages')).filter(r => r.dirty), up = (await all('media')).filter(r => r.dirty); state.left = out.length + up.length; if (state.left) show('busy');
  for (const r of out) {
    if (r.deleted) { if (r.driveId) await bin(r.driveId); await edit('pages', r.id, o => o?.deleted ? null : o ? { ...o, driveId: r.driveId } : undefined); }
    else { const id = await sendPage(r.id, r.data, r.driveId); if (!await get('pages', r.id)) await bin(id); await edit('pages', r.id, o => !o ? undefined : { ...o, driveId: id, syncedU: r.data.updatedAt, base: r.data, dirty: o.deleted || o.data.updatedAt !== r.data.updatedAt }); }
    state.left--; show('busy');
  }
  for (const r of up) {
    const at = r.driveId || where[r.id];
    if (r.deleted) { if (at) await bin(at); await edit('media', r.id, o => o?.deleted ? null : undefined); }
    else if (at) { await call(API + '/files/' + at, { method: 'PATCH', ...body({ trashed: false, appProperties: { mjdel: null } }) }); await edit('media', r.id, o => o && { ...o, driveId: at, dirty: false }); }
    else { const id = await sendMedia(r); keep.set('files', { ...keep.get('files', {}), [r.id]: id }); if (!await get('media', r.id)) await bin(id); await edit('media', r.id, o => !o ? undefined : { ...o, driveId: id, session: null, dirty: !!o.deleted }); }
    state.left--; state.part = 0; show('busy');
  }
}
addEventListener('online', () => soon(500)); addEventListener('visibilitychange', () => { if (!document.hidden) soon(400); });
setInterval(() => { if (!document.hidden && navigator.onLine && token()) soon(0); }, 60000);
