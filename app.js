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
const EMPTY = () => ({ inc: 0, gn: '', gt: 0, np: 50, sp: 20, e: [], nx: 1 });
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
    .map((x) => ({ i: +x.i || 0, m: x.m, d: +x.d || 1, k: x.k, c: String(x.c), a: x.a, n: String(x.n || '').slice(0, 30) }));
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
  return { mine, outs, total, sv, spent, left: total - spent - sv, bucket };
}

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
  ${s.total > 0 ? `<section><p class="eyebrow">الحدود المقترحة</p><h2>ضروريات ورغبات وادخار</h2>
  ${r(1, `ضروريات (${store.np}٪)`, `الحد ${fmt(need)}، صرفت ${fmt(s.bucket('need'))}`, fmt(need - s.bucket('need')), s.bucket('need') <= need)}
  ${r(2, `رغبات (${100 - store.np - store.sp}٪)`, `الحد ${fmt(want)}، صرفت ${fmt(s.bucket('want'))}`, fmt(want - s.bucket('want')), s.bucket('want') <= want)}
  ${r(3, `ادخار (${store.sp}٪)`, `الهدف ${fmt(sg)}، ادخرت ${fmt(s.bucket('save'))}`, fmt(s.bucket('save')), s.bucket('save') >= sg)}
  <p class="sub" style="font-size:13px">الرقم على الشمال هو المتبقي من الحد. غيّر النسب من «إعدادات».</p></section>` : ''}
  <section><p class="eyebrow">سجّل في ثواني</p><h2>حركة جديدة</h2>
  <label>النوع</label>${chipsHtml('kind', [['o', 'مصروف'], ['i', 'دخل إضافي']], form.kind)}
  ${form.kind === 'o' ? `<label>التصنيف</label>${chipsHtml('cat', CATS.map((c) => [c.v, c.l]), form.cat)}` : ''}
  <label for="amt">المبلغ (جنيه)</label><input id="amt" type="text" inputmode="decimal" autocomplete="off">
  <label for="note">ملاحظة (اختياري)</label><input id="note" type="text" maxlength="30" autocomplete="off">
  <label for="day">يوم من الشهر (اختياري، الافتراضي النهارده ${now.getDate()})</label><input id="day" type="text" inputmode="numeric" autocomplete="off">
  <button class="btn" id="add" type="button">${form.kind === 'i' ? 'سجّل دخل' : form.cat === 'save' ? 'سجّل ادخار' : 'سجّل مصروف'}</button><p class="msg" id="msg">${esc(flash)}</p></section>`);
  document.querySelectorAll('[data-chips=kind] .chip').forEach((b) => b.onclick = () => { form.kind = b.dataset.v; flash = ''; render(); });
  document.querySelectorAll('[data-chips=cat] .chip').forEach((b) => b.onclick = () => { form.cat = b.dataset.v; flash = ''; render(); });
  $('#add').onclick = () => {
    const a = num($('#amt').value); const m = $('#msg');
    if (!a) { m.textContent = 'اكتب مبلغ أكبر من صفر.'; return; }
    let d = now.getDate(); const dv = $('#day').value.trim();
    if (dv) { const v = parseInt(digits(dv), 10); if (!(v >= 1 && v <= now.getDate())) { m.textContent = 'اليوم لازم يكون من 1 لـ ' + now.getDate() + '.'; return; } d = v; }
    const e = { i: store.nx, m: THIS, d, k: form.kind, c: form.kind === 'i' ? 'in' : form.cat, a, n: $('#note').value.trim().slice(0, 30) };
    flash = 'اتسجل ✓'; save({ ...store, e: [...store.e, e], nx: store.nx + 1 });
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

let confirmImp = false, setMsg = '';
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
  <section><p class="eyebrow">هدف ادخار</p><h2>هدفك</h2>
  <label for="gn">${store.gn ? 'الهدف الحالي: ' + esc(store.gn) : 'اسم الهدف (لابتوب، كورس...)'}</label><input id="gn" type="text" maxlength="40">
  <label for="gt">المبلغ المطلوب (جنيه)</label><input id="gt" type="text" inputmode="decimal">
  <button class="btn sec" id="savegoal" type="button">حفظ الهدف</button>
  ${store.gt > 0 ? `<div class="facts"><div><span>${esc(store.gn)}</span><b>${fmt(store.gt)}</b></div><div><span>ادخرته</span><b>${fmt(totalSaved)}</b></div><div><span>الإنجاز</span><b>${Math.min(100, Math.round(totalSaved / store.gt * 100))}٪</b></div><div><span>باقي</span><b>${fmt(Math.max(0, store.gt - totalSaved))}</b></div></div>` : ''}</section>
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
  $('#savegoal').onclick = () => { const t = num($('#gt').value), n = $('#gn').value.trim(); if (n && t) { setMsg = 'اتحفظ الهدف ✓'; save({ ...store, gn: n.slice(0, 40), gt: t }); } else $('#smsg').textContent = 'اكتب اسم الهدف ومبلغه.'; };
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
  }, () => { loaded = true; syncState = 'مشكلة في الاتصال'; render(); });
});
