// The app lock. It covers the journal on this device until the PIN, or the phone's fingerprint or face check, is given.
// The PIN is never stored, only a slow one-way hash of it. The lock does not protect the copy in Google Drive: that has the Google account's own sign-in.
const KEY = 'mj-lock', $ = id => document.getElementById(id);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, write = v => v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hash(word, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(salt), iterations: 310000 }, k, 256)); }
export const WAITS = { 0: 'Straight away', 60: 'After 1 minute', 300: 'After 5 minutes', 900: 'After 15 minutes' };
export const isOn = () => !!read(), settings = () => { const s = read(); return s && { wait: s.wait, touch: !!s.touch }; }, setWait = w => write({ ...read(), wait: +w });
/** Turns the lock on, or changes the PIN. Gives back a recovery code, shown once. */
export async function setPin(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16))), abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint8Array(12))].map(n => abc[n % abc.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
  write({ wait: 60, ...read(), salt, pin: await hash(pin, salt), n: pin.length, code: await hash(code.replaceAll('-', ''), salt), bad: 0, until: 0 }); return code;
}
export const turnOff = () => write(null);
async function test(field, word) {
  let s = read(); if (!s || s.until > Date.now()) return false; const ok = await hash(word, s.salt) === s[field]; s = read();
  if (ok) write({ ...s, bad: 0, until: 0 }); else { const bad = s.bad + 1; write({ ...s, bad, until: bad >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (bad - 5)) * 1000 : 0 }); } return ok;
}

/* ---------- fingerprint or face, checked by the phone itself ---------- */
export const canTouch = async () => { try { return !!self.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
export async function setTouch(on) {
  if (!on) return write({ ...read(), touch: null });
  passing(120); const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'My journal' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'My journal lock', displayName: 'My journal lock' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 60000 } });
  write({ ...read(), touch: b64(c.rawId) });
}
let asking = null;
async function touch() {
  const s = read(); if (!s?.touch || asking) return false; asking = new AbortController();
  try { const c = await navigator.credentials.get({ signal: asking.signal, publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: raw(s.touch), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } }); return !!(new Uint8Array(c.response.authenticatorData)[32] & 4); } catch { return false; } finally { asking = null; }
}

/* ---------- the locked screen ---------- */
const box = $('lock'); let typed = '', finish = null, busy = false, locked = false, tick;
const say = t => $('locksay').textContent = t;
function dots() { const n = read()?.n || 4; $('dots').replaceChildren(...Array.from({ length: n }, (_, i) => { const e = document.createElement('i'); e.className = i < typed.length ? 'on' : ''; return e; })); $('dots').setAttribute('aria-label', typed.length + ' of ' + n + ' digits entered'); }
function hold() { clearInterval(tick); const go = () => { const w = Math.ceil(((read()?.until || 0) - Date.now()) / 1000); if (w > 0) say(`Too many tries. Wait ${w > 90 ? Math.ceil(w / 60) + ' minutes' : w + ' seconds'}.`); else { clearInterval(tick); if (/^Too many/.test($('locksay').textContent)) say(''); } return w > 0; }; if (go()) tick = setInterval(go, 1000); }
async function key(k) {
  const s = read(); if (busy || !s || s.until > Date.now()) return; if (k === 'back') typed = typed.slice(0, -1); else if (typed.length < s.n) typed += k; say(''); dots();
  if (typed.length === s.n) { busy = true; const ok = await test('pin', typed); busy = false; typed = ''; if (ok) return done(true); dots(); navigator.vibrate?.(120); say('That PIN isn’t right.'); hold(); }
}
function done(ok) { asking?.abort(); typed = ''; clearInterval(tick); $('lockcode').hidden = true; $('codebox').value = ''; const f = finish; finish = null; if (ok) locked = false; if (!locked) { document.body.classList.remove('locked'); box.close(); } f?.(ok); }
function open(title, can) { for (const d of document.querySelectorAll('dialog[open]')) if (d !== box && locked) d.close(); $('locktitle').textContent = title; $('lockback').hidden = !can; $('lockforgot').hidden = can; $('locktouch').hidden = !read()?.touch || can; $('lockcode').hidden = true; typed = ''; say(''); dots(); hold(); if (!box.open) box.showModal(); $('dots').focus(); }
const cover = () => { if (locked) return; locked = true; document.body.classList.add('locked'); document.activeElement?.blur?.(); open('My journal', false); };
/** Locks the journal, and settles once it is opened again. */
export function shut() { cover(); const p = new Promise(r => { const f = finish; finish = ok => { f?.(ok); r(ok); }; }); if (!document.hidden) touch().then(ok => ok && done(true)); return p; }
/** Asks for the PIN again before changing the lock itself. */
export const confirm = title => new Promise(r => { finish = r; open(title, true); });
$('pad').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) key(k); };
box.onkeydown = e => { if (!$('lockcode').hidden) return; if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('back'); };
box.oncancel = e => { e.preventDefault(); if (!locked) done(false); }; box.onclose = () => { if (locked) box.showModal(); };
$('lockback').onclick = () => done(false); $('locktouch').onclick = async () => { if (await touch()) done(true); else say('That didn’t work. Use your PIN.'); };
$('lockforgot').onclick = () => { $('lockcode').hidden = !$('lockcode').hidden; if (!$('lockcode').hidden) $('codebox').focus(); };
let forgot = () => {}; export const onForgot = f => forgot = f;
$('codeform').onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; const ok = await test('code', $('codebox').value.toUpperCase().replace(/[^A-Z0-9]/g, '')); busy = false; if (ok) { done(true); forgot('code'); } else { say('That code isn’t right.'); hold(); } };
$('lockwipe').onclick = () => forgot('wipe');

/* ---------- when to lock ---------- */
let left = 0, free = 0;
/** Leaving the app on purpose, to pick a photo or sign in to Google, does not lock it for a while. */
export const passing = (seconds = 180) => free = Date.now() + seconds * 1000;
addEventListener('visibilitychange', () => {
  if (!isOn()) return;
  if (document.hidden) { left = Date.now(); if (free < Date.now()) document.body.classList.add('locked'); return; }
  if (locked) { if (box.open) touch().then(ok => ok && done(true)); return; }
  if (free < left && Date.now() - left >= settings().wait * 1000) shut(); else document.body.classList.remove('locked'); free = 0;
});
