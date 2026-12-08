'use strict';
/* ============ Config ============ */
const SUPABASE_URL = 'https://rxtxysfhpcacaedmipki.supabase.co';
const SUPABASE_KEY = 'sb_publishable_16JYSu2BAGxf9FaY_rY13g_nfIUn7U0'; // chiave pubblica: i dati sono protetti dal login (RLS)
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

/* ============ Helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const fmt = n => EUR.format(Number(n) || 0);
const fmt0 = n => EUR0.format(Number(n) || 0);
const num = n => NUM.format(Number(n) || 0);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const mkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const curM = () => mkey(new Date());
const addM = (k, n) => { const [y, m] = k.split('-').map(Number); return mkey(new Date(y, m - 1 + n, 1)); };
const mLabel = (k, short) => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('it-IT', short ? { month: 'short' } : { month: 'long', year: 'numeric' }); };
const dim = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const dLabel = s => {
  if (s === today()) return 'Oggi';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (s === ymd(y)) return 'Ieri';
  const [a, b, c] = s.split('-').map(Number);
  return new Date(a, b - 1, c).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
};
const sum = (arr, f = x => x.amount) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const parseNum = s => {
  s = String(s ?? '').trim().replace(/[€\s]/g, '');
  if (!s) return NaN;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  return parseFloat(s);
};

const S = { user: null, profile: null, cats: [], catMap: new Map(), tx: [], goals: [], rec: [], tab: 'home', month: curM(), filter: { q: '', cat: '' }, started: false };
const cat = id => S.catMap.get(id);
const inMonth = k => S.tx.filter(t => t.date.startsWith(k));

function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => { t.className = 'toast'; }, 2800);
}
function chk(res) { if (res.error) { toast(res.error.message, true); throw res.error; } return res.data; }
function loading(on) { $('#loading').classList.toggle('off', !on); }

/* ============ Auth ============ */
function showAuth(mode = 'login') {
  loading(false);
  $('#app').hidden = true; $('#auth').hidden = false;
  const reg = mode === 'signup';
  $('#auth').innerHTML = `
  <form class="auth-card" id="auth-form">
    <div class="logo">🏡</div>
    <h1>Casa &amp; Conti</h1>
    <p>${reg ? 'Crea il tuo account' : 'Le tue spese, sempre sotto controllo'}</p>
    <label class="f">Email</label>
    <input type="email" name="email" autocomplete="email" required>
    <label class="f">Password</label>
    <input type="password" name="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required>
    <div class="btns"><button class="btn" type="submit">${reg ? 'Registrati' : 'Accedi'}</button></div>
    <button type="button" class="linkbtn" data-mode="${reg ? 'login' : 'signup'}">${reg ? 'Hai già un account? Accedi' : 'Non hai un account? Registrati'}</button>
    ${reg ? '' : '<button type="button" class="linkbtn" data-mode="reset">Password dimenticata?</button>'}
  </form>`;
  $('#auth-form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), email = f.get('email').trim(), password = f.get('password');
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try {
      if (reg) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) toast('Ti ho mandato una mail: clicca il link per confermare, poi accedi.');
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      toast(err.message === 'Invalid login credentials' ? 'Email o password errati' : err.message, true);
    } finally { btn.disabled = false; }
  };
  $$('#auth [data-mode]').forEach(b => b.onclick = async () => {
    if (b.dataset.mode === 'reset') {
      const email = $('#auth-form [name=email]').value.trim();
      if (!email) return toast('Scrivi prima la tua email', true);
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      toast(error ? error.message : 'Ti ho mandato una mail per reimpostare la password', !!error);
    } else showAuth(b.dataset.mode);
  });
}

async function askNewPassword() {
  const p = prompt('Scegli una nuova password (minimo 6 caratteri):');
  if (!p) return;
  const { error } = await sb.auth.updateUser({ password: p });
  toast(error ? error.message : 'Password aggiornata ✅', !!error);
}

async function boot() {
  sb.auth.onAuthStateChange((ev, sess) => {
    setTimeout(() => {
      if (ev === 'PASSWORD_RECOVERY') askNewPassword();
      if (sess && !S.started) { S.user = sess.user; start(); }
      if (ev === 'SIGNED_OUT') { S.user = null; S.started = false; showAuth(); }
    }, 0);
  });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) showAuth();
}

async function start() {
  if (S.started) return;
  S.started = true;
  $('#auth').hidden = true; $('#app').hidden = false;
  loading(true);
  try { await loadAll(); } catch (e) { console.error(e); }
  loading(false);
  render();
}

/* ============ Data ============ */
async function fetchAll(q) {
  const out = []; let from = 0; const size = 1000;
  for (;;) {
    const rows = chk(await q().range(from, from + size - 1));
    out.push(...rows);
    if (rows.length < size) return out;
    from += size;
  }
}

async function loadAll() {
  await sb.rpc('apply_recurring');
  const since = addM(curM(), -12) + '-01';
  const [p, c, g, r, t] = await Promise.all([
    sb.from('profiles').select('*').maybeSingle(),
    sb.from('categories').select('*').order('sort_order').order('name'),
    sb.from('goals').select('*').order('created_at'),
    sb.from('recurring').select('*').order('day_of_month'),
    fetchAll(() => sb.from('transactions').select('*').gte('date', since).order('date', { ascending: false }).order('id', { ascending: false }))
  ]);
  S.profile = chk(p) || { monthly_income: 0, payday: 27, savings_target_pct: 20 };
  S.cats = chk(c); S.catMap = new Map(S.cats.map(x => [x.id, x]));
  S.goals = chk(g); S.rec = chk(r); S.tx = t;
}

/* ============ Render ============ */
function render() {
  $$('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const showMonth = ['home', 'tx'].includes(S.tab);
  $$('.month-nav .icon-btn').forEach(b => { b.style.visibility = showMonth ? 'visible' : 'hidden'; });
  $('#month-label').textContent = showMonth ? mLabel(S.month) : { bills: 'Consumi di casa', goals: 'Obiettivi', settings: 'Impostazioni' }[S.tab];
  $('[data-act=next-month]').style.opacity = S.month >= curM() ? .3 : 1;
  const v = { home: viewHome, tx: viewTx, bills: viewBills, goals: viewGoals, settings: viewSettings }[S.tab];
  $('#view').innerHTML = v();
  if (S.tab === 'settings') mountSettings();
  if (S.tab === 'tx') mountTx();
}

function barChart(data, single) {
  const max = Math.max(1, ...data.flatMap(d => [d.a || 0, d.b || 0]));
  return `<div class="chart">${data.map(d => `
    <div class="col ${d.cur ? 'cur' : ''}">
      ${single ? `<div class="val">${d.a ? fmt0(d.a) : ''}</div>` : ''}
      <div class="bars">
        ${single ? `<div class="bar one" style="height:${(d.a || 0) / max * 100}%"></div>` :
        `<div class="bar inc" style="height:${(d.b || 0) / max * 100}%"></div><div class="bar exp" style="height:${(d.a || 0) / max * 100}%"></div>`}
      </div><span>${esc(d.label)}</span></div>`).join('')}</div>`;
}

function progress(pct) {
  const cls = pct > 100 ? 'over' : pct > 85 ? 'warn' : '';
  return `<div class="progress ${cls}"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>`;
}

/* ---------- HOME ---------- */
function monthStats(k) {
  const tx = inMonth(k);
  const exp = tx.filter(t => t.kind === 'expense'), inc = tx.filter(t => t.kind === 'income');
  const E = sum(exp), I = sum(inc);
  const base = I > 0 ? I : Number(S.profile.monthly_income || 0);
  return { tx, exp, inc, E, I, base };
}

function viewHome() {
  const M = S.month, isCur = M === curM();
  const { exp, E, I, base } = monthStats(M);
  const pct = Number(S.profile.savings_target_pct || 0);
  const saveT = base * pct / 100, spendable = base - saveT, left = spendable - E;
  const days = dim(M), dayN = isCur ? new Date().getDate() : days, daysLeft = isCur ? days - dayN + 1 : 0;
  const perDay = isCur && daysLeft > 0 ? left / daysLeft : 0;
  const todayS = sum(exp.filter(t => t.date === today()));
  const used = spendable > 0 ? E / spendable * 100 : 0;

  // per categoria
  const byCat = new Map();
  exp.forEach(t => byCat.set(t.category_id, (byCat.get(t.category_id) || 0) + Number(t.amount)));
  const prev = monthStats(addM(M, -1));
  const prevByCat = new Map();
  prev.exp.forEach(t => prevByCat.set(t.category_id, (prevByCat.get(t.category_id) || 0) + Number(t.amount)));
  const catRows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  // budget anche per categorie senza spese
  S.cats.filter(c => c.kind === 'expense' && c.monthly_budget && !byCat.has(c.id)).forEach(c => catRows.push([c.id, 0]));

  const needs = sum(exp.filter(t => t.necessity === 'need')), wants = sum(exp.filter(t => t.necessity === 'want'));
  const other = E - needs - wants;
  const savedReal = base - E;

  // trend 6 mesi
  const trend = []; for (let i = 5; i >= 0; i--) { const k = addM(M, -i); const s = monthStats(k); trend.push({ label: mLabel(k, true), a: s.E, b: s.I, cur: k === M }); }

  const tips = insights({ M, isCur, exp, E, I, base, spendable, left, perDay, todayS, daysLeft, byCat, prevByCat, prev, needs, wants, dayN });

  return `
  <section class="card hero">
    <div class="lbl">${isCur ? 'Speso questo mese' : 'Speso a ' + esc(mLabel(M))}</div>
    <div class="big">${fmt(E)}</div>
    ${base > 0 ? `<small>su un budget di ${fmt0(spendable)} (entrate ${fmt0(base)} − risparmio ${pct}%)</small>${progress(used)}` :
      `<small>Imposta il tuo stipendio in Impostazioni per vedere il budget</small>`}
    <div class="grid3">
      ${isCur ? `<div class="stat"><div class="lbl">Oggi</div><b>${fmt(todayS)}</b></div>
      <div class="stat"><div class="lbl">Al giorno puoi</div><b class="${perDay < 0 ? 'neg' : 'pos'}">${base > 0 ? fmt(Math.max(0, perDay)) : '—'}</b></div>` :
      `<div class="stat"><div class="lbl">Entrate</div><b class="pos">${fmt0(I)}</b></div><div class="stat"><div class="lbl">Uscite</div><b>${fmt0(E)}</b></div>`}
      <div class="stat"><div class="lbl">${isCur ? 'Ti restano' : 'Risparmiato'}</div><b class="${(isCur ? left : savedReal) < 0 ? 'neg' : 'pos'}">${fmt0(isCur ? left : savedReal)}</b></div>
    </div>
  </section>

  ${tips.length ? `<section class="card"><h2>Consigli e incoraggiamenti</h2>${tips.map(t => `<div class="insight"><span class="e">${t[0]}</span><span>${t[1]}</span></div>`).join('')}</section>` : ''}

  <section class="card">
    <h2>Necessarie vs superflue <small>regola 50/30/20</small></h2>
    <div class="stack">
      ${base > 0 ? `<i style="width:${needs / base * 100}%;background:var(--blue)"></i><i style="width:${wants / base * 100}%;background:var(--amber)"></i><i style="width:${other / base * 100}%;background:#94a3b8"></i>` : ''}
    </div>
    <div class="legend">
      <span><i class="dot" style="background:var(--blue)"></i>Necessarie ${fmt0(needs)}${base ? ` · ${Math.round(needs / base * 100)}%` : ''} <small>(ideale ≤50%)</small></span>
      <span><i class="dot" style="background:var(--amber)"></i>Superflue ${fmt0(wants)}${base ? ` · ${Math.round(wants / base * 100)}%` : ''} <small>(ideale ≤30%)</small></span>
      ${other > 0.005 ? `<span><i class="dot" style="background:#94a3b8"></i>Da classificare ${fmt0(other)}</span>` : ''}
      ${base ? `<span><i class="dot" style="background:var(--chip)"></i>Risparmio ${Math.round(savedReal / base * 100)}% <small>(ideale ≥20%)</small></span>` : ''}
    </div>
  </section>

  <section class="card">
    <h2>Dove vanno i soldi <small>${fmt0(E)}</small></h2>
    ${catRows.length ? catRows.map(([id, v]) => {
      const c = cat(id) || { name: 'Da categorizzare', icon: '❔', color: '#94a3b8' };
      const p = prevByCat.get(id) || 0;
      const b = Number(c.monthly_budget || 0);
      return `<div class="catline">
        <span class="ic" style="background:${c.color}22">${c.icon}</span>
        <div><div>${esc(c.name)}</div>${b ? progress(v / b * 100) : progress(E ? v / E * 100 : 0)}</div>
        <div class="r">${fmt(v)}<small>${b ? `di ${fmt0(b)}` : E ? Math.round(v / E * 100) + '%' : ''}${p ? ` · ${v >= p ? '▲' : '▼'} ${fmt0(Math.abs(v - p))}` : ''}</small></div>
      </div>`;
    }).join('') : `<div class="empty"><span class="e">🧾</span>Nessuna spesa in questo mese.<br>Tocca + per aggiungerne una.</div>`}
  </section>

  <section class="card">
    <h2>Ultimi 6 mesi <small><i class="dot" style="background:var(--accent)"></i>entrate <i class="dot" style="background:var(--red);margin-left:6px"></i>uscite</small></h2>
    ${barChart(trend)}
  </section>`;
}

function insights(x) {
  const out = [];
  const P = S.profile;
  if (!Number(P.monthly_income) && !x.I) out.push(['👋', 'Inserisci il tuo <b>stipendio</b> in Impostazioni: così calcolo quanto puoi spendere ogni giorno.']);
  if (x.isCur && x.base > 0) {
    if (x.left >= 0) out.push(['💪', `Sei in linea! Puoi spendere ancora <b>${fmt(x.perDay)}</b> al giorno per i prossimi ${x.daysLeft} giorni e risparmiare il ${P.savings_target_pct}%.`]);
    else out.push(['⚠️', `Hai superato il budget del mese di <b>${fmt(-x.left)}</b>. Da qui a fine mese prova a limitare Ristoranti, Shopping e Svago.`]);
    if (x.todayS === 0 && new Date().getHours() >= 12) out.push(['🌱', 'Oggi ancora nessuna spesa. Ottimo lavoro!']);
    // confronto con il mese scorso alla stessa data
    const prevSame = sum(x.prev.exp.filter(t => Number(t.date.slice(8)) <= x.dayN));
    if (prevSame > 0 && x.E > 0) {
      const d = (x.E - prevSame) / prevSame * 100;
      if (d <= -5) out.push(['👏', `Stai spendendo il <b>${Math.round(-d)}% in meno</b> rispetto a ${mLabel(addM(x.M, -1), true)} alla stessa data.`]);
      else if (d >= 10) out.push(['📈', `Stai spendendo il <b>${Math.round(d)}% in più</b> rispetto a ${mLabel(addM(x.M, -1), true)} alla stessa data.`]);
    }
  }
  // streak senza spese superflue
  if (x.isCur) {
    const wantDays = new Set(S.tx.filter(t => t.kind === 'expense' && t.necessity === 'want').map(t => t.date));
    let streak = 0; const d = new Date();
    while (streak < 60 && !wantDays.has(ymd(d))) { streak++; d.setDate(d.getDate() - 1); }
    if (streak >= 2 && S.tx.length) out.push(['🔥', `<b>${streak} giorni di fila</b> senza spese superflue. Continua così!`]);
  }
  if (x.base > 0 && x.wants / x.base > 0.3) out.push(['🍕', `Le spese superflue sono il <b>${Math.round(x.wants / x.base * 100)}%</b> delle entrate (ideale massimo 30%).`]);
  // budget categorie
  S.cats.filter(c => c.monthly_budget).forEach(c => {
    const v = x.byCat.get(c.id) || 0, p = v / c.monthly_budget * 100;
    if (p > 100) out.push(['🚨', `${c.icon} ${esc(c.name)}: budget superato di <b>${fmt(v - c.monthly_budget)}</b>.`]);
    else if (p >= 85) out.push(['🟠', `${c.icon} ${esc(c.name)}: hai usato il <b>${Math.round(p)}%</b> del budget.`]);
  });
  // maggiore aumento per categoria
  let worst = null;
  x.byCat.forEach((v, id) => { const p = x.prevByCat.get(id) || 0; if (p > 20 && v - p > 30 && (!worst || v - p > worst[1])) worst = [id, v - p]; });
  if (worst && cat(worst[0])) out.push(['🔎', `${cat(worst[0]).icon} ${esc(cat(worst[0]).name)}: <b>+${fmt0(worst[1])}</b> rispetto al mese scorso.`]);
  // abbonamenti
  const sub = S.cats.find(c => c.name === 'Abbonamenti');
  if (sub) { const v = x.byCat.get(sub.id) || 0; if (v > 25) out.push(['📺', `Gli abbonamenti ti costano <b>${fmt(v)}</b> al mese (${fmt0(v * 12)} all'anno). Li usi tutti?`]); }
  const unc = x.exp.filter(t => !t.category_id).length;
  if (unc) out.push(['🏷️', `<b>${unc}</b> spese senza categoria: vai in Movimenti e sistemale, così le statistiche sono più precise (imparo dalle tue correzioni).`]);
  // obiettivi
  const g = S.goals.find(g => Number(g.saved_amount) < Number(g.target_amount));
  if (g) out.push(['🎯', `Obiettivo "${esc(g.name)}": sei al <b>${Math.round(g.saved_amount / g.target_amount * 100)}%</b>. Mancano ${fmt0(g.target_amount - g.saved_amount)}.`]);
  return out.slice(0, 7);
}

/* ---------- MOVIMENTI ---------- */
function viewTx() {
  const q = S.filter.q.toLowerCase();
  let tx = inMonth(S.month);
  if (S.filter.cat === 'none') tx = tx.filter(t => !t.category_id);
  else if (S.filter.cat) tx = tx.filter(t => String(t.category_id) === S.filter.cat);
  if (q) tx = tx.filter(t => `${t.merchant || ''} ${t.description || ''} ${cat(t.category_id)?.name || ''}`.toLowerCase().includes(q));
  const days = new Map(); tx.forEach(t => { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); });
  return `
  <div class="toolbar">
    <input id="f-q" type="search" placeholder="Cerca…" value="${esc(S.filter.q)}">
    <select id="f-cat"><option value="">Tutte</option><option value="none" ${S.filter.cat === 'none' ? 'selected' : ''}>❔ Senza categoria</option>
      ${S.cats.map(c => `<option value="${c.id}" ${S.filter.cat === String(c.id) ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select>
  </div>
  <div class="toolbar">
    <button class="btn sec sm" data-act="import">⬆️ Importa CSV N26</button>
    <button class="btn sec sm" data-act="export">⬇️ Esporta</button>
  </div>
  <div class="row between" style="font-size:14px;color:var(--muted);padding:4px">
    <span>${tx.length} movimenti</span><span>Uscite ${fmt(sum(tx.filter(t => t.kind === 'expense')))} · Entrate ${fmt(sum(tx.filter(t => t.kind === 'income')))}</span>
  </div>
  ${days.size ? [...days.entries()].map(([d, list]) => `
    <div class="daygroup"><div class="dayhead"><span>${esc(dLabel(d))}</span><span>${fmt(sum(list.filter(t => t.kind === 'expense')))}</span></div>
    <div class="list">${list.map(txRow).join('')}</div></div>`).join('') :
    `<div class="empty"><span class="e">📭</span>Nessun movimento.</div>`}`;
}
function mountTx() {
  const q = $('#f-q');
  q.oninput = () => { S.filter.q = q.value; const pos = q.selectionStart; render(); const n = $('#f-q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#f-cat').onchange = e => { S.filter.cat = e.target.value; render(); };
}
function txRow(t) {
  const c = cat(t.category_id);
  const title = t.merchant || t.description || c?.name || 'Movimento';
  const sub = [c ? esc(c.name) : '<i class="want">Da categorizzare</i>'];
  if (t.necessity === 'want') sub.push('<i class="want">superflua</i>');
  if (t.quantity) sub.push(`${num(t.quantity)} ${esc(c?.unit || '')}`);
  if (t.source === 'shortcut') sub.push('⚡ Apple Pay');
  if (t.source === 'notification') sub.push('🔔 N26');
  if (t.source === 'recurring') sub.push('🔁 fissa');
  if (t.merchant && t.description && t.source !== 'shortcut') sub.push(esc(t.description));
  return `<button class="tx" data-tx="${t.id}">
    <span class="ic" style="background:${c ? c.color : '#94a3b8'}22">${c ? c.icon : '❔'}</span>
    <span class="mid"><b>${esc(title)}</b><small>${sub.join(' · ')}</small></span>
    <span class="amt ${t.kind}">${t.kind === 'income' ? '+' : '−'}${fmt(t.amount)}</span></button>`;
}

/* ---------- ADD / EDIT ---------- */
function openTx(id, preset = {}) {
  const t = id ? S.tx.find(x => x.id === id) : null;
  const st = {
    kind: t?.kind || preset.kind || 'expense',
    cat: t ? t.category_id : (preset.cat ?? null),
    nec: t?.necessity ?? null, necTouched: !!t?.necessity
  };
  if (!t && st.cat && cat(st.cat)) st.nec = cat(st.cat).is_essential ? 'need' : 'want';
  const card = sheet(`
    <h3>${t ? 'Modifica movimento' : 'Nuovo movimento'}</h3>
    <div class="seg kind" id="m-kind"><button type="button" data-v="expense">Uscita</button><button type="button" data-v="income">Entrata</button></div>
    <input class="amount-in" id="m-amount" inputmode="decimal" placeholder="0,00 €" value="${t ? String(t.amount).replace('.', ',') : ''}">
    <label class="f">Categoria</label><div class="chips" id="m-cats"></div>
    <div id="m-nec-wrap"><label class="f">È una spesa…</label>
      <div class="seg" id="m-nec"><button type="button" data-v="need">✅ Necessaria</button><button type="button" data-v="want">🍩 Superflua</button></div></div>
    <div id="m-unit"></div>
    <div class="grid2"><div><label class="f">Data</label><input type="date" id="m-date" value="${t?.date || today()}"></div>
      <div><label class="f">Esercente / chi</label><input id="m-merchant" value="${esc(t?.merchant || '')}" placeholder="es. Esselunga"></div></div>
    <label class="f">Nota</label><input id="m-desc" value="${esc(t?.description || '')}" placeholder="facoltativa">
    ${t ? '' : `<label class="check"><input type="checkbox" id="m-rec"> Ripeti ogni mese (spesa fissa)</label>`}
    <div class="btns">${t ? '<button class="btn danger" id="m-del" style="width:auto">Elimina</button>' : ''}<button class="btn" id="m-save">Salva</button></div>`);
  const draw = () => {
    $$('#m-kind button', card).forEach(b => b.classList.toggle('on', b.dataset.v === st.kind));
    $('#m-cats', card).innerHTML = S.cats.filter(c => c.kind === st.kind).map(c =>
      `<button type="button" class="chip ${c.id === st.cat ? 'on' : ''}" data-c="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('');
    $('#m-nec-wrap', card).hidden = st.kind !== 'expense';
    $$('#m-nec button', card).forEach(b => b.classList.toggle('on', b.dataset.v === st.nec));
    const c = cat(st.cat);
    const u = $('#m-unit', card);
    if (c?.unit) {
      if (!u.dataset.for || u.dataset.for !== String(c.id)) {
        u.dataset.for = c.id;
        u.innerHTML = `<label class="f">Consumo (${esc(c.unit)}) e periodo della bolletta — facoltativi</label>
          <input id="m-qty" inputmode="decimal" placeholder="es. 230 ${esc(c.unit)}" value="${t?.quantity ? String(t.quantity).replace('.', ',') : ''}">
          <div class="grid2" style="margin-top:8px"><input type="date" id="m-ps" value="${t?.period_start || ''}"><input type="date" id="m-pe" value="${t?.period_end || ''}"></div>`;
      }
    } else { u.innerHTML = ''; delete u.dataset.for; }
  };
  draw();
  if (!t) setTimeout(() => $('#m-amount', card)?.focus(), 250);
  card.addEventListener('click', e => {
    const k = e.target.closest('#m-kind button'); if (k) { st.kind = k.dataset.v; st.cat = null; draw(); }
    const c = e.target.closest('[data-c]');
    if (c) { st.cat = Number(c.dataset.c); if (!st.necTouched && cat(st.cat)) st.nec = cat(st.cat).is_essential ? 'need' : 'want'; draw(); }
    const n = e.target.closest('#m-nec button'); if (n) { st.nec = n.dataset.v; st.necTouched = true; draw(); }
  });
  $('#m-save', card).onclick = async () => {
    const amount = parseNum($('#m-amount', card).value);
    if (!(amount > 0)) return toast('Inserisci un importo', true);
    const qty = $('#m-qty', card) ? parseNum($('#m-qty', card).value) : NaN;
    const row = {
      user_id: S.user.id, kind: st.kind, amount: Math.round(amount * 100) / 100, category_id: st.cat,
      date: $('#m-date', card).value || today(),
      merchant: $('#m-merchant', card).value.trim() || null,
      description: $('#m-desc', card).value.trim() || null,
      necessity: st.kind === 'expense' ? st.nec : null,
      quantity: qty > 0 ? qty : null,
      period_start: $('#m-ps', card)?.value || null, period_end: $('#m-pe', card)?.value || null
    };
    loading(true);
    try {
      if (t) {
        chk(await sb.from('transactions').update(row).eq('id', t.id));
        if (row.category_id && row.category_id !== t.category_id && row.merchant) await learnRule(t, row);
      } else {
        chk(await sb.from('transactions').insert({ ...row, source: 'manual' }));
        if ($('#m-rec', card)?.checked) {
          chk(await sb.from('recurring').insert({
            user_id: S.user.id, name: row.merchant || row.description || cat(row.category_id)?.name || 'Spesa fissa',
            amount: row.amount, kind: row.kind, category_id: row.category_id,
            day_of_month: Number(row.date.slice(8)), last_generated: row.date
          }));
        }
      }
      closeSheet(); await loadAll(); render(); toast('Salvato ✅');
    } catch (e) { console.error(e); } finally { loading(false); }
  };
  if (t) $('#m-del', card).onclick = async () => {
    if (!confirm('Eliminare questo movimento?')) return;
    chk(await sb.from('transactions').delete().eq('id', t.id));
    closeSheet(); await loadAll(); render(); toast('Eliminato');
  };
}

async function learnRule(t, row) {
  const pattern = row.merchant.toLowerCase().trim().slice(0, 60);
  await sb.from('merchant_rules').upsert({ user_id: S.user.id, pattern, category_id: row.category_id }, { onConflict: 'user_id,pattern' });
  const others = S.tx.filter(x => x.id !== t.id && (x.merchant || '').toLowerCase().trim() === pattern && x.category_id !== row.category_id);
  if (others.length && confirm(`Imparato! D'ora in poi "${row.merchant}" sarà ${cat(row.category_id)?.name}.\nVuoi aggiornare anche gli altri ${others.length} movimenti di questo esercente?`)) {
    const c = cat(row.category_id);
    chk(await sb.from('transactions').update({ category_id: row.category_id, necessity: c?.is_essential ? 'need' : 'want' }).in('id', others.map(o => o.id)));
  }
}

/* ---------- CONSUMI ---------- */
function viewBills() {
  const utils = S.cats.filter(c => c.unit);
  const months = []; for (let i = 11; i >= 0; i--) months.push(addM(curM(), -i));
  const casa = S.cats.filter(c => ['Casa', 'Utenze'].includes(c.group_name)).map(c => c.id);
  const casaTrend = months.slice(-6).map(k => ({ label: mLabel(k, true), a: sum(inMonth(k).filter(t => t.kind === 'expense' && casa.includes(t.category_id))), cur: k === curM() }));
  const year = String(new Date().getFullYear());
  return `
  <section class="card">
    <h2>Costi di casa <small>affitto + utenze, ultimi 6 mesi</small></h2>
    ${barChart(casaTrend, true)}
    <div class="note">Media mensile: <b>${fmt(sum(casaTrend, d => d.a) / Math.max(1, casaTrend.filter(d => d.a).length))}</b></div>
  </section>
  ${utils.map(c => {
    const list = S.tx.filter(t => t.category_id === c.id && t.kind === 'expense');
    const yearList = list.filter(t => t.date.startsWith(year));
    const withQ = list.filter(t => Number(t.quantity) > 0);
    const unitCost = withQ.length ? sum(withQ) / sum(withQ, t => t.quantity) : 0;
    const trend = months.map(k => ({ label: mLabel(k, true).slice(0, 3), a: sum(list.filter(t => t.date.startsWith(k))), cur: k === curM() }));
    return `<section class="card">
      <h2><span>${c.icon} ${esc(c.name)}</span><button class="btn sm" data-act="add-bill" data-c="${c.id}">+ Bolletta</button></h2>
      <div class="grid3" style="margin-top:0">
        <div class="stat"><div class="lbl">Speso ${year}</div><b>${fmt0(sum(yearList))}</b></div>
        <div class="stat"><div class="lbl">Consumo ${year}</div><b>${num(sum(yearList, t => t.quantity))} ${esc(c.unit)}</b></div>
        <div class="stat"><div class="lbl">Costo medio</div><b>${unitCost ? fmt(unitCost) + '/' + esc(c.unit) : '—'}</b></div>
      </div>
      ${list.length ? barChart(trend, true) + `<div class="list" style="margin-top:10px">${list.slice(0, 4).map(txRow).join('')}</div>` :
      `<div class="empty" style="padding:18px">Nessuna bolletta registrata.<br><small>Aggiungi importo e consumo (${esc(c.unit)}) per vedere l'andamento.</small></div>`}
    </section>`;
  }).join('')}`;
}

/* ---------- OBIETTIVI ---------- */
function viewGoals() {
  const P = S.profile, base = Number(P.monthly_income || 0);
  // risparmio reale ultimi 3 mesi completi
  const last3 = [1, 2, 3].map(i => { const s = monthStats(addM(curM(), -i)); return s.tx.length ? s.I - s.E : null; }).filter(v => v !== null);
  const avgSave = last3.length ? sum(last3, v => v) / last3.length : null;
  return `
  <section class="card hero">
    <div class="lbl">Obiettivo di risparmio mensile</div>
    <div class="big">${fmt0(base * P.savings_target_pct / 100)}</div>
    <small>${P.savings_target_pct}% del tuo stipendio${avgSave !== null ? ` · negli ultimi mesi hai risparmiato in media <b class="${avgSave >= 0 ? 'pos' : 'neg'}">${fmt0(avgSave)}</b>/mese` : ''}</small>
  </section>
  ${S.goals.map(g => {
    const p = g.saved_amount / g.target_amount * 100, miss = g.target_amount - g.saved_amount;
    let extra = '';
    if (g.deadline && miss > 0) {
      const now = new Date(), [y, m] = g.deadline.split('-').map(Number);
      const months = Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
      extra = `Per arrivarci entro il ${new Date(g.deadline).toLocaleDateString('it-IT')} metti da parte <b>${fmt0(miss / months)}/mese</b>.`;
    } else if (miss > 0 && avgSave > 0) extra = `Al tuo ritmo medio ci arrivi in circa <b>${Math.ceil(miss / avgSave)} mesi</b>.`;
    return `<section class="card">
      <h2><span>${g.icon} ${esc(g.name)}</span><button class="btn sec sm" data-act="edit-goal" data-g="${g.id}">Modifica</button></h2>
      <div class="row between"><b style="font-size:22px">${fmt(g.saved_amount)}</b><small>di ${fmt(g.target_amount)}</small></div>
      ${progress(Math.min(p, 100))}
      <div class="note">${p >= 100 ? '🎉 Obiettivo raggiunto! Complimenti!' : `${Math.round(p)}% · mancano ${fmt0(miss)}. ${extra}`}</div>
      ${p < 100 ? `<div class="btns"><button class="btn sm" data-act="deposit" data-g="${g.id}">+ Aggiungi risparmio</button></div>` : ''}
    </section>`;
  }).join('')}
  <button class="btn sec" data-act="new-goal" style="margin-top:8px">🎯 Nuovo obiettivo</button>
  ${S.goals.length ? '' : `<div class="empty"><span class="e">🎯</span>Crea un obiettivo: un fondo emergenze, una vacanza, un'auto…<br>Ti dico quanto mettere da parte ogni mese.</div>`}`;
}

function openGoal(id) {
  const g = id ? S.goals.find(x => x.id === id) : null;
  const card = sheet(`<h3>${g ? 'Modifica obiettivo' : 'Nuovo obiettivo'}</h3>
    <div class="grid2" style="grid-template-columns:70px 1fr"><div><label class="f">Icona</label><input id="g-icon" value="${esc(g?.icon || '🎯')}"></div>
    <div><label class="f">Nome</label><input id="g-name" value="${esc(g?.name || '')}" placeholder="es. Fondo emergenze"></div></div>
    <div class="grid2"><div><label class="f">Obiettivo (€)</label><input id="g-target" inputmode="decimal" value="${g ? String(g.target_amount).replace('.', ',') : ''}"></div>
    <div><label class="f">Già messi da parte (€)</label><input id="g-saved" inputmode="decimal" value="${g ? String(g.saved_amount).replace('.', ',') : '0'}"></div></div>
    <label class="f">Entro (facoltativo)</label><input type="date" id="g-deadline" value="${g?.deadline || ''}">
    <div class="btns">${g ? '<button class="btn danger" id="g-del" style="width:auto">Elimina</button>' : ''}<button class="btn" id="g-save">Salva</button></div>`);
  $('#g-save', card).onclick = async () => {
    const row = { user_id: S.user.id, icon: $('#g-icon', card).value.trim() || '🎯', name: $('#g-name', card).value.trim(), target_amount: parseNum($('#g-target', card).value), saved_amount: parseNum($('#g-saved', card).value) || 0, deadline: $('#g-deadline', card).value || null };
    if (!row.name || !(row.target_amount > 0)) return toast('Inserisci nome e importo', true);
    chk(g ? await sb.from('goals').update(row).eq('id', g.id) : await sb.from('goals').insert(row));
    closeSheet(); await loadAll(); render(); toast('Obiettivo salvato 🎯');
  };
  if (g) $('#g-del', card).onclick = async () => { if (!confirm('Eliminare l\'obiettivo?')) return; chk(await sb.from('goals').delete().eq('id', g.id)); closeSheet(); await loadAll(); render(); };
}
async function deposit(id) {
  const g = S.goals.find(x => x.id === id);
  const v = parseNum(prompt(`Quanto aggiungi a "${g.name}"?`, '50'));
  if (!(v > 0)) return;
  const nv = Number(g.saved_amount) + v;
  chk(await sb.from('goals').update({ saved_amount: nv }).eq('id', id));
  await loadAll(); render();
  toast(nv >= g.target_amount ? '🎉 Obiettivo raggiunto!' : `Bravo! +${fmt(v)} 💪`);
}

/* ---------- IMPOSTAZIONI ---------- */
function viewSettings() {
  const P = S.profile;
  const exp = S.cats.filter(c => c.kind === 'expense'), inc = S.cats.filter(c => c.kind === 'income');
  const catEdit = c => `<div class="catline" data-cat="${c.id}">
      <span class="ic" style="background:${c.color}22">${c.icon}</span>
      <div><div>${esc(c.name)}</div><small>${c.kind === 'expense' ? `<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" class="c-ess" style="width:16px;height:16px;-webkit-appearance:auto;appearance:auto" ${c.is_essential ? 'checked' : ''}> necessaria</label>` : 'entrata'}</small></div>
      <div style="display:flex;gap:6px;align-items:center">${c.kind === 'expense' ? `<input class="c-budget" inputmode="decimal" placeholder="budget €" style="width:92px;padding:8px" value="${c.monthly_budget ? String(c.monthly_budget).replace('.', ',') : ''}">` : ''}
      <button class="icon-btn c-del" style="font-size:18px;width:30px" aria-label="Elimina">🗑</button></div></div>`;
  const ingestUrl = `${SUPABASE_URL}/rest/v1/rpc/ingest_payment`;
  const notifUrl = `${SUPABASE_URL}/rest/v1/rpc/ingest_notification`;
  const notifBody = `{"p_token":"${P.ingest_token || ''}","p_title":"[notification_title]","p_text":"[notification]"}`;
  return `
  <section class="card">
    <h2>Il mio stipendio</h2>
    <div class="grid2"><div><label class="f">Stipendio netto mensile (€)</label><input id="p-income" inputmode="decimal" value="${P.monthly_income ? String(P.monthly_income).replace('.', ',') : ''}" placeholder="es. 1800"></div>
    <div><label class="f">Giorno di accredito</label><input id="p-payday" type="number" min="1" max="31" value="${P.payday}"></div></div>
    <label class="f">Quanto vuoi risparmiare ogni mese: <b id="p-pct-l">${P.savings_target_pct}%</b></label>
    <input id="p-pct" type="range" min="0" max="60" step="5" value="${P.savings_target_pct}" style="padding:0;background:none">
    <div class="btns"><button class="btn" data-act="save-profile">Salva</button></div>
  </section>

  <section class="card">
    <h2>🤖 Movimenti N26 in automatico (Android)</h2>
    <p class="note" style="margin-top:0">Il telefono legge le notifiche dell'app N26 (pagamenti, bonifici ricevuti, stipendio, addebiti) e le registra qui da solo, con importo, esercente e categoria. Pagamenti rifiutati e notifiche senza importo vengono ignorati.</p>
    <ol class="steps">
      <li>Installa <b>MacroDroid</b> dal Play Store (gratis) e aprilo.</li>
      <li><b>Aggiungi macro</b> → Trigger <b>+</b> → <b>Notifica</b> → <b>Notifica ricevuta</b> → <b>Seleziona applicazioni</b> → <b>N26</b> → testo: <i>Qualsiasi</i>. Concedi a MacroDroid l'<b>accesso alle notifiche</b> quando lo chiede.</li>
      <li>Azioni <b>+</b> → <b>Web</b> → <b>Richiesta HTTP</b>. Metodo <b>POST</b>, URL:
        <div class="copybox"><code>${esc(notifUrl)}</code><button class="btn sec sm" data-copy="${esc(notifUrl)}">Copia</button></div></li>
      <li>Scheda <b>Intestazioni</b> (Headers): aggiungi <code>apikey</code> con valore:
        <div class="copybox"><code>${esc(SUPABASE_KEY)}</code><button class="btn sec sm" data-copy="${esc(SUPABASE_KEY)}">Copia</button></div></li>
      <li>Scheda <b>Corpo</b> (Body): tipo contenuto <code>application/json</code>, incolla esattamente questo testo (contiene già il tuo codice segreto e le variabili della notifica):
        <div class="copybox"><code>${esc(notifBody)}</code><button class="btn sec sm" data-copy="${esc(notifBody)}">Copia</button></div></li>
      <li>Salva la macro con un nome, es. <i>N26 → Casa &amp; Conti</i>. Fatto!</li>
    </ol>
    <p class="note">Consiglio: in Android → Impostazioni → Batteria, metti MacroDroid su <b>Senza restrizioni</b>, così funziona anche a schermo spento. Se una notifica non viene riconosciuta bene, correggila in Movimenti: dalla volta dopo l'esercente viene categorizzato da solo.</p>
    <div class="btns"><button class="btn sec sm" data-act="test-ingest">Prova il collegamento</button><button class="btn sec sm" data-act="rotate">Rigenera codice</button></div>
    <p class="note">Il codice segreto è come una password: non condividerlo. Se lo rigeneri, aggiorna il corpo della richiesta in MacroDroid. Per recuperare movimenti passati usa <b>Movimenti → Importa CSV N26</b> (i doppioni vengono saltati).</p>
  </section>

  <details class="card">
    <summary style="font-weight:650;cursor:pointer">⚡ Anche su iPhone? (pagamenti Apple Pay)</summary>
    <p class="note">Ogni volta che paghi con la carta N26 tramite Apple Pay, l'iPhone registra la spesa qui da solo, con categoria automatica.</p>
    <ol class="steps">
      <li>Apri l'app <b>Comandi</b> → <b>Automazione</b> → <b>+</b> → <b>Transazione</b>.</li>
      <li>Scegli la carta <b>N26</b>, lascia tutte le categorie/esercenti, scegli <b>Esegui immediatamente</b> → Avanti → <b>Nuova automazione vuota</b>.</li>
      <li>Aggiungi l'azione <b>Ottieni contenuto dell'URL</b> e incolla questo URL:
        <div class="copybox"><code>${esc(ingestUrl)}</code><button class="btn sec sm" data-copy="${esc(ingestUrl)}">Copia</button></div></li>
      <li>Tocca la freccia ▸ dell'azione: <b>Metodo</b> = POST. In <b>Intestazioni</b> aggiungi <code>apikey</code> con valore:
        <div class="copybox"><code>${esc(SUPABASE_KEY)}</code><button class="btn sec sm" data-copy="${esc(SUPABASE_KEY)}">Copia</button></div></li>
      <li><b>Corpo richiesta</b> = JSON, aggiungi 3 campi di tipo Testo:
        <br>• <code>p_token</code> → il tuo codice segreto:
        <div class="copybox"><code>${esc(P.ingest_token || '')}</code><button class="btn sec sm" data-copy="${esc(P.ingest_token || '')}">Copia</button></div>
        • <code>p_amount</code> → tocca e scegli la variabile <b>Input comando rapido → Importo</b><br>
        • <code>p_merchant</code> → variabile <b>Input comando rapido → Esercente</b></li>
      <li>(Facoltativo) aggiungi <b>Mostra notifica</b> con il <i>Contenuto dell'URL</i> per vedere la conferma.</li>
    </ol>
    <p class="note">Su iPhone arrivano solo i pagamenti fatti con Apple Pay. Se usi già Android per le notifiche N26, non attivare anche questa automazione, o le spese Apple Pay verrebbero registrate due volte.</p>
  </details>

  <section class="card">
    <h2>Spese fisse mensili <small>vengono aggiunte da sole</small></h2>
    ${S.rec.length ? S.rec.map(r => `<div class="catline"><span class="ic" style="background:var(--chip)">${cat(r.category_id)?.icon || '🔁'}</span>
      <div><div>${esc(r.name)}</div><small>ogni mese il giorno ${r.day_of_month}</small></div>
      <div style="display:flex;gap:6px;align-items:center"><b class="${r.kind === 'income' ? 'pos' : ''}">${fmt(r.amount)}</b><button class="icon-btn" style="font-size:18px;width:30px" data-act="del-rec" data-r="${r.id}">🗑</button></div></div>`).join('') :
      '<p class="note">Nessuna. Quando aggiungi un movimento (affitto, mutuo, rata, abbonamento…) spunta "Ripeti ogni mese".</p>'}
  </section>

  <section class="card">
    <h2>Categorie e budget <small>budget mensile facoltativo</small></h2>
    ${exp.map(catEdit).join('')}
    <h2 style="margin-top:14px">Entrate</h2>
    ${inc.map(catEdit).join('')}
    <div class="btns"><button class="btn sec" data-act="new-cat">+ Nuova categoria</button></div>
  </section>

  <section class="card">
    <h2>Account</h2>
    <p class="note" style="margin-top:0">${esc(S.user.email)}</p>
    <div class="btns"><button class="btn sec" data-act="export">Esporta tutto (CSV)</button><button class="btn sec" data-act="logout">Esci</button></div>
    <p class="note">💡 Per usarla come un'app — <b>Android</b>: apri questa pagina in Chrome → menu ⋮ → <b>Installa app</b> (o Aggiungi a schermata Home). <b>iPhone</b>: Safari → Condividi → <b>Aggiungi alla schermata Home</b>. Stesso account su entrambi: i dati sono sincronizzati.</p>
  </section>`;
}
function mountSettings() {
  $('#p-pct').oninput = e => { $('#p-pct-l').textContent = e.target.value + '%'; };
  $$('[data-cat]').forEach(el => {
    const id = Number(el.dataset.cat);
    const b = $('.c-budget', el), e = $('.c-ess', el);
    if (b) b.onchange = async () => { const v = parseNum(b.value); chk(await sb.from('categories').update({ monthly_budget: v > 0 ? v : null }).eq('id', id)); cat(id).monthly_budget = v > 0 ? v : null; toast('Budget salvato'); };
    if (e) e.onchange = async () => { chk(await sb.from('categories').update({ is_essential: e.checked }).eq('id', id)); cat(id).is_essential = e.checked; toast('Salvato'); };
    $('.c-del', el).onclick = async () => {
      const n = S.tx.filter(t => t.category_id === id).length;
      if (!confirm(`Eliminare la categoria "${cat(id).name}"?${n ? `\n${n} movimenti resteranno senza categoria.` : ''}`)) return;
      chk(await sb.from('categories').delete().eq('id', id)); await loadAll(); render();
    };
  });
}
function openNewCat() {
  const card = sheet(`<h3>Nuova categoria</h3>
    <div class="seg kind" id="n-kind"><button type="button" data-v="expense" class="on">Uscita</button><button type="button" data-v="income">Entrata</button></div>
    <div class="grid2" style="grid-template-columns:70px 1fr"><div><label class="f">Icona</label><input id="n-icon" value="📌"></div><div><label class="f">Nome</label><input id="n-name" placeholder="es. Animali"></div></div>
    <label class="f">Unità di consumo (facoltativa, es. kWh, litri)</label><input id="n-unit">
    <label class="f">Parole chiave per riconoscerla (separate da virgola)</label><input id="n-kw" placeholder="es. arcaplanet, zooplus, veterinario">
    <label class="check"><input type="checkbox" id="n-ess" checked> Spesa necessaria</label>
    <div class="btns"><button class="btn" id="n-save">Crea</button></div>`);
  let kind = 'expense';
  $$('#n-kind button', card).forEach(b => b.onclick = () => { kind = b.dataset.v; $$('#n-kind button', card).forEach(x => x.classList.toggle('on', x === b)); });
  $('#n-save', card).onclick = async () => {
    const name = $('#n-name', card).value.trim(); if (!name) return toast('Scrivi un nome', true);
    const palette = ['#6366f1', '#f59e0b', '#ef4444', '#0ea5e9', '#22c55e', '#d946ef', '#14b8a6', '#f97316'];
    chk(await sb.from('categories').insert({
      user_id: S.user.id, name, icon: $('#n-icon', card).value.trim() || '📌', kind, unit: $('#n-unit', card).value.trim() || null,
      keywords: $('#n-kw', card).value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
      is_essential: $('#n-ess', card).checked, group_name: kind === 'income' ? 'Entrate' : 'Altro', color: palette[Math.floor(Math.random() * palette.length)], sort_order: 50
    }));
    closeSheet(); await loadAll(); render(); toast('Categoria creata');
  };
}

/* ---------- IMPORT CSV N26 ---------- */
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0];
  const delim = first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function parseDate(s) {
  s = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(m[2])}-${pad(m[1])}`; }
  return null;
}
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

function openImport() {
  const card = sheet(`<h3>Importa estratto conto N26</h3>
    <p class="note" style="margin-top:0">Dall'app N26: <b>Il mio account → Estratti conto → Esporta CSV</b> (o da app.n26.com → Download). Scegli il periodo e salva il file, poi caricalo qui. Categorie automatiche, doppioni saltati.</p>
    <input type="file" id="i-file" accept=".csv,text/csv">
    <div id="i-prev"></div>`);
  $('#i-file', card).onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    const rows = parseCSV(await file.text());
    if (rows.length < 2) return toast('File vuoto o non valido', true);
    const H = rows[0].map(h => h.trim().toLowerCase());
    const find = (...res) => { for (const re of res) { const i = H.findIndex(h => re.test(h)); if (i >= 0) return i; } return -1; };
    const iDate = find(/^booking date/, /^date$/, /^data$/, /data contabile/, /^data/, /value date/, /valuta/);
    const iPayee = find(/partner name/, /^payee/, /beneficiario/, /controparte/, /^nome/, /descrizione/);
    const iRef = find(/payment reference/, /reference/, /causale/, /riferimento/);
    const iType = find(/transaction type/, /^type$/, /^tipo/);
    const iAcc = find(/account name/, /nome conto/);
    const iAmt = find(/amount \(eur\)/, /importo \(eur\)/, /^amount/, /^importo/);
    if (iDate < 0 || iAmt < 0) return toast('Non riconosco le colonne Data/Importo di questo CSV', true);
    const seen = {};
    const salaryCat = S.cats.find(c => c.name === 'Stipendio')?.id;
    const income = Number(S.profile.monthly_income || 0);
    let items = rows.slice(1).map(r => {
      const date = parseDate(r[iDate]), amt = parseNum(r[iAmt]);
      if (!date || !isFinite(amt) || amt === 0) return null;
      const payee = (r[iPayee] || '').trim(), ref = iRef >= 0 ? (r[iRef] || '').trim() : '', type = iType >= 0 ? (r[iType] || '').trim() : '';
      const acc = iAcc >= 0 ? (r[iAcc] || '').trim() : '';
      const key = [date, amt, payee, ref].join('|'); seen[key] = (seen[key] || 0) + 1;
      const kind = amt < 0 ? 'expense' : 'income';
      return {
        user_id: S.user.id, date, amount: Math.abs(amt), kind, merchant: payee || null, description: ref || type || null, source: 'csv',
        external_id: 'n26-' + hash(key + '|' + seen[key]),
        category_id: kind === 'income' && salaryCat && income && Math.abs(amt) >= income * 0.6 ? salaryCat : null,
        _space: /space/i.test(type + ' ' + payee + ' ' + acc)
      };
    }).filter(Boolean);
    // doppioni con i movimenti già arrivati in automatico (notifiche Android / Apple Pay)
    const pool = S.tx.filter(t => t.source === 'shortcut' || t.source === 'notification');
    const used = new Set();
    let dup = 0;
    items = items.filter(it => {
      const d0 = new Date(it.date).getTime();
      const m = pool.find(t => !used.has(t.id) && t.kind === it.kind && Math.abs(Number(t.amount) - it.amount) < 0.01 && Math.abs(new Date(t.date).getTime() - d0) <= 3 * 864e5);
      if (m) { used.add(m.id); dup++; return false; }
      return true;
    });
    const spaces = items.filter(i => i._space).length;
    const prev = $('#i-prev', card);
    prev.innerHTML = `<p><b>${items.length}</b> movimenti trovati${dup ? `, ${dup} già registrati con Apple Pay (saltati)` : ''}.</p>
      ${spaces ? `<label class="check"><input type="checkbox" id="i-sp" checked> Escludi i ${spaces} trasferimenti tra i tuoi Spaces</label>` : ''}
      <table class="prev">${items.slice(0, 8).map(i => `<tr><td>${i.date}</td><td>${esc(i.merchant || i.description || '')}</td><td class="${i.kind === 'income' ? 'pos' : ''}">${i.kind === 'income' ? '+' : '−'}${fmt(i.amount)}</td></tr>`).join('')}</table>
      ${items.length > 8 ? `<p class="note">…e altri ${items.length - 8}</p>` : ''}
      <div class="btns"><button class="btn" id="i-go">Importa</button></div>`;
    $('#i-go', card).onclick = async () => {
      const skipSp = $('#i-sp', card)?.checked;
      const rowsOk = items.filter(i => !(skipSp && i._space)).map(({ _space, ...r }) => r);
      loading(true);
      try {
        let n = 0;
        for (let i = 0; i < rowsOk.length; i += 400) {
          const data = chk(await sb.from('transactions').upsert(rowsOk.slice(i, i + 400), { onConflict: 'user_id,external_id', ignoreDuplicates: true }).select('id'));
          n += data.length;
        }
        closeSheet(); await loadAll(); render();
        toast(`Importati ${n} movimenti${rowsOk.length - n ? ` (${rowsOk.length - n} già presenti)` : ''} ✅`);
      } catch (e) { console.error(e); } finally { loading(false); }
    };
  };
}

function exportCSV() {
  const rows = [['data', 'tipo', 'importo', 'categoria', 'esercente', 'nota', 'necessita', 'consumo', 'origine']];
  S.tx.forEach(t => rows.push([t.date, t.kind === 'income' ? 'entrata' : 'uscita', String(t.amount).replace('.', ','), cat(t.category_id)?.name || '', t.merchant || '', t.description || '', t.necessity === 'need' ? 'necessaria' : t.necessity === 'want' ? 'superflua' : '', t.quantity || '', t.source]));
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `spese-${today()}.csv`; a.click();
}

/* ============ Sheet ============ */
function sheet(html) {
  const o = $('#sheet');
  o.innerHTML = `<div class="sheet-bg"></div><div class="sheet-card">${html}</div>`;
  o.classList.add('open');
  $('.sheet-bg', o).onclick = closeSheet;
  return $('.sheet-card', o);
}
function closeSheet() { const o = $('#sheet'); o.classList.remove('open'); o.innerHTML = ''; }

/* ============ Events ============ */
document.addEventListener('click', async e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { S.tab = tab.dataset.tab; render(); scrollTo(0, 0); return; }
  const tx = e.target.closest('[data-tx]');
  if (tx) return openTx(Number(tx.dataset.tx));
  const cp = e.target.closest('[data-copy]');
  if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast('Copiato 📋'); } catch { prompt('Copia:', cp.dataset.copy); } return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  switch (a.dataset.act) {
    case 'prev-month': if (S.month > addM(curM(), -12)) { S.month = addM(S.month, -1); render(); } break;
    case 'next-month': if (S.month < curM()) { S.month = addM(S.month, 1); render(); } break;
    case 'add': openTx(null, S.tab === 'tx' && S.filter.cat && S.filter.cat !== 'none' ? { cat: Number(S.filter.cat), kind: cat(Number(S.filter.cat))?.kind } : {}); break;
    case 'add-bill': openTx(null, { cat: Number(a.dataset.c) }); break;
    case 'import': openImport(); break;
    case 'export': exportCSV(); break;
    case 'new-goal': openGoal(); break;
    case 'edit-goal': openGoal(Number(a.dataset.g)); break;
    case 'deposit': deposit(Number(a.dataset.g)); break;
    case 'new-cat': openNewCat(); break;
    case 'del-rec':
      if (confirm('Eliminare questa spesa fissa? (i movimenti già creati restano)')) { chk(await sb.from('recurring').delete().eq('id', Number(a.dataset.r))); await loadAll(); render(); }
      break;
    case 'save-profile': {
      const row = { monthly_income: parseNum($('#p-income').value) || 0, payday: Math.min(31, Math.max(1, Number($('#p-payday').value) || 27)), savings_target_pct: Number($('#p-pct').value) };
      chk(await sb.from('profiles').update(row).eq('user_id', S.user.id));
      Object.assign(S.profile, row); toast('Salvato ✅'); break;
    }
    case 'rotate': {
      if (!confirm('Generare un nuovo codice? Dovrai aggiornarlo nel Comando Rapido.')) break;
      S.profile.ingest_token = chk(await sb.rpc('rotate_ingest_token')); render(); toast('Nuovo codice creato'); break;
    }
    case 'test-ingest': {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ingest_notification`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: S.profile.ingest_token, p_title: 'Test', p_text: `Hai pagato 1,23 € presso Test collegamento ${Date.now()}` }) });
      const j = await r.json();
      if (r.ok && j.ok) { if (j.id) await sb.from('transactions').delete().eq('id', j.id); toast(`Collegamento funzionante ✅ (letto ${fmt(j.importo)})`); }
      else toast('Errore: ' + (j.message || r.status), true);
      break;
    }
    case 'logout': await sb.auth.signOut(); break;
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
