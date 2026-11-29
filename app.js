import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, doc, onSnapshot, setDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyApIW9dDX5_Udn39E0OvF5CCzUicT4dUtI',
  authDomain: 'fulusi-bassam.firebaseapp.com',
  projectId: 'fulusi-bassam',
  storageBucket: 'fulusi-bassam.firebasestorage.app',
  messagingSenderId: '642713955010',
  appId: '1:642713955010:web:0f32e5e657f0844a25e95b'
};
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
let db;
try { db = initializeFirestore(fb, { localCache: persistentLocalCache(), experimentalAutoDetectLongPolling: true }); } catch (e) { db = initializeFirestore(fb, { experimentalAutoDetectLongPolling: true }); }

const CATS = [
  { v: 'food', l: 'أكل وشرب', b: 'need' }, { v: 'move', l: 'مواصلات', b: 'need' },
  { v: 'bills', l: 'فواتير واشتراكات', b: 'need' }, { v: 'study', l: 'تعليم وكورسات', b: 'need' },
  { v: 'fun', l: 'ترفيه', b: 'want' }, { v: 'other', l: 'أخرى', b: 'want' }, { v: 'save', l: 'ادخار', b: 'save' }
];
const EMPTY = () => ({ inc: 0, gn: '', gt: 0, np: 50, sp: 20, e: [], nx: 1, bg: {}, rc: [], gl: [], qk: [] });
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-US') + ' ج';
const digits = (s) => String(s).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[٫,]/g, '.');
const num = (s) => { const v = parseFloat(digits(s)); return Number.isFinite(v) && v > 0 ? v : 0; };
const catLabel = (c) => (CATS.find((x) => x.v === c) || { l: 'دخل إضافي' }).l;
const mkey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const now = new Date(); const THIS = mkey(now);
const mname = (m) => new Date(m + '-01T12:00:00').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });

let user = null, store = EMPTY(), tab = location.hash.replace('#', '') || 'home', viewMonth = THIS;
let loaded = false, syncState = '', unsub = null, flash = '', authMode = 'in', authErr = '';

const lsKey = (uid) => 'fulusi.v1.' + uid;
function cacheLocal() { try { if (user) localStorage.setItem(lsKey(user.uid), JSON.stringify(store)); } catch (e) {} }
function clean(p) {
  const s = EMPTY();
  s.inc = Math.max(0, +p.inc || 0); s.gn = String(p.gn || '').slice(0, 40); s.gt = Math.max(0, +p.gt || 0);
  s.np = Math.min(90, Math.max(10, +p.np || 50)); s.sp = Math.min(60, Math.max(0, +p.sp || 20));
  s.e = (Array.isArray(p.e) ? p.e : []).filter((x) => x && typeof x.a === 'number' && typeof x.m === 'string' && (x.k === 'o' || x.k === 'i'))
    .map((x) => { const o = { i: +x.i || 0, m: x.m, d: +x.d || 1, k: x.k, c: String(x.c), a: x.a, n: String(x.n || '').slice(0, 30) }; if (x.r) o.r = +x.r; if (x.g) o.g = +x.g; return o; });
  const okc = (c) => CATS.some((x) => x.v === c);
  if (p.bg && typeof p.bg === 'object') for (const c of Object.keys(p.bg)) if (okc(c) && c !== 'save' && +p.bg[c] > 0) s.bg[c] = +p.bg[c];
  s.rc = (Array.isArray(p.rc) ? p.rc : []).filter((x) => x && okc(x.c) && +x.a > 0).map((x) => ({ i: +x.i || 0, c: x.c, a: +x.a, n: String(x.n || '').slice(0, 30), d: Math.min(28, Math.max(1, +x.d || 1)), sm: String(x.sm || '') }));
  s.gl = Array.isArray(p.gl) ? p.gl.filter((x) => x && +x.t > 0).map((x) => ({ i: +x.i || 0, n: String(x.n || '').slice(0, 40), t: +x.t })) : [];
  if (!Array.isArray(p.gl) && +p.gt > 0 && p.gn) s.gl = [{ i: 1, n: String(p.gn).slice(0, 40), t: +p.gt }];
  s.gn = ''; s.gt = 0;
  s.qk = (Array.isArray(p.qk) ? p.qk : []).filter((x) => x && okc(x.c) && +x.a > 0).map((x) => ({ i: +x.i || 0, l: String(x.l || '').slice(0, 20), c: x.c, a: +x.a }));
  const idfix = (arr) => { let mx = arr.reduce((m, x) => Math.max(m, x.i), 0); arr.forEach((x) => { if (!x.i) x.i = ++mx; }); };
  idfix(s.rc); idfix(s.gl); idfix(s.qk);
  s.nx = Math.max(+p.nx || 1, s.e.reduce((m, x) => Math.max(m, x.i), 0) + 1);
  return s;
}
async function save(next) {
  store = next; cacheLocal(); render();
  if (!user) return;
  syncState = 'جاري الحفظ...'; paintStatus();
  try { await setDoc(doc(db, 'users', user.uid), { ...store, updatedAt: Date.now() }); syncState = 'تم الحفظ ومتزامن ✓'; }
  catch (e) { syncState = 'مش متزامن لسه (هيتحفظ لما الإنترنت يرجع)'; }
  paintStatus();
}
function paintStatus() { const el = $('#status'); if (el) el.textContent = syncState; }

function stats(m) {
  const mine = store.e.filter((x) => x.m === m);
  const extra = mine.filter((x) => x.k === 'i').reduce((s, x) => s + x.a, 0);
  const outs = mine.filter((x) => x.k === 'o');
  const total = store.inc + extra;
  const sv = outs.filter((x) => x.c === 'save').reduce((s, x) => s + x.a, 0);
  const spent = outs.filter((x) => x.c !== 'save').reduce((s, x) => s + x.a, 0);
  const bucket = (b) => outs.filter((x) => (CATS.find((c) => c.v === x.c) || {}).b === b).reduce((s, x) => s + x.a, 0);
  const byCat = (c) => outs.filter((x) => x.c === c).reduce((t, x) => t + x.a, 0);
  return { mine, outs, total, sv, spent, left: total - spent - sv, bucket, byCat };
}

const nid = (arr) => arr.reduce((m, x) => Math.max(m, x.i), 0) + 1;
const goalSaved = (g, idx) => store.e.filter((x) => x.k === 'o' && x.c === 'save' && (x.g === g.i || (!x.g && idx === 0))).reduce((t, x) => t + x.a, 0);
function budgetRows(m) {
  const s = stats(m);
  return Object.keys(store.bg).map((c) => ({ c, l: catLabel(c), lim: store.bg[c], used: s.byCat(c) })).map((r) => ({ ...r, pct: r.used / r.lim * 100 })).sort((a, b) => b.pct - a.pct);
}
const budgetNote = (c) => { const r = budgetRows(THIS).find((x) => x.c === c); if (!r) return ''; return r.pct >= 100 ? ' · عديت ميزانية ' + r.l + ' (' + fmt(r.used) + ' من ' + fmt(r.lim) + ')' : r.pct >= 80 ? ' · قربت من ميزانية ' + r.l + ' (' + Math.round(r.pct) + '٪)' : ''; };
function applyRecurring() {
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const add = [];
  for (const r of store.rc) {
    if (r.sm && r.sm > THIS) continue;
    if (now.getDate() < Math.min(r.d, dim)) continue;
    if (store.e.some((x) => x.r === r.i && x.m === THIS)) continue;
    add.push({ i: store.nx + add.length, m: THIS, d: Math.min(r.d, dim), k: 'o', c: r.c, a: r.a, n: r.n || 'متكرر', r: r.i });
  }
  if (add.length) save({ ...store, e: [...store.e, ...add], nx: store.nx + add.length });
}
let installEv = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; if (user && loaded && tab === 'settings') render(); });
window.addEventListener('appinstalled', () => { installEv = null; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- views ---------- */
function authView() {
  const up = authMode === 'up';
  app.innerHTML = `<div class="auth"><h1>فلوسي</h1><p class="sub">${up ? 'اعمل حساب عشان بياناتك تتحفظ وتتزامن على كل أجهزتك.' : 'سجّل دخولك عشان تشوف فلوسك.'}</p>
  <form id="af" novalidate><label for="em">الإيميل</label><input id="em" type="email" inputmode="email" autocomplete="email" dir="ltr" required>
  <label for="pw">كلمة السر ${up ? '(6 حروف على الأقل)' : ''}</label><input id="pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" dir="ltr" required>
  <button class="btn" type="submit" style="width:100%">${up ? 'إنشاء الحساب' : 'دخول'}</button></form>
  <p class="msg bad" id="aerr">${esc(authErr)}</p>
  <button class="link" id="swap" type="button">${up ? 'عندي حساب، دخول' : 'معنديش حساب، إنشاء حساب'}</button>
  ${up ? '' : '<br><button class="link" id="reset" type="button">نسيت كلمة السر</button>'}
  <div class="note">بياناتك مرتبطة بحسابك أنت بس، ومحدش تاني يقدر يشوفها.</div></div>`;
  $('#swap').onclick = () => { authMode = up ? 'in' : 'up'; authErr = ''; authView(); };
  const r = $('#reset'); if (r) r.onclick = async () => {
    const em = $('#em').value.trim(); if (!em) { $('#aerr').textContent = 'اكتب الإيميل الأول.'; return; }
    try { await sendPasswordResetEmail(auth, em); $('#aerr').className = 'msg'; $('#aerr').textContent = 'بعتنالك رسالة على الإيميل لتغيير كلمة السر.'; } catch (e) { $('#aerr').className = 'msg bad'; $('#aerr').textContent = authMsg(e); }
  };
  $('#af').onsubmit = async (ev) => {
    ev.preventDefault();
    const em = $('#em').value.trim(), pw = $('#pw').value;
    if (!em || !pw) { $('#aerr').textContent = 'اكتب الإيميل وكلمة السر.'; return; }
    $('#aerr').className = 'msg'; $('#aerr').textContent = 'لحظة...';
    try { if (up) await createUserWithEmailAndPassword(auth, em, pw); else await signInWithEmailAndPassword(auth, em, pw); }
    catch (e) { authErr = authMsg(e); $('#aerr').className = 'msg bad'; $('#aerr').textContent = authErr; }
  };
}
function authMsg(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-email')) return 'الإيميل مش مكتوب صح.';
  if (c.includes('weak-password')) return 'كلمة السر ضعيفة، لازم 6 حروف على الأقل.';
  if (c.includes('email-already-in-use')) return 'الإيميل ده عليه حساب بالفعل، جرب دخول.';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'الإيميل أو كلمة السر غلط.';
  if (c.includes('too-many')) return 'محاولات كتير، استنى شوية وجرب تاني.';
  if (c.includes('network')) return 'مفيش إنترنت.';
  return 'حصلت مشكلة، جرب تاني.';
}

function shell(body) {
  const s = stats(THIS);
  const tabs = [['home', 'الرئيسية'], ['log', 'الحركات'], ['reports', 'التقارير'], ['settings', 'إعدادات']];
  app.innerHTML = `<div class="wrap"><div class="top"><div><h1>فلوسي</h1><p class="fact">${s.total > 0 ? 'المتبقي ' + fmt(s.left) : 'ابدأ بدخلك الشهري'}</p></div><div style="text-align:end"><button class="btn ghost" id="out" type="button">خروج</button><div class="status" id="status">${esc(syncState)}</div></div></div>
  <nav>${tabs.map(([k, l]) => `<a href="#${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>${body}
  <div class="note">${esc(user.email)} · بياناتك متخزنة على حسابك وبتتزامن بين أجهزتك.</div></div>`;
  $('#out').onclick = () => signOut(auth);
}
const chipsHtml = (name, opts, val) => `<div class="chips" data-chips="${name}">${opts.map(([v, l]) => `<button type="button" class="chip ${v === val ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
function monthPicker() {
  const ms = Array.from(new Set([THIS, ...store.e.map((x) => x.m)])).sort().reverse().slice(0, 6);
  if (ms.length < 2) return '';
  return `<label>الشهر</label>${chipsHtml('month', ms.map((m) => [m, mname(m)]), viewMonth)}`;
}
function bindMonth() { document.querySelectorAll('[data-chips=month] .chip').forEach((b) => b.onclick = () => { viewMonth = b.dataset.v; render(); }); }

let form = { kind: 'o', cat: 'food' };
function homeView() {
  const s = stats(THIS);
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), left = dim - now.getDate() + 1;
  const need = s.total * store.np / 100, want = s.total * (100 - store.np - store.sp) / 100, sg = s.total * store.sp / 100;
  const r = (n, name, detail, val, good) => `<div class="row"><div><b>${n}. ${name}</b><small>${detail}</small></div><span class="${good ? 'ok' : 'bad'}">${val}</span></div>`;
  shell(`${s.total === 0 ? '<div class="warn"><b>ابدأ من هنا</b><br>اكتب دخلك الشهري في «إعدادات»، وبعدها سجّل مصروفك من هنا.</div>' : ''}
  <section><p class="eyebrow">${mname(THIS)}</p><h2>وضعك دلوقتي</h2>
  <div class="facts"><div><span>إجمالي الدخل</span><b>${fmt(s.total)}</b></div><div><span>مصروف</span><b>${fmt(s.spent)}</b></div><div><span>ادخرته</span><b>${fmt(s.sv)}</b></div><div><span>المتبقي</span><b>${fmt(s.left)}</b></div><div><span>تصرف في اليوم (${left} يوم باقي)</span><b>${fmt(Math.max(0, s.left) / left)}</b></div></div>
  ${s.left < 0 ? `<div class="warn"><b>عديت دخلك</b><br>مصروفك وادخارك أكتر من دخل الشهر بـ ${fmt(-s.left)}.</div>` : ''}</section>
  ${(() => { const bad = budgetRows(THIS).filter((r) => r.pct >= 80); return bad.length ? `<div class="warn">${bad.map((r) => `<b>${r.pct >= 100 ? 'عديت' : 'قربت من'} ميزانية ${esc(r.l)}</b>: ${fmt(r.used)} من ${fmt(r.lim)} (${Math.round(r.pct)}٪)`).join('<br>')}</div>` : ''; })()}
  ${budgetRows(THIS).length ? `<section><p class="eyebrow">ميزانية الشهر</p><h2>كل بند</h2><div class="card">${budgetRows(THIS).map((r) => `<div class="hb"><div class="t"><span>${esc(r.l)}</span><b>${fmt(r.used)} / ${fmt(r.lim)}</b></div><div class="b"><i style="width:${Math.min(100, Math.max(2, r.pct))}%;background:${r.pct >= 100 ? '#d33a45' : r.pct >= 80 ? '#e0a030' : '#73a89a'}"></i></div></div>`).join('')}</div></section>` : ''}
  ${store.gl.length ? `<section><p class="eyebrow">أهدافك</p><h2>الادخار</h2><div class="card">${store.gl.map((g, ix) => { const sv = goalSaved(g, ix), p = Math.min(100, sv / g.t * 100); return `<div class="hb"><div class="t"><span>${esc(g.n)}</span><b>${fmt(sv)} / ${fmt(g.t)} (${Math.round(p)}٪)</b></div><div class="b"><i style="width:${Math.max(2, p)}%"></i></div></div>`; }).join('')}</div></section>` : ''}
  ${store.qk.length ? `<section><p class="eyebrow">بضغطة واحدة</p><h2>تسجيل سريع</h2><div class="chips">${store.qk.map((q) => `<button type="button" class="chip" data-qk="${q.i}">${esc(q.l)} · ${fmt(q.a)}</button>`).join('')}</div></section>` : ''}
  ${s.total > 0 ? `<section><p class="eyebrow">الحدود المقترحة</p><h2>ضروريات ورغبات وادخار</h2>
  ${r(1, `ضروريات (${store.np}٪)`, `الحد ${fmt(need)}، صرفت ${fmt(s.bucket('need'))}`, fmt(need - s.bucket('need')), s.bucket('need') <= need)}
  ${r(2, `رغبات (${100 - store.np - store.sp}٪)`, `الحد ${fmt(want)}، صرفت ${fmt(s.bucket('want'))}`, fmt(want - s.bucket('want')), s.bucket('want') <= want)}
  ${r(3, `ادخار (${store.sp}٪)`, `الهدف ${fmt(sg)}، ادخرت ${fmt(s.bucket('save'))}`, fmt(s.bucket('save')), s.bucket('save') >= sg)}
  <p class="sub" style="font-size:13px">الرقم على الشمال هو المتبقي من الحد. غيّر النسب من «إعدادات».</p></section>` : ''}
  <section><p class="eyebrow">سجّل في ثواني</p><h2>حركة جديدة</h2>
  <label>النوع</label>${chipsHtml('kind', [['o', 'مصروف'], ['i', 'دخل إضافي']], form.kind)}
  ${form.kind === 'o' ? `<label>التصنيف</label>${chipsHtml('cat', CATS.map((c) => [c.v, c.l]), form.cat)}` : ''}
  ${form.kind === 'o' && form.cat === 'save' && store.gl.length ? `<label>على أنهي هدف؟</label>${chipsHtml('goal', store.gl.map((g) => [g.i, g.n]), form.goal || store.gl[0].i)}` : ''}
  <label for="amt">المبلغ (جنيه)</label><input id="amt" type="text" inputmode="decimal" autocomplete="off">
  <label for="note">ملاحظة (اختياري)</label><input id="note" type="text" maxlength="30" autocomplete="off">
  <label for="day">يوم من الشهر (اختياري، الافتراضي النهارده ${now.getDate()})</label><input id="day" type="text" inputmode="numeric" autocomplete="off">
  <button class="btn" id="add" type="button">${form.kind === 'i' ? 'سجّل دخل' : form.cat === 'save' ? 'سجّل ادخار' : 'سجّل مصروف'}</button><button class="btn ghost" id="addqk" type="button">احفظه كزر سريع</button><p class="msg" id="msg">${esc(flash)}</p></section>`);
  document.querySelectorAll('[data-qk]').forEach((b) => b.onclick = () => { const q = store.qk.find((x) => x.i === +b.dataset.qk); if (!q) return; const e = { i: store.nx, m: THIS, d: now.getDate(), k: 'o', c: q.c, a: q.a, n: q.l.slice(0, 30) }; flash = 'اتسجل ' + q.l + ' ✓' + budgetNote(q.c); save({ ...store, e: [...store.e, e], nx: store.nx + 1 }); });
  document.querySelectorAll('[data-chips=goal] .chip').forEach((b) => b.onclick = () => { form.goal = +b.dataset.v; render(); });
  $('#addqk').onclick = () => { const a = num($('#amt').value), n = $('#note').value.trim().slice(0, 20); const m = $('#msg'); if (form.kind !== 'o' || form.cat === 'save') { m.textContent = 'الزر السريع للمصروفات بس.'; return; } if (!a || !n) { m.textContent = 'اكتب المبلغ واسم في الملاحظة الأول.'; return; } flash = 'اتحفظ زر سريع: ' + n + ' ✓'; save({ ...store, qk: [...store.qk, { i: nid(store.qk), l: n, c: form.cat, a }] }); };
  document.querySelectorAll('[data-chips=kind] .chip').forEach((b) => b.onclick = () => { form.kind = b.dataset.v; flash = ''; render(); });
  document.querySelectorAll('[data-chips=cat] .chip').forEach((b) => b.onclick = () => { form.cat = b.dataset.v; flash = ''; render(); });
  $('#add').onclick = () => {
    const a = num($('#amt').value); const m = $('#msg');
    if (!a) { m.textContent = 'اكتب مبلغ أكبر من صفر.'; return; }
    let d = now.getDate(); const dv = $('#day').value.trim();
    if (dv) { const v = parseInt(digits(dv), 10); if (!(v >= 1 && v <= now.getDate())) { m.textContent = 'اليوم لازم يكون من 1 لـ ' + now.getDate() + '.'; return; } d = v; }
    const e = { i: store.nx, m: THIS, d, k: form.kind, c: form.kind === 'i' ? 'in' : form.cat, a, n: $('#note').value.trim().slice(0, 30) };
    if (form.kind === 'o' && form.cat === 'save' && store.gl.length) e.g = store.gl.some((g) => g.i === form.goal) ? form.goal : store.gl[0].i;
    flash = 'اتسجل ✓' + (e.k === 'o' ? budgetNote(e.c) : ''); save({ ...store, e: [...store.e, e], nx: store.nx + 1 });
  };
}

let delId = null;
function logView() {
  const s = stats(viewMonth);
  const list = [...s.mine].sort((a, b) => b.d - a.d || b.i - a.i);
  shell(`<section><p class="eyebrow">${mname(viewMonth)}</p><h2>كل حركاتك</h2>${monthPicker()}
  ${list.length === 0 ? '<p class="sub">مفيش حركات في الشهر ده.</p>' : list.map((x) => `<div class="row"><div><b>${esc(catLabel(x.c))}${x.n ? ' · ' + esc(x.n) : ''}</b><small>يوم ${x.d}</small></div><div style="text-align:end"><b class="${x.k === 'i' ? 'ok' : ''}">${x.k === 'i' ? '+' : '-'}${fmt(x.a)}</b><br><button class="btn ghost" data-del="${x.i}" type="button">${delId === x.i ? 'تأكيد الحذف' : 'حذف'}</button></div></div>`).join('')}
  <p class="sub" style="font-size:13px">${list.length} حركة في الشهر ده.</p></section>`);
  bindMonth();
  document.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { const id = +b.dataset.del; if (delId === id) { delId = null; save({ ...store, e: store.e.filter((x) => x.i !== id) }); } else { delId = id; render(); } });
}

function lineSvg(pts, limit) {
  const W = 340, H = 170, p = 22; const max = Math.max(limit, ...pts.map((q) => q.y), 10) * 1.1;
  const X = (i) => p + (W - 2 * p) * (pts.length === 1 ? 0 : i / (pts.length - 1)), Y = (v) => H - p - (H - 2 * p) * v / max;
  const path = pts.map((q, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q.y).toFixed(1)).join(' ');
  const lim = limit > 0 ? `<line x1="${p}" x2="${W - p}" y1="${Y(limit)}" y2="${Y(limit)}" stroke="#d33a45" stroke-dasharray="4 4" opacity=".7"/><text x="${W - p}" y="${Y(limit) - 4}" font-size="10" fill="#d33a45" text-anchor="end">الحد ${fmt(limit)}</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="المصروف المتراكم يوم بيوم"><line x1="${p}" x2="${W - p}" y1="${H - p}" y2="${H - p}" stroke="#eae9ea"/>${lim}<path d="${path}" fill="none" stroke="#73a89a" stroke-width="2.5" stroke-linejoin="round"/><text x="${p}" y="${H - 6}" font-size="10" fill="#8d8688">يوم 1</text><text x="${W - p}" y="${H - 6}" font-size="10" fill="#8d8688" text-anchor="end">يوم ${pts.length}</text><text x="${X(pts.length - 1)}" y="${Y(pts[pts.length - 1].y) - 6}" font-size="11" font-weight="700" fill="#251f21" text-anchor="end">${fmt(pts[pts.length - 1].y)}</text></svg>`;
}
const hbars = (rows) => { const mx = Math.max(...rows.map((r) => r.v), 1); return rows.map((r) => `<div class="hb"><div class="t"><span>${esc(r.l)}</span><b>${fmt(r.v)}</b></div><div class="b"><i style="width:${Math.max(3, r.v / mx * 100)}%"></i></div></div>`).join(''); };
function reportsView() {
  const s = stats(viewMonth), isNow = viewMonth === THIS;
  const last = isNow ? now.getDate() : new Date(+viewMonth.slice(0, 4), +viewMonth.slice(5), 0).getDate();
  let run = 0; const pts = Array.from({ length: last }, (_, k) => { run += s.outs.filter((x) => x.d === k + 1 && x.c !== 'save').reduce((t, x) => t + x.a, 0); return { y: run }; });
  const limit = s.total * (100 - store.sp) / 100;
  const cats = CATS.filter((c) => c.v !== 'save').map((c) => ({ l: c.l, v: s.outs.filter((x) => x.c === c.v).reduce((t, x) => t + x.a, 0) })).filter((c) => c.v > 0).sort((a, b) => b.v - a.v);
  const tot = s.spent + s.sv;
  const parts = tot > 0 ? [['ضروريات', s.bucket('need'), '#6f5f62'], ['رغبات', s.bucket('want'), '#a99b99'], ['ادخار', s.bucket('save'), '#73a89a']] : [];
  const months = Array.from(new Set(store.e.map((x) => x.m))).sort().slice(-6).map((m) => ({ l: mname(m), v: stats(m).spent }));
  shell(`<section><p class="eyebrow">اختار الشهر</p><h2>التقارير</h2>${monthPicker()}<p class="sub">${mname(viewMonth)}</p></section>
  ${s.outs.length === 0 ? '<div class="warn"><b>مفيش بيانات</b><br>سجّل كام مصروف الأول وهتظهر الرسوم هنا.</div>' : `
  ${pts.length >= 2 ? `<section><p class="eyebrow">تراكمي</p><h2>مصروفك يوم بيوم</h2><div class="card">${lineSvg(pts, limit)}</div>${limit > 0 ? `<p class="sub" style="font-size:13px">الخط الأحمر هو حد المصروف بعد استقطاع هدف الادخار.</p>` : ''}</section>` : ''}
  ${parts.length ? `<section><p class="eyebrow">النسب الفعلية</p><h2>توزيع فلوسك</h2><div class="card"><div class="bar">${parts.map(([l, v, c]) => `<i style="width:${v / tot * 100}%;background:${c}"></i>`).join('')}</div><div class="legend">${parts.map(([l, v, c]) => `<span style="--c:${c}">${l} ${Math.round(v / tot * 100)}٪</span>`).join('')}</div></div></section>` : ''}
  ${cats.length ? `<section><p class="eyebrow">راح فين</p><h2>حسب التصنيف</h2><div class="card">${hbars(cats)}</div></section>` : ''}`}
  ${months.length >= 2 ? `<section><p class="eyebrow">مقارنة</p><h2>الشهور</h2><div class="card">${hbars(months)}</div></section>` : ''}`);
  bindMonth();
}

let confirmImp = false, setMsg = '', rcCat = 'bills';
function settingsView() {
  const totalSaved = store.e.filter((x) => x.k === 'o' && x.c === 'save').reduce((s, x) => s + x.a, 0);
  const backup = JSON.stringify(store);
  shell(`<section><p class="eyebrow">الأساسيات</p><h2>دخلك</h2>
  <label for="inc">${store.inc ? 'الدخل الحالي ' + fmt(store.inc) + '. اكتب رقم جديد للتغيير' : 'دخلك الشهري الثابت (جنيه)'}</label><input id="inc" type="text" inputmode="decimal">
  <button class="btn" id="saveinc" type="button">حفظ الدخل</button>
  <p class="sub" style="font-size:13px">دخلك بيتغير؟ حط أقل شهر متوقعه، وسجّل أي زيادة كدخل إضافي.</p></section>
  <section><p class="eyebrow">توزيع الدخل</p><h2>النسب</h2>
  <label for="np">ضروريات (أكل، مواصلات، فواتير، تعليم): <b id="npv">${store.np}٪</b></label><input id="np" type="range" min="30" max="70" value="${store.np}" style="width:100%">
  <label for="sp">ادخار: <b id="spv">${store.sp}٪</b></label><input id="sp" type="range" min="0" max="40" value="${store.sp}" style="width:100%">
  <p class="sub" style="font-size:13px" id="wantv">الرغبات هي الباقي: ${100 - store.np - store.sp}٪. الافتراضي ٥٠ / ٣٠ / ٢٠.</p></section>
  <section><p class="eyebrow">ميزانية لكل بند</p><h2>حد شهري لكل بند</h2>
  <p class="sub" style="font-size:13px">اكتب الحد الشهري، وهينبهك لما توصل 80٪ ولما تعدي. سيبه فاضي لو مش عايز حد.</p>
  ${CATS.filter((c) => c.v !== 'save').map((c) => `<label for="bg_${c.v}">${c.l}${store.bg[c.v] ? ' (الحالي ' + fmt(store.bg[c.v]) + ')' : ''}</label><input id="bg_${c.v}" data-bg="${c.v}" type="text" inputmode="decimal" placeholder="${store.bg[c.v] || ''}">`).join('')}
  <button class="btn sec" id="savebg" type="button">حفظ الميزانية</button></section>
  <section><p class="eyebrow">بتتسجل لوحدها كل شهر</p><h2>مصاريف ثابتة</h2>
  ${store.rc.map((r) => `<div class="row"><div><b>${esc(r.n || catLabel(r.c))} · ${fmt(r.a)}</b><small>${catLabel(r.c)}، يوم ${r.d} من كل شهر</small></div><button class="btn ghost" data-rcdel="${r.i}" type="button">حذف</button></div>`).join('')}
  <label for="rn">الاسم (إيجار، نت...)</label><input id="rn" type="text" maxlength="30">
  <label for="ra">المبلغ (جنيه)</label><input id="ra" type="text" inputmode="decimal">
  <label for="rd">يوم من الشهر (1 لـ 28)</label><input id="rd" type="text" inputmode="numeric">
  <label>التصنيف</label>${chipsHtml('rcat', CATS.filter((c) => c.v !== 'save').map((c) => [c.v, c.l]), rcCat)}
  <button class="btn sec" id="addrc" type="button">إضافة مصروف ثابت</button></section>
  <section><p class="eyebrow">أهداف الادخار</p><h2>أهدافك</h2>
  ${store.gl.map((g, ix) => { const sv = goalSaved(g, ix), p = Math.min(100, sv / g.t * 100); return `<div class="hb"><div class="t"><span>${esc(g.n)}</span><b>${fmt(sv)} / ${fmt(g.t)} (${Math.round(p)}٪)</b></div><div class="b"><i style="width:${Math.max(2, p)}%"></i></div><button class="btn ghost" data-gdel="${g.i}" type="button">حذف الهدف</button></div>`; }).join('')}
  <label for="gn">اسم هدف جديد (لابتوب، كورس...)</label><input id="gn" type="text" maxlength="40">
  <label for="gt">المبلغ المطلوب (جنيه)</label><input id="gt" type="text" inputmode="decimal">
  <button class="btn sec" id="savegoal" type="button">إضافة هدف</button></section>
  <section><p class="eyebrow">الأزرار السريعة</p><h2>تسجيل بضغطة</h2>
  ${store.qk.length ? store.qk.map((q) => `<div class="row"><div><b>${esc(q.l)} · ${fmt(q.a)}</b><small>${catLabel(q.c)}</small></div><button class="btn ghost" data-qkdel="${q.i}" type="button">حذف</button></div>`).join('') : '<p class="sub" style="font-size:13px">من الرئيسية اكتب مبلغ واسم واضغط «احفظه كزر سريع».</p>'}</section>
  <section><p class="eyebrow">على موبايلك</p><h2>ثبّت فلوسي كتطبيق</h2>
  ${installEv ? '<button class="btn" id="inst" type="button">تثبيت التطبيق</button>' : '<p class="sub">على أندرويد (كروم): قايمة النقط التلاتة ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».<br>على آيفون (سفاري): زرار المشاركة ثم «إضافة إلى الشاشة الرئيسية».</p>'}</section>
  <p class="msg" id="smsg">${esc(setMsg)}</p>
  <section><p class="eyebrow">نسخة إضافية</p><h2>نسخة احتياطية</h2>
  <p class="sub">بياناتك محفوظة على حسابك. ولو عايز نسخة إضافية، انسخ النص ده واحتفظ بيه. الاستيراد بيستبدل كل بياناتك.</p>
  <textarea id="bk" readonly rows="4">${esc(backup)}</textarea>
  <button class="btn sec" id="cp" type="button">نسخ النسخة الاحتياطية</button>
  <label for="imp">استيراد من نسخة</label><textarea id="imp" rows="4" placeholder="الصق النسخة الاحتياطية هنا"></textarea>
  <button class="btn sec" id="doimp" type="button">${confirmImp ? 'اضغط تاني لتأكيد الاستيراد' : 'استيراد'}</button></section>`);
  const upd = () => { $('#npv').textContent = $('#np').value + '٪'; $('#spv').textContent = $('#sp').value + '٪'; };
  $('#np').oninput = () => { if (+$('#np').value + +$('#sp').value > 100) $('#sp').value = 100 - $('#np').value; upd(); $('#wantv').textContent = 'الرغبات هي الباقي: ' + (100 - $('#np').value - $('#sp').value) + '٪.'; };
  $('#sp').oninput = () => { if (+$('#np').value + +$('#sp').value > 100) $('#np').value = 100 - $('#sp').value; upd(); $('#wantv').textContent = 'الرغبات هي الباقي: ' + (100 - $('#np').value - $('#sp').value) + '٪.'; };
  $('#np').onchange = $('#sp').onchange = () => save({ ...store, np: +$('#np').value, sp: +$('#sp').value });
  $('#saveinc').onclick = () => { const v = num($('#inc').value); if (v) { setMsg = 'اتحفظ الدخل ✓'; save({ ...store, inc: v }); } else $('#smsg').textContent = 'اكتب رقم صحيح.'; };
  $('#savegoal').onclick = () => { const t = num($('#gt').value), n = $('#gn').value.trim(); if (n && t) { setMsg = 'اتضاف الهدف ✓'; save({ ...store, gl: [...store.gl, { i: nid(store.gl), n: n.slice(0, 40), t }] }); } else $('#smsg').textContent = 'اكتب اسم الهدف ومبلغه.'; };
  document.querySelectorAll('[data-gdel]').forEach((b) => b.onclick = () => { if (!confirm('تحذف الهدف ده؟ الادخار المسجل مش هيتمسح.')) return; save({ ...store, gl: store.gl.filter((g) => g.i !== +b.dataset.gdel) }); });
  document.querySelectorAll('[data-qkdel]').forEach((b) => b.onclick = () => save({ ...store, qk: store.qk.filter((q) => q.i !== +b.dataset.qkdel) }));
  document.querySelectorAll('[data-rcdel]').forEach((b) => b.onclick = () => { if (!confirm('تحذف المصروف الثابت ده؟ اللي اتسجل قبل كده مش هيتمسح.')) return; save({ ...store, rc: store.rc.filter((r) => r.i !== +b.dataset.rcdel) }); });
  document.querySelectorAll('[data-chips=rcat] .chip').forEach((b) => b.onclick = () => { rcCat = b.dataset.v; document.querySelectorAll('[data-chips=rcat] .chip').forEach((x) => x.classList.toggle('on', x === b)); });
  $('#savebg').onclick = () => { const bg = { ...store.bg }; document.querySelectorAll('[data-bg]').forEach((el) => { const v = el.value.trim(); if (v === '') return; const n = num(v); if (n) bg[el.dataset.bg] = n; else delete bg[el.dataset.bg]; }); setMsg = 'اتحفظت الميزانية ✓ (اكتب 0 لمسح حد)'; save({ ...store, bg }); };
  $('#addrc').onclick = () => { const a = num($('#ra').value), n = $('#rn').value.trim().slice(0, 30), d = parseInt(digits($('#rd').value), 10); if (!a || !n || !(d >= 1 && d <= 28)) { $('#smsg').textContent = 'اكتب الاسم والمبلغ ويوم من 1 لـ 28.'; return; } setMsg = 'اتضاف. هيتسجل ' + (d < now.getDate() ? 'من الشهر الجاي' : 'تلقائي') + ' ✓'; save({ ...store, rc: [...store.rc, { i: nid(store.rc), c: rcCat, a, n, d, sm: d < now.getDate() ? mkey(new Date(now.getFullYear(), now.getMonth() + 1, 1)) : THIS }] }); };
  const ib = $('#inst'); if (ib) ib.onclick = async () => { installEv.prompt(); try { await installEv.userChoice; } catch (e) {} installEv = null; render(); };
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(backup); $('#cp').textContent = 'اتنسخ ✓'; } catch (e) { $('#bk').select(); $('#cp').textContent = 'حدد النص وانسخه يدوي'; } };
  $('#doimp').onclick = () => {
    const t = $('#imp').value.trim(); if (!t) { $('#smsg').textContent = 'الصق النسخة الأول.'; return; }
    if (!confirmImp) { confirmImp = true; render(); const el = $('#imp'); if (el) el.value = t; return; }
    confirmImp = false;
    try { const p = JSON.parse(t); if (!p || !Array.isArray(p.e) || typeof p.inc !== 'number') throw 0; const c = clean(p); setMsg = 'اتستورد ' + c.e.length + ' حركة ✓'; save(c); }
    catch (e) { setMsg = 'النص ده مش نسخة احتياطية صحيحة.'; render(); }
  };
}

function render() {
  if (!user) return authView();
  if (!loaded) { app.innerHTML = '<p class="boot">جاري تحميل بياناتك...</p>'; return; }
  if (tab === 'log') logView(); else if (tab === 'reports') reportsView(); else if (tab === 'settings') settingsView(); else homeView();
}
window.addEventListener('hashchange', () => { tab = location.hash.replace('#', '') || 'home'; flash = ''; setMsg = ''; confirmImp = false; delId = null; render(); scrollTo(0, 0); });

onAuthStateChanged(auth, (u) => {
  if (unsub) { unsub(); unsub = null; }
  user = u; loaded = false;
  if (!u) { store = EMPTY(); return render(); }
  try { const c = localStorage.getItem(lsKey(u.uid)); if (c) { store = clean(JSON.parse(c)); loaded = true; } } catch (e) {}
  render();
  unsub = onSnapshot(doc(db, 'users', u.uid), { includeMetadataChanges: true }, (snap) => {
    if (snap.exists()) { if (!snap.metadata.hasPendingWrites) { store = clean(snap.data()); cacheLocal(); } }
    else if (!loaded) store = EMPTY();
    loaded = true; syncState = snap.metadata.fromCache ? 'شغال أوفلاين' : 'متزامن ✓'; render();
    if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites && snap.exists()) applyRecurring();
  }, () => { loaded = true; syncState = 'مشكلة في الاتصال'; render(); });
});
