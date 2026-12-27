import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY, BUCKET, STATUSES, PRIORITIES, COLLECTIONS } from './config.js?v=20261227c';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

// ---------- small helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const statusLabel = id => STATUSES.find(s => s.id === id)?.label ?? id;
const prioLabel = id => PRIORITIES.find(p => p.id === id)?.label ?? id;
const COLORS = ['#e8553a', '#2f6fdb', '#1f9d63', '#9b51e0', '#d9930d', '#0e9aa7', '#c2185b', '#5d6d7e'];
const colorFor = id => COLORS[[...String(id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = n => (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return `${d}.${m}.${y}`; };
const fmtTime = s => s ? new Date(s).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const uid = () => crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const coll = key => COLLECTIONS.find(c => c.key === key);
const collByTable = t => COLLECTIONS.find(c => c.table === t);
const TABLE_LABELS = { paylasimlar: 'Paylaşım', tasks: 'Görev', media: 'Görsel', comments: 'Yorum', profiles: 'Üye', olculer: 'Ölçü', ayarlar: 'Fiyat ayarı' };
const tableLabel = t => collByTable(t)?.single || collByTable(t)?.label || TABLE_LABELS[t] || t;

function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  $('#toast-root').append(el);
  setTimeout(() => el.remove(), err ? 6000 : 2600);
}
function fail(e) { console.error(e); toast(e?.message || String(e), true); }
function avatar(p, cls = '') {
  return `<span class="avatar ${cls}" style="background:${colorFor(p?.id)}" title="${esc(p?.full_name || '')}">${esc(initials(p?.full_name || p?.email))}</span>`;
}

// in-page confirm (alert/confirm are not used)
function ask(text, okLabel = 'Evet, sil') {
  return new Promise(res => {
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'overlay center';
    wrap.innerHTML = `<div class="dialog" role="dialog"><p style="margin:0">${esc(text)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-no>Vazgeç</button><button class="btn primary" data-yes>${esc(okLabel)}</button></div></div>`;
    root.append(wrap);
    const done = v => { wrap.remove(); res(v); };
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-no]')) done(false); if (e.target.closest('[data-yes]')) done(true); });
  });
}

function showSecret(title, value, note) {
  const wrap = document.createElement('div');
  wrap.className = 'overlay center';
  wrap.innerHTML = `<div class="dialog" role="dialog"><h3>${esc(title)}</h3><div style="font:600 22px/1.3 ui-monospace,Menlo,monospace;letter-spacing:.05em;padding:10px 12px;background:var(--soft);border-radius:8px;user-select:all">${esc(value)}</div><p class="muted" style="margin:0;font-size:14px">${esc(note)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-copy>Kopyala</button><button class="btn primary" data-ok>Tamam</button></div></div>`;
  $('#modal-root').append(wrap);
  wrap.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(value); toast('Kopyalandı'); } catch { toast('Kopyalanamadı, elle seç', true); } };
  wrap.querySelector('[data-ok]').onclick = () => wrap.remove();
}

// ---------- state ----------
const S = { session: null, me: null, profiles: [], opts: {} };
const prof = id => S.profiles.find(p => p.id === id);

async function loadOptions() {
  const [{ data: sec }, { data: ol }] = await Promise.all([
    sb.from('secenekler').select('liste,deger,sira').order('sira'),
    sb.from('olculer').select('ad,sira').order('sira'),
  ]);
  S.opts = {};
  (sec || []).forEach(o => (S.opts[o.liste] ||= []).push(o.deger));
  S.opts['@olculer'] = (ol || []).map(o => o.ad);
}
const optionsFor = f => f.options || S.opts[f.opt] || [];

async function loadProfiles() {
  const { data, error } = await sb.from('profiles').select('*').order('full_name');
  if (error) throw error;
  S.profiles = data;
  S.me = data.find(p => p.id === S.session.user.id) || S.me;
}

// ---------- auth ----------
function renderAuth(mode = 'login', note = '') {
  $('#app').innerHTML = `
  <div class="auth">
    <div class="auth-art"><div class="frame"></div><h1>tablolan</h1><p>Tarih birçok an, hepsinde tablolan. — ekip paneli</p></div>
    <div class="auth-form">
      <form id="authf" novalidate>
        <h2>${mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}</h2>
        ${note ? `<div class="msg">${esc(note)}</div>` : ''}
        <div id="autherr"></div>
        ${mode === 'signup' ? `<div><label for="a-name">Ad soyad</label><input id="a-name" autocomplete="name" required></div>` : ''}
        <div><label for="a-email">E-posta</label><input id="a-email" type="email" autocomplete="email" required></div>
        <div><label for="a-pass">Şifre</label><input id="a-pass" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" required></div>
        <button class="btn primary" type="submit">${mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}</button>
        <div class="switch">${mode === 'login'
          ? `İlk kez mi giriyorsun? <button type="button" class="linkbtn" data-mode="signup">Hesap oluştur</button><br>Şifreni unuttuysan yöneticiye yaz, sıfırlasın.`
          : `Hesabın var mı? <button type="button" class="linkbtn" data-mode="login">Giriş yap</button><br>Sadece davet edilen mailler panele girebilir.`}</div>
      </form>
    </div>
  </div>`;
  $('[data-mode]').onclick = e => renderAuth(e.target.dataset.mode);
  $('#authf').onsubmit = async e => {
    e.preventDefault();
    const email = $('#a-email').value.trim().toLowerCase(), password = $('#a-pass').value;
    const btn = e.target.querySelector('[type=submit]'); const label = btn.textContent; btn.disabled = true; btn.textContent = 'Bekle…';
    const showErr = m => { $('#autherr').innerHTML = `<div class="msg err">${esc(m)}</div>`; btn.disabled = false; btn.textContent = label; };
    if (password.length < 8) return showErr('Şifre en az 8 karakter olmalı.');
    if (mode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return showErr(error.message.includes('Invalid') ? 'E-posta ya da şifre yanlış.' : error.message);
    } else {
      const full_name = $('#a-name').value.trim();
      if (!full_name) return showErr('Adını yaz.');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name } } });
      if (error) return showErr(error.message);
      if (!data.session) return renderAuth('login', 'Hesap oluşturuldu. E-postana gelen onay linkine tıkla, sonra giriş yap.');
    }
  };
}

function renderPending() {
  $('#app').innerHTML = `<div class="auth"><div class="auth-art"><div class="frame"></div><h1>tablolan</h1></div>
  <div class="auth-form"><div style="width:min(380px,100%);display:grid;gap:14px">
  <h2>Davet bekleniyor</h2><p class="muted">${esc(S.session.user.email)} adresi henüz ekip listesinde değil. Yöneticiden bu maili Ekip sayfasından eklemesini iste; eklenince bu sayfayı yenile.</p>
  <button class="btn" id="re">Yenile</button><button class="btn" id="lo">Çıkış yap</button></div></div></div>`;
  $('#re').onclick = () => start();
  $('#lo').onclick = () => sb.auth.signOut();
}

// ---------- shell ----------
const NAV = () => [
  { h: 'panel', label: 'Panom' },
  { h: 'gorevler', label: 'Görevler' },
  { h: 'takvim', label: 'Paylaşım takvimi' },
  { sep: 'Bölümler' },
  ...COLLECTIONS.filter(c => !c.group).map(c => ({ h: 'c-' + c.key, label: c.label, key: c.key })),
  { h: 'maliyet', label: 'Maliyet ve fiyat' },
  { sep: 'Ekip' },
  { h: 'ekip', label: 'Ekip' },
  ...COLLECTIONS.filter(c => c.group === 'Ekip').map(c => ({ h: 'c-' + c.key, label: c.label, key: c.key })),
  { h: 'hareketler', label: 'Son hareketler' },
  { h: 'claude', label: 'Claude ile kullanım' },
  { h: 'ayarlar', label: 'Seçenek listeleri' },
  { h: 'profil', label: 'Profilim' },
];

function renderShell() {
  $('#app').innerHTML = `
  <div class="mobilebar"><button id="menu" aria-label="Menü">☰</button><b>tablolan</b></div>
  <div class="shell">
    <aside class="side" id="side">
      <div class="brand"><i></i>tablolan</div>
      <nav class="nav">${NAV().map(n => n.sep ? `<div class="nav-label">${esc(n.sep)}</div>` :
        `<a href="#${n.h}" data-h="${n.h}"><span>${esc(n.label)}</span><span class="count" data-count="${esc(n.key || '')}"></span></a>`).join('')}</nav>
      <button class="btn small" id="exportall" style="margin:12px 10px 0;background:#22252c;border-color:#2c3038;color:#d7d9de">Tümünü Excel olarak indir</button>
      <div class="me">${avatar(S.me)}<div><b>${esc(S.me.full_name)}</b><br><small>${esc(S.me.title || (S.me.role === 'admin' ? 'Yönetici' : 'Üye'))}</small></div><button id="logout" title="Çıkış yap">Çıkış</button></div>
    </aside>
    <main class="main" id="main"></main>
  </div>`;
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#logout').onclick = () => sb.auth.signOut();
  $('#exportall').onclick = exportAll;
  refreshCounts();
}

async function refreshCounts() {
  await Promise.all(COLLECTIONS.map(async c => {
    const { count } = await sb.from(c.table).select('id', { count: 'exact', head: true }).match(c.where || {});
    const el = $(`[data-count="${c.key}"]`);
    if (el) el.textContent = count ?? '';
  }));
}

let current = '';
async function route() {
  const h = (location.hash || '#panel').slice(1);
  current = h;
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.h === h));
  $('#side')?.classList.remove('open');
  const main = $('#main');
  main.innerHTML = '<div class="empty">Yükleniyor…</div>';
  try {
    if (h === 'panel') await viewDashboard(main);
    else if (h === 'gorevler') await viewBoard(main);
    else if (h === 'takvim') await viewCalendar(main);
    else if (h === 'ekip') await viewTeam(main);
    else if (h === 'hareketler') await viewActivity(main);
    else if (h === 'profil') await viewProfile(main);
    else if (h === 'maliyet') await viewCosts(main);
    else if (h === 'ayarlar') await viewOptions(main);
    else if (h === 'claude') viewClaude(main);
    else if (h.startsWith('c-') && coll(h.slice(2))) await viewCollection(main, coll(h.slice(2)));
    else location.hash = '#panel';
  } catch (e) { fail(e); main.innerHTML = `<div class="empty">Bir sorun oldu: ${esc(e.message)}</div>`; }
}

// ---------- dashboard ----------
async function viewDashboard(main) {
  const { data: tasks, error } = await sb.from('tasks').select('*').order('due_date', { nullsFirst: false });
  if (error) throw error;
  const mine = tasks.filter(t => t.assignee_id === S.me.id && t.status !== 'bitti');
  const open = tasks.filter(t => t.status !== 'bitti');
  const overdue = open.filter(t => t.due_date && t.due_date < today());
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const doneWeek = tasks.filter(t => t.status === 'bitti' && t.completed_at >= weekAgo);
  const { data: acts } = await sb.from('activity_log').select('*').order('created_at', { ascending: false }).limit(8);
  const people = S.profiles.filter(p => p.is_active).map(p => {
    const all = tasks.filter(t => t.assignee_id === p.id);
    const done = all.filter(t => t.status === 'bitti').length;
    return { p, all: all.length, done, open: all.length - done };
  });
  main.innerHTML = `
  <div class="top"><h1>Merhaba ${esc(S.me.full_name?.split(' ')[0] || '')}</h1><div class="actions"><button class="btn primary" id="newtask">Yeni görev</button></div></div>
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card stat"><b>${mine.length}</b><span>Bana atanan açık görev</span></div>
    <div class="card stat"><b>${open.length}</b><span>Ekipte açık görev</span></div>
    <div class="card stat"><b class="${overdue.length ? 'overdue' : ''}">${overdue.length}</b><span>Süresi geçmiş</span></div>
    <div class="card stat"><b>${doneWeek.length}</b><span>Bu hafta biten</span></div>
  </div>
  <div class="grid g2">
    <div class="card"><h2 style="margin-bottom:8px">Bana atananlar</h2>${mine.length ? mine.map(taskRow).join('') : '<div class="empty">Açık görevin yok.</div>'}</div>
    <div class="card"><h2 style="margin-bottom:8px">Ekip ilerlemesi</h2>${people.map(x => `
      <div class="list-row">${avatar(x.p)}<div class="grow"><b>${esc(x.p.full_name)}</b> <span class="muted">· ${x.open} açık, ${x.done} bitti</span>
      <div class="bar" style="margin-top:6px"><i style="width:${x.all ? Math.round(x.done / x.all * 100) : 0}%"></i></div></div></div>`).join('')}</div>
    <div class="card"><h2 style="margin-bottom:8px">Süresi geçenler</h2>${overdue.length ? overdue.map(taskRow).join('') : '<div class="empty">Süresi geçen görev yok.</div>'}</div>
    <div class="card hist"><h2 style="margin-bottom:8px">Son hareketler</h2>${(acts || []).map(actRow).join('') || '<div class="empty">Henüz hareket yok.</div>'}</div>
  </div>`;
  $('#newtask').onclick = () => openTask(null);
  $$('[data-task]', main).forEach(el => el.onclick = () => openTask(tasks.find(t => t.id === el.dataset.task)));
}

function taskRow(t) {
  const late = t.due_date && t.due_date < today() && t.status !== 'bitti';
  return `<div class="list-row clickable" data-task="${t.id}">${avatar(prof(t.assignee_id))}<div class="grow"><b>${esc(t.title)}</b><div class="task meta" style="border:0;padding:0;background:none;display:flex">
  <span class="pill s-${t.status}">${esc(statusLabel(t.status))}</span>${t.priority !== 'normal' ? `<span class="pill p-${t.priority}">${esc(prioLabel(t.priority))}</span>` : ''}
  ${t.due_date ? `<span class="${late ? 'overdue' : ''}">${fmtDate(t.due_date)}</span>` : ''}</div></div></div>`;
}

function actRow(a) {
  const who = prof(a.actor_id)?.full_name || 'Claude / sistem';
  const verb = { insert: 'ekledi', update: 'güncelledi', delete: 'sildi' }[a.action];
  const fields = a.action === 'update' && a.changes ? Object.keys(a.changes).map(k => fieldLabel(a.table_name, k)).join(', ') : '';
  return `<div class="list-row"><div class="grow"><b>${esc(who)}</b> bir ${esc(tableLabel(a.table_name).toLowerCase())} ${verb}${fields ? `: <span class="muted">${esc(fields)}</span>` : ''}<div class="kv">${fmtTime(a.created_at)}</div></div></div>`;
}
function fieldLabel(table, k) {
  const c = collByTable(table);
  const f = c?.fields.find(f => f.name === k);
  const base = { completed_at: 'bitiş zamanı', sifre: 'şifre', title: 'başlık', description: 'açıklama', status: 'durum', priority: 'öncelik', assignee_id: 'sorumlu', due_date: 'tarih', position: 'sıra', caption: 'açıklama', is_cover: 'kapak', tarih: 'tarih', saat: 'saat', platform: 'platform', video: 'video', hikaye_id: 'hikâye', durum: 'durum', sorumlu: 'sorumlu', link: 'link', izlenme: 'izlenme', notlar: 'not', kontrol: 'kontrol listesi' };
  return f?.label || base[k] || k;
}

// ---------- tasks board ----------
let boardChannel = null;
async function viewBoard(main) {
  const draw = async () => {
    const { data: tasks, error } = await sb.from('tasks').select('*').order('position').order('created_at');
    if (error) throw error;
    const filt = { who: $('#f-who')?.value || '', q: ($('#f-q')?.value || '').toLowerCase() };
    const shown = tasks.filter(t => (!filt.who || t.assignee_id === filt.who || (filt.who === 'none' && !t.assignee_id)) && (!filt.q || (t.title + ' ' + (t.description || '')).toLowerCase().includes(filt.q)));
    $('#board').innerHTML = STATUSES.map(s => {
      const list = shown.filter(t => t.status === s.id);
      return `<div class="col" data-status="${s.id}"><h3>${esc(s.label)}<span class="muted">${list.length}</span></h3>${list.map(t => {
        const late = t.due_date && t.due_date < today() && t.status !== 'bitti';
        return `<div class="task" draggable="true" data-id="${t.id}"><b>${esc(t.title)}</b><div class="meta">
        ${t.priority !== 'normal' ? `<span class="pill p-${t.priority}">${esc(prioLabel(t.priority))}</span>` : ''}
        ${t.due_date ? `<span class="${late ? 'overdue' : ''}">${fmtDate(t.due_date)}</span>` : ''}
        ${t.related_table ? `<span>${esc(tableLabel(t.related_table))}</span>` : ''}
        ${t.assignee_id ? avatar(prof(t.assignee_id)) : t.extra?.excel_sorumlu ? `<span class="pill" style="margin-left:auto">${esc(t.extra.excel_sorumlu)}</span>` : ''}</div></div>`;
      }).join('')}</div>`;
    }).join('');
    $$('.task', main).forEach(el => {
      el.onclick = () => openTask(tasks.find(t => t.id === el.dataset.id), draw);
      el.ondragstart = e => { e.dataTransfer.setData('text/plain', el.dataset.id); el.classList.add('dragging'); };
      el.ondragend = () => el.classList.remove('dragging');
    });
    $$('.col', main).forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add('drop'); };
      col.ondragleave = () => col.classList.remove('drop');
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('drop');
        const id = e.dataTransfer.getData('text/plain');
        const t = tasks.find(x => x.id === id);
        if (!t || t.status === col.dataset.status) return;
        const max = Math.max(0, ...tasks.filter(x => x.status === col.dataset.status).map(x => x.position));
        const { error } = await sb.from('tasks').update({ status: col.dataset.status, position: max + 1 }).eq('id', id);
        if (error) return fail(error);
        draw();
      };
    });
  };
  main.innerHTML = `<div class="top"><h1>Görevler</h1><div class="actions"><button class="btn" id="xl">Excel olarak indir</button><button class="btn primary" id="newtask">Yeni görev</button></div></div>
  <div class="toolbar"><input type="search" id="f-q" placeholder="Görevlerde ara"><select id="f-who"><option value="">Herkes</option><option value="none">Atanmamış</option>${S.profiles.filter(p => p.is_active).map(p => `<option value="${p.id}">${esc(p.full_name)}</option>`).join('')}</select></div>
  <div class="board" id="board"></div><p class="muted" style="font-size:13px">Kartları sütunlar arasında sürükleyerek durumunu değiştirebilirsin. Telefonda karta dokunup durumunu seç.</p>`;
  $('#newtask').onclick = () => openTask(null, draw);
  $('#xl').onclick = () => exportTasks();
  $('#f-q').oninput = draw; $('#f-who').onchange = draw;
  await draw();
  if (boardChannel) sb.removeChannel(boardChannel);
  boardChannel = sb.channel('tasks-live').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => { if (current === 'gorevler') draw(); }).subscribe();
}

function openTask(t, onSaved, preset = {}) {
  const isNew = !t;
  t = t || { title: '', description: '', status: 'yapilacak', priority: 'normal', assignee_id: null, due_date: null, ...preset };
  const rel = t.related_table && collByTable(t.related_table);
  const d = drawer(isNew ? 'Yeni görev' : 'Görev', `
    <form class="form" id="tf">
      <div class="wide"><label for="t-title">Başlık</label><input id="t-title" value="${esc(t.title)}" required></div>
      <div><label for="t-status">Durum</label><select id="t-status">${STATUSES.map(s => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div>
      <div><label for="t-prio">Öncelik</label><select id="t-prio">${PRIORITIES.map(s => `<option value="${s.id}" ${s.id === t.priority ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div>
      <div><label for="t-who">Sorumlu</label><select id="t-who"><option value="">Atanmamış</option>${S.profiles.filter(p => p.is_active).map(p => `<option value="${p.id}" ${p.id === t.assignee_id ? 'selected' : ''}>${esc(p.full_name)}</option>`).join('')}</select></div>
      <div><label for="t-due">Bitiş tarihi</label><input id="t-due" type="date" value="${esc(t.due_date || '')}"></div>
      <div class="wide"><label for="t-desc">Açıklama</label><textarea id="t-desc">${esc(t.description || '')}</textarea></div>
      ${t.extra?.excel_sorumlu && !t.assignee_id ? `<div class="wide muted">Excel'de sorumlu: <b>${esc(t.extra.excel_sorumlu)}</b> (hesabı açılınca buradan atanabilir)</div>` : ''}
      ${rel ? `<div class="wide muted">Bağlı kayıt: <a href="#c-${rel.key}" data-openrec>${esc(rel.single || rel.label)}</a></div>` : ''}
    </form>
    ${isNew ? '' : `<div class="section"><h3>Yorumlar</h3><div id="cm"></div></div>`}
  `, `${isNew ? '' : '<button class="btn danger" id="t-del">Sil</button>'}<button class="btn primary" id="t-save">Kaydet</button>`);
  $('#t-save', d).onclick = async () => {
    const row = {
      title: $('#t-title', d).value.trim(), status: $('#t-status', d).value, priority: $('#t-prio', d).value,
      assignee_id: $('#t-who', d).value || null, due_date: $('#t-due', d).value || null, description: $('#t-desc', d).value.trim() || null,
    };
    if (!row.title) return toast('Başlık yaz.', true);
    const q = isNew ? sb.from('tasks').insert({ ...row, related_table: t.related_table || null, related_id: t.related_id || null, position: Date.now() / 1e6 }) : sb.from('tasks').update(row).eq('id', t.id);
    const { error } = await q;
    if (error) return fail(error);
    toast('Kaydedildi'); d.close(); onSaved ? onSaved() : route();
  };
  if (!isNew) {
    $('#t-del', d).onclick = async () => {
      if (!await ask('Bu görev silinsin mi?')) return;
      const { error } = await sb.from('tasks').delete().eq('id', t.id);
      if (error) return fail(error);
      toast('Silindi'); d.close(); onSaved ? onSaved() : route();
    };
    commentsBox($('#cm', d), 'tasks', t.id);
  }
}

// ---------- paylaşım takvimi ----------
const PLATFORMS = ['Instagram', 'TikTok', 'YouTube'];
const PL_STATUS = ['Planlandı', 'Hazır', 'Paylaşıldı', 'İptal'];
const plClass = d => ({ 'Planlandı': 'pl-plan', 'Hazır': 'pl-plan', 'Paylaşıldı': 'pl-done', 'İptal': 'pl-cancel' }[d] || '');
const KONTROL = [
  ['ai', 'AI filtresi / etiketi eklendi'], ['kapak', 'Kapak konuldu'], ['aciklama', 'Açıklama yazıldı'],
  ['hashtag', "Hashtag'ler eklendi"], ['muzik', 'Müzik eklendi, anlatımı bastırmıyor'], ['saat', 'Paylaşım saati doğru ayarlandı'],
];
const kDone = r => KONTROL.filter(([k]) => (r.kontrol || []).includes(k)).length;
const kMissing = r => KONTROL.filter(([k]) => !(r.kontrol || []).includes(k)).map(([, l]) => l);
// yeşil: paylaşıldı · kırmızı: saati geçti ya da bugün ve kontrol eksik · mavi: yapılacak
function plState(r) {
  if (r.durum === 'Paylaşıldı') return 'pl-done';
  if (r.durum === 'İptal') return 'pl-cancel';
  const due = parseDay(r.tarih); const [h, m] = (r.saat ? hhmm(r.saat) : '23:59').split(':').map(Number); due.setHours(h, m);
  if (Date.now() > due.getTime() || (r.tarih === today() && kDone(r) < KONTROL.length)) return 'pl-late';
  return 'pl-todo';
}
const kBadge = r => r.durum === 'Paylaşıldı' || r.durum === 'İptal' ? '' : ` · ✓ ${kDone(r)}/${KONTROL.length}`;
// Paylaşıldı yaparken kontrol eksikse sor
async function okToPublish(r, durum) {
  if (durum !== 'Paylaşıldı' || r.durum === 'Paylaşıldı') return true;
  const miss = kMissing(r);
  return !miss.length || await ask(`Kontrol eksik: ${miss.join(', ')}. Yine de paylaşıldı olarak işaretlensin mi?`, 'Evet, işaretle');
}
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return isoDay(d); };
const mondayOf = s => { const d = parseDay(s); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return isoDay(d); };
const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const hhmm = t => t ? String(t).slice(0, 5) : '';
let STORIES = null;
async function storyList() {
  if (STORIES) return STORIES;
  const { data } = await sb.from('hikayeler').select('id,no,baslik,tur').order('no');
  return STORIES = data || [];
}
const storyName = (list, id) => { const h = list.find(x => x.id === id); return h ? `${h.no ? h.no + '. ' : ''}${h.baslik || ''}` : ''; };

const CAL = { mode: 'hafta', week: null, plat: '', dur: '', month: '' };
let calChannel = null;
async function viewCalendar(main) {
  CAL.week ||= mondayOf(today());
  CAL.month ||= today().slice(0, 7);
  const stories = await storyList();
  main.innerHTML = `<div class="top"><h1>Paylaşım takvimi</h1><div class="actions">
    <div class="seg" role="tablist"><button class="btn" data-mode="hafta">Hafta</button><button class="btn" data-mode="liste">Liste</button></div>
    <button class="btn" id="cal-xl">Excel olarak indir</button><button class="btn primary" id="cal-new">Yeni paylaşım</button></div></div>
    <div id="cal-body"></div>`;
  const draw = async () => {
    $$('[data-mode]', main).forEach(b => b.classList.toggle('on', b.dataset.mode === CAL.mode));
    const body = $('#cal-body', main);
    if (CAL.mode === 'hafta') {
      const end = addDays(CAL.week, 6);
      const { data, error } = await sb.from('paylasimlar').select('*').gte('tarih', CAL.week).lte('tarih', end).order('saat', { nullsFirst: true });
      if (error) throw error;
      const days = [...Array(7)].map((_, i) => addDays(CAL.week, i));
      const card = r => `<button class="plcard ${plState(r)}" data-id="${r.id}" title="${esc(kMissing(r).length && r.durum !== 'Paylaşıldı' ? 'Eksik: ' + kMissing(r).join(', ') : '')}"><b>${esc(r.video)}</b><span>${r.saat ? esc(hhmm(r.saat)) + ' · ' : ''}${esc(r.durum)}${kBadge(r)}${r.sorumlu ? ' · ' + esc(prof(r.sorumlu)?.full_name?.split(' ')[0] || '') : ''}</span></button>`;
      body.innerHTML = `<div class="toolbar calnav"><button class="btn" id="w-prev">← Önceki hafta</button><button class="btn" id="w-now">Bu hafta</button><button class="btn" id="w-next">Sonraki hafta →</button>
        <b class="calrange">${fmtDate(CAL.week)} – ${fmtDate(end)}</b></div>
        <div class="calgrid"><div class="ch"></div>${PLATFORMS.map(p => `<div class="ch">${p}</div>`).join('')}
        ${days.map((d, i) => `<div class="cday ${d === today() ? 'today' : ''}"><b>${DAY_NAMES[i]}</b><span>${fmtDate(d)}</span></div>
          ${PLATFORMS.map(p => `<div class="ccell" data-day="${d}" data-plat="${p}"><i class="cplat">${p}</i>${data.filter(r => r.tarih === d && r.platform === p).map(card).join('')}<button class="cadd" data-add="${d}|${p}" aria-label="${fmtDate(d)} ${p} için ekle">+</button></div>`).join('')}`).join('')}
        </div>
        <div class="legend"><span class="plcard pl-done mini">Paylaşıldı</span><span class="plcard pl-todo mini">Yapılacak</span><span class="plcard pl-late mini">Acil: saati geçti ya da bugün ve kontrol eksik</span><span class="plcard pl-cancel mini">İptal</span><span class="muted">✓ 4/6 = kontrol listesinden kaç madde tamam. Karta tıklayıp işaretle.</span></div>`;
      $('#w-prev', body).onclick = () => { CAL.week = addDays(CAL.week, -7); draw(); };
      $('#w-next', body).onclick = () => { CAL.week = addDays(CAL.week, 7); draw(); };
      $('#w-now', body).onclick = () => { CAL.week = mondayOf(today()); draw(); };
      $$('[data-id]', body).forEach(b => b.onclick = () => openPost(data.find(r => r.id === b.dataset.id), stories, draw));
      $$('[data-add]', body).forEach(b => b.onclick = () => { const [d, p] = b.dataset.add.split('|'); openPost(null, stories, draw, { tarih: d, platforms: [p] }); });
    } else {
      const [y, m] = CAL.month.split('-').map(Number);
      const from = `${CAL.month}-01`, to = isoDay(new Date(y, m, 0));
      let q = sb.from('paylasimlar').select('*').gte('tarih', from).lte('tarih', to).order('tarih').order('saat', { nullsFirst: true });
      if (CAL.plat) q = q.eq('platform', CAL.plat);
      if (CAL.dur) q = q.eq('durum', CAL.dur);
      const { data, error } = await q;
      if (error) throw error;
      const total = data.length, done = data.filter(r => r.durum === 'Paylaşıldı').length;
      body.innerHTML = `<div class="toolbar"><input type="month" id="l-month" value="${CAL.month}" style="width:auto">
        <select id="l-plat"><option value="">Tüm platformlar</option>${PLATFORMS.map(p => `<option ${p === CAL.plat ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <select id="l-dur"><option value="">Tüm durumlar</option>${PL_STATUS.map(p => `<option ${p === CAL.dur ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <span class="muted" style="align-self:center">${total} paylaşım · ${done} paylaşıldı</span></div>
        <div class="tablewrap scroll"><table class="tbl caltbl"><thead><tr><th>Tarih</th><th>Saat</th><th>Platform</th><th>Video</th><th>Durum</th><th>Kontrol</th><th>Sorumlu</th><th>Link</th><th>İzlenme</th><th>Not</th></tr></thead><tbody>
        ${data.map(r => `<tr data-id="${r.id}"><td class="name">${fmtDate(r.tarih)}<br><small class="muted">${DAY_NAMES[(parseDay(r.tarih).getDay() + 6) % 7]}</small></td><td>${esc(hhmm(r.saat))}</td><td>${esc(r.platform)}</td>
          <td><b>${esc(r.video)}</b>${r.hikaye_id ? `<br><small class="muted">${esc(storyName(stories, r.hikaye_id))}</small>` : ''}</td>
          <td><select data-dur="${r.id}" class="durs ${plState(r)}">${PL_STATUS.map(x => `<option ${x === r.durum ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
          <td title="${esc(kMissing(r).length ? 'Eksik: ' + kMissing(r).join(', ') : 'Hepsi tamam')}">${kDone(r)}/${KONTROL.length}</td>
          <td>${esc(prof(r.sorumlu)?.full_name || '')}</td><td>${/^https?:\/\//.test(r.link || '') ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">aç</a>` : ''}</td>
          <td>${r.izlenme != null ? Number(r.izlenme).toLocaleString('tr-TR') : ''}</td><td class="note">${esc(r.notlar || '')}</td></tr>`).join('') || `<tr><td colspan="10" class="empty">Bu ay için paylaşım yok.</td></tr>`}
        </tbody></table></div>
        <p class="muted" style="font-size:13px">Durumu tablodan değiştirebilirsin; satıra tıklayınca diğer alanlar açılır.</p>`;
      $('#l-month', body).onchange = e => { CAL.month = e.target.value || today().slice(0, 7); draw(); };
      $('#l-plat', body).onchange = e => { CAL.plat = e.target.value; draw(); };
      $('#l-dur', body).onchange = e => { CAL.dur = e.target.value; draw(); };
      $$('tr[data-id]', body).forEach(tr => tr.onclick = e => { if (e.target.closest('select,a')) return; openPost(data.find(r => r.id === tr.dataset.id), stories, draw); });
      $$('[data-dur]', body).forEach(sel => sel.onchange = async () => {
        const row = data.find(r => r.id === sel.dataset.dur);
        if (!await okToPublish(row, sel.value)) { sel.value = row.durum; return; }
        const { error } = await sb.from('paylasimlar').update({ durum: sel.value }).eq('id', sel.dataset.dur);
        if (error) return fail(error); toast('Durum güncellendi'); draw();
      });
    }
  };
  $$('[data-mode]', main).forEach(b => b.onclick = () => { CAL.mode = b.dataset.mode; draw().catch(fail); });
  $('#cal-new', main).onclick = () => openPost(null, stories, draw, { tarih: today(), platforms: PLATFORMS });
  $('#cal-xl', main).onclick = () => exportCalendar();
  await draw();
  if (calChannel) sb.removeChannel(calChannel);
  calChannel = sb.channel('pl-live').on('postgres_changes', { event: '*', schema: 'public', table: 'paylasimlar' }, () => { if (current === 'takvim' && !$('#modal-root .overlay')) draw().catch(() => {}); }).subscribe();
}

function openPost(r, stories, onSaved, preset = {}) {
  const isNew = !r;
  r = r || { tarih: preset.tarih || today(), saat: null, platform: null, video: '', hikaye_id: null, durum: 'Planlandı', sorumlu: null, link: '', izlenme: null, notlar: '', kontrol: [] };
  const plats = preset.platforms || PLATFORMS;
  const d = drawer(isNew ? 'Yeni paylaşım' : 'Paylaşım', `
    <form class="form" id="pf">
      <div class="wide"><label for="p-video">Video</label><input id="p-video" value="${esc(r.video)}" placeholder="Örn. İskender'in elleri" required></div>
      <div><label for="p-tarih">Tarih</label><input id="p-tarih" type="date" value="${esc(r.tarih)}" required></div>
      <div><label for="p-saat">Saat</label><input id="p-saat" type="time" value="${esc(hhmm(r.saat))}"></div>
      ${isNew ? `<div class="wide"><label>Platformlar</label><div class="checks">${PLATFORMS.map(p => `<label class="chk"><input type="checkbox" name="p-plat" value="${p}" ${plats.includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div>
        <small class="muted">Seçtiğin her platform için ayrı satır açılır; durumları ayrı takip edilir.</small></div>`
      : `<div><label for="p-plat1">Platform</label><select id="p-plat1">${PLATFORMS.map(p => `<option ${p === r.platform ? 'selected' : ''}>${p}</option>`).join('')}</select></div>`}
      <div class="wide klist"><label>Paylaşmadan önce kontrol <small class="muted" id="p-kc"></small></label>
        ${KONTROL.map(([k, l]) => `<label class="chk kitem"><input type="checkbox" name="p-k" value="${k}" ${(r.kontrol || []).includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
        ${isNew ? '' : '<small class="muted">İşaretler anında kaydedilir. Hepsi tamamlanınca durum kendiliğinden "Hazır" olur.</small>'}</div>
      <div><label for="p-durum">Durum</label><select id="p-durum">${PL_STATUS.map(x => `<option ${x === r.durum ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div><label for="p-who">Sorumlu</label><select id="p-who"><option value="">Atanmamış</option>${S.profiles.filter(p => p.is_active).map(p => `<option value="${p.id}" ${p.id === r.sorumlu ? 'selected' : ''}>${esc(p.full_name)}</option>`).join('')}</select></div>
      <div class="wide"><label for="p-hik">Bağlı hikâye</label><select id="p-hik"><option value="">Yok</option>${stories.map(h => `<option value="${h.id}" ${h.id === r.hikaye_id ? 'selected' : ''}>${esc(storyName(stories, h.id))} (${esc(h.tur || '')})</option>`).join('')}</select></div>
      <div class="wide"><label for="p-link">Paylaşım linki</label><input id="p-link" type="url" value="${esc(r.link || '')}" placeholder="Paylaşınca videonun linkini yapıştır"></div>
      <div><label for="p-izl">İzlenme</label><input id="p-izl" type="number" min="0" inputmode="numeric" value="${r.izlenme ?? ''}"></div>
      <div class="wide"><label for="p-not">Not</label><textarea id="p-not" style="min-height:70px">${esc(r.notlar || '')}</textarea></div>
    </form>`, `${isNew ? '' : '<button class="btn danger" id="p-del">Sil</button>'}<button class="btn primary" id="p-save">Kaydet</button>`);
  const kVals = () => $$('[name=p-k]:checked', d).map(x => x.value);
  const kCount = () => { $('#p-kc', d).textContent = `${kVals().length}/${KONTROL.length}`; };
  kCount();
  $$('[name=p-k]', d).forEach(cb => cb.onchange = async () => {
    kCount();
    if (isNew) return;
    const patch = { kontrol: kVals() };
    if (patch.kontrol.length === KONTROL.length && r.durum === 'Planlandı') { patch.durum = 'Hazır'; $('#p-durum', d).value = 'Hazır'; }
    const { error } = await sb.from('paylasimlar').update(patch).eq('id', r.id);
    if (error) { cb.checked = !cb.checked; kCount(); return fail(error); }
    Object.assign(r, patch); onSaved?.();
    if (patch.durum) toast('Kontrol tamam, durum Hazır yapıldı');
  });
  $('#p-save', d).onclick = async () => {
    const izl = $('#p-izl', d).value;
    const base = {
      video: $('#p-video', d).value.trim(), tarih: $('#p-tarih', d).value, saat: $('#p-saat', d).value || null,
      durum: $('#p-durum', d).value, sorumlu: $('#p-who', d).value || null, hikaye_id: $('#p-hik', d).value || null,
      link: $('#p-link', d).value.trim() || null, izlenme: izl === '' ? null : Math.max(0, Math.round(+izl)), notlar: $('#p-not', d).value.trim() || null,
      kontrol: kVals(),
    };
    if (base.durum === 'Planlandı' && base.kontrol.length === KONTROL.length) base.durum = 'Hazır';
    if (!await okToPublish({ ...r, kontrol: base.kontrol }, base.durum)) return;
    if (!base.video) return toast('Video adını yaz.', true);
    if (!base.tarih) return toast('Tarih seç.', true);
    let q;
    if (isNew) {
      const ps = $$('[name=p-plat]:checked', d).map(x => x.value);
      if (!ps.length) return toast('En az bir platform seç.', true);
      q = sb.from('paylasimlar').insert(ps.map(p => ({ ...base, platform: p })));
    } else q = sb.from('paylasimlar').update({ ...base, platform: $('#p-plat1', d).value }).eq('id', r.id);
    const { error } = await q;
    if (error) return fail(error);
    toast('Kaydedildi'); d.close(); onSaved?.();
  };
  if (!isNew) $('#p-del', d).onclick = async () => {
    if (!await ask('Bu paylaşım silinsin mi?')) return;
    const { error } = await sb.from('paylasimlar').delete().eq('id', r.id);
    if (error) return fail(error);
    toast('Silindi'); d.close(); onSaved?.();
  };
}

function calSheet(X, rows, stories) {
  return X.utils.json_to_sheet(rows.map(r => ({
    'Tarih': fmtDate(r.tarih), 'Gün': DAY_NAMES[(parseDay(r.tarih).getDay() + 6) % 7], 'Saat': hhmm(r.saat), 'Platform': r.platform, 'Video': r.video,
    'Durum': r.durum, 'Kontrol': `${kDone(r)}/${KONTROL.length}`, 'Eksik kontroller': r.durum === 'Paylaşıldı' ? '' : kMissing(r).join(', '), 'Sorumlu': prof(r.sorumlu)?.full_name || '', 'Hikâye': storyName(stories, r.hikaye_id), 'Link': r.link || '', 'İzlenme': r.izlenme ?? '', 'Not': r.notlar || '',
  })), { header: ['Tarih', 'Gün', 'Saat', 'Platform', 'Video', 'Durum', 'Kontrol', 'Eksik kontroller', 'Sorumlu', 'Hikâye', 'Link', 'İzlenme', 'Not'] });
}
async function exportCalendar() {
  try {
    const X = await xlsx();
    const { data, error } = await sb.from('paylasimlar').select('*').order('tarih').order('saat', { nullsFirst: true });
    if (error) throw error;
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, calSheet(X, data, await storyList()), 'Paylaşım takvimi'); save(X, wb, 'tablolan_paylasim_takvimi');
  } catch (e) { fail(e); }
}

// ---------- generic drawer ----------
function drawer(title, body, foot = '') {
  const wrap = document.createElement('div');
  wrap.className = 'overlay';
  wrap.innerHTML = `<div class="drawer" role="dialog" aria-label="${esc(title)}"><div class="drawer-head"><h2>${esc(title)}</h2><div style="display:flex;gap:8px">${foot}<button class="btn" data-close>Kapat</button></div></div><div class="drawer-body">${body}</div></div>`;
  $('#modal-root').append(wrap);
  wrap.close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) wrap.close(); });
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape') wrap.close(); });
  setTimeout(() => wrap.querySelector('input,textarea,select')?.focus(), 30);
  return wrap;
}

// ---------- comments ----------
async function commentsBox(el, table, id) {
  const draw = async () => {
    const { data, error } = await sb.from('comments').select('*').eq('target_table', table).eq('target_id', id).order('created_at');
    if (error) return fail(error);
    el.innerHTML = `${data.map(c => `<div class="comment">${avatar(prof(c.author_id))}<div class="body"><b>${esc(prof(c.author_id)?.full_name || '')}</b> <small>${fmtTime(c.created_at)}</small>
      ${c.author_id === S.me.id || S.me.role === 'admin' ? `<button class="linkbtn" style="float:right;font-size:12px" data-delc="${c.id}">sil</button>` : ''}<div style="white-space:pre-wrap">${esc(c.body)}</div></div></div>`).join('') || '<p class="muted">Henüz yorum yok.</p>'}
      <div style="display:flex;gap:8px;margin-top:8px"><input id="c-new" placeholder="Yorum yaz"><button class="btn" id="c-send">Gönder</button></div>`;
    const send = async () => {
      const body = $('#c-new', el).value.trim(); if (!body) return;
      const { error } = await sb.from('comments').insert({ target_table: table, target_id: id, body, author_id: S.me.id });
      if (error) return fail(error); draw();
    };
    $('#c-send', el).onclick = send;
    $('#c-new', el).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
    $$('[data-delc]', el).forEach(b => b.onclick = async () => {
      if (!await ask('Yorum silinsin mi?')) return;
      const { error } = await sb.from('comments').delete().eq('id', b.dataset.delc);
      if (error) return fail(error); draw();
    });
  };
  draw();
}

// ---------- collections (Excel sheets) ----------
async function fetchAll(table, order, where) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select('*').match(where || {}).range(from, from + 999);
    if (order) q = q.order(order.col, { ascending: order.asc !== false, nullsFirst: false });
    const { data, error } = await q;
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

async function coverThumbs(table, ids) {
  if (!ids.length) return {};
  const { data } = await sb.from('media').select('target_id,thumb_path,original_path,is_cover,created_at').eq('target_table', table).in('target_id', ids).order('is_cover', { ascending: false }).order('created_at');
  const first = {};
  (data || []).forEach(m => { if (!first[m.target_id]) first[m.target_id] = m.thumb_path || m.original_path; });
  const paths = Object.values(first);
  if (!paths.length) return {};
  const { data: urls } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
  const byPath = Object.fromEntries((urls || []).map(u => [u.path, u.signedUrl]));
  return Object.fromEntries(Object.entries(first).map(([k, p]) => [k, byPath[p]]));
}

function cellText(f, v) {
  if (v == null || v === '') return '';
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'datetime') return fmtTime(v);
  if (f.type === 'number' && typeof v === 'number') return v.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  if (f.type === 'bool') return v ? 'Evet' : 'Hayır';
  return String(v);
}

async function viewCollection(main, c) {
  const rows = await fetchAll(c.table, c.order, c.where);
  const listF = c.fields.filter(f => f.list);
  const filterF = c.fields.filter(f => f.filter);
  main.innerHTML = `<div class="top"><div><h1>${esc(c.label)}</h1>${c.hint ? `<p class="muted" style="margin:4px 0 0">${esc(c.hint)}</p>` : ''}</div>
    <div class="actions"><button class="btn" id="xl">Excel olarak indir</button><button class="btn primary" id="new">Yeni ${esc((c.single || 'kayıt').toLowerCase())}</button></div></div>
    ${c.summary ? '<div id="sum" class="grid g4" style="margin-bottom:14px"></div>' : ''}
    <div class="toolbar"><input type="search" id="q" placeholder="Ara">${filterF.map(f => {
      const vals = [...new Set(rows.map(r => r[f.name]).filter(v => v != null && v !== ''))].sort((a, b) => String(a).localeCompare(String(b), 'tr'));
      return `<select data-f="${f.name}"><option value="">${esc(f.label)}: hepsi</option>${vals.map(v => `<option>${esc(v)}</option>`).join('')}</select>`;
    }).join('')}</div>
    <div class="tablewrap"><div class="scroll"><table><thead><tr>${c.media ? '<th class="thumbcell"></th>' : ''}${listF.map(f => `<th>${esc(f.label)}</th>`).join('')}</tr></thead><tbody id="tb"></tbody></table></div></div>
    <p class="muted" id="cnt" style="font-size:13px"></p>`;
  let thumbs = {};
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    const fs = $$('[data-f]').map(s => [s.dataset.f, s.value]).filter(x => x[1]);
    const shown = rows.filter(r => (!q || c.fields.some(f => String(r[f.name] ?? '').toLowerCase().includes(q))) && fs.every(([k, v]) => String(r[k] ?? '') === v));
    $('#tb').innerHTML = shown.map(r => `<tr data-id="${r.id}">${c.media ? `<td class="thumbcell">${thumbs[r.id] ? `<img src="${esc(thumbs[r.id])}" alt="">` : ''}</td>` : ''}${listF.map(f => `<td class="clip">${esc(cellText(f, r[f.name]))}</td>`).join('')}</tr>`).join('') ||
      `<tr><td colspan="${listF.length + 1}"><div class="empty">Kayıt bulunamadı.</div></td></tr>`;
    $('#cnt').textContent = `${shown.length} / ${rows.length} kayıt`;
    $$('#tb tr[data-id]').forEach(tr => tr.onclick = () => openRecord(c, rows.find(r => r.id === tr.dataset.id)));
  };
  $('#q').oninput = draw; $$('[data-f]').forEach(s => s.onchange = draw);
  $('#new').onclick = () => openRecord(c, null);
  $('#xl').onclick = () => exportCollection(c, rows);
  draw();
  if (c.summary === 'muhasebe') muhasebeSummary($('#sum'));
  if (c.media) { thumbs = await coverThumbs(c.table, rows.map(r => r.id)); if (current === 'c-' + c.key) draw(); }
}

function localDT(v) { if (!v) return ''; const d = new Date(v); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
function fieldInput(f, v) {
  const id = 'f-' + f.name, val = v ?? '';
  const wide = f.type === 'longtext' || f.wide ? ' class="wide"' : '';
  const ro = f.readonly ? ' disabled' : '';
  if (f.type === 'bool') return `<div${wide}><label class="check"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}${ro}> ${esc(f.label)}</label></div>`;
  let input;
  if (f.type === 'longtext') input = `<textarea id="${id}"${ro}>${esc(val)}</textarea>`;
  else if (f.type === 'select') {
    const opts = optionsFor(f);
    const all = val !== '' && !opts.includes(val) ? [...opts, val] : opts;
    input = `<select id="${id}"${ro}><option value="">—</option>${all.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  } else if (f.type === 'datetime') {
    input = `<input id="${id}" type="datetime-local" value="${esc(localDT(val))}"${ro}>`;
  } else {
    const type = { number: 'number', date: 'date', url: 'url' }[f.type] || 'text';
    const shown = f.readonly && f.type === 'number' && val !== '' ? Number(val).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) : (f.type === 'date' ? String(val).slice(0, 10) : val);
    input = `<input id="${id}" type="${f.readonly ? 'text' : type}" ${f.type === 'number' ? 'step="any"' : ''} value="${esc(shown)}"${ro}>`;
  }
  return `<div${wide}><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.type === 'url' && val ? `<a href="${esc(val)}" target="_blank" rel="noopener" style="font-size:13px">Linki aç</a>` : ''}</div>`;
}
function readField(d, f) {
  const el = $('#f-' + f.name, d);
  if (f.type === 'bool') return el.checked;
  const v = el.value.trim();
  if (v === '') return null;
  if (f.type === 'number') return Number(v);
  if (f.type === 'datetime') return new Date(v).toISOString();
  return v;
}

function openRecord(c, r) {
  const isNew = !r;
  const title = isNew ? `Yeni ${(c.single || 'kayıt').toLowerCase()}` : String(r[c.titleField] || c.single || 'Kayıt').slice(0, 80);
  const d = drawer(title, `
    <form class="form" id="rf">${c.fields.map(f => fieldInput(f, r ? r[f.name] : c.where?.[f.name])).join('')}</form>
    ${r && r.extra && Object.keys(r.extra).length ? `<div class="section"><h3>Ek bilgiler</h3>${Object.entries(r.extra).map(([k, v]) => `<div class="kv" style="margin-bottom:6px"><b>${esc(k)}:</b> ${esc(typeof v === 'string' ? v : JSON.stringify(v))}</div>`).join('')}</div>` : ''}
    ${isNew ? '<p class="muted">Görsel, görev ve yorum eklemek için önce kaydet.</p>' : `
    ${c.media ? '<div class="section"><h3>Görseller</h3><div id="md"></div></div>' : ''}
    <div class="section"><h3 style="display:flex;justify-content:space-between;align-items:center">Görevler <button class="btn small" id="addtask">Görev ekle</button></h3><div id="tk"></div></div>
    <div class="section"><h3>Yorumlar</h3><div id="cm"></div></div>
    <div class="section hist"><h3>Geçmiş</h3><div id="hs"></div></div>`}
  `, `${isNew ? '' : '<button class="btn danger" id="r-del">Sil</button>'}<button class="btn primary" id="r-save">Kaydet</button>`);
  $('#r-save', d).onclick = async () => {
    const row = isNew ? { ...(c.where || {}) } : {};
    for (const f of c.fields) if (!f.readonly) { const v = readField(d, f); if (!isNew || v !== null) row[f.name] = v; }
    const miss = c.fields.find(f => f.required && (row[f.name] == null || row[f.name] === ''));
    if (miss) return toast(`${miss.label} boş olamaz.`, true);
    const q = isNew ? sb.from(c.table).insert(row).select().single() : sb.from(c.table).update(row).eq('id', r.id).select().single();
    const { data, error } = await q;
    if (error) return fail(error);
    toast('Kaydedildi');
    d.close();
    if (current === 'c-' + c.key) await route(); refreshCounts();
    if (isNew && c.media) openRecord(c, data);
  };
  if (isNew) return;
  $('#r-del', d).onclick = async () => {
    if (!await ask('Bu kayıt silinsin mi? Geçmiş kaydında içeriği saklanır.')) return;
    const { error } = await sb.from(c.table).delete().eq('id', r.id);
    if (error) return fail(error);
    toast('Silindi'); d.close(); route(); refreshCounts();
  };
  if (c.media) mediaBox($('#md', d), c.table, r.id);
  linkedTasks($('#tk', d), c, r);
  $('#addtask', d).onclick = () => openTask(null, () => linkedTasks($('#tk', d), c, r), { related_table: c.table, related_id: r.id, title: `${String(r[c.titleField] || '').slice(0, 60)} — ` });
  commentsBox($('#cm', d), c.table, r.id);
  history($('#hs', d), c.table, r.id);
}

async function linkedTasks(el, c, r) {
  const { data, error } = await sb.from('tasks').select('*').eq('related_table', c.table).eq('related_id', r.id).order('created_at');
  if (error) return fail(error);
  el.innerHTML = data.map(taskRow).join('') || '<p class="muted">Bu kayda bağlı görev yok.</p>';
  $$('[data-task]', el).forEach(x => x.onclick = () => openTask(data.find(t => t.id === x.dataset.task), () => linkedTasks(el, c, r)));
}

async function history(el, table, id) {
  const { data, error } = await sb.from('activity_log').select('*').eq('table_name', table).eq('row_id', id).order('created_at', { ascending: false }).limit(30);
  if (error) return fail(error);
  el.innerHTML = data.map(a => {
    const who = prof(a.actor_id)?.full_name || 'Claude / sistem';
    const ch = a.action === 'update' && a.changes ? Object.entries(a.changes).map(([k, v]) => `<div class="kv"><b>${esc(fieldLabel(table, k))}:</b> ${esc(short(v.old))} → ${esc(short(v.new))}</div>`).join('') : '';
    return `<div class="list-row"><div class="grow"><b>${esc(who)}</b> ${{ insert: 'oluşturdu', update: 'değiştirdi', delete: 'sildi' }[a.action]} <span class="kv">${fmtTime(a.created_at)}</span>${ch}</div></div>`;
  }).join('') || '<p class="muted">Kayıt yok.</p>';
}
const short = v => { const s = v == null ? '—' : typeof v === 'string' ? v : JSON.stringify(v); return s.length > 120 ? s.slice(0, 120) + '…' : s; };

// ---------- images ----------
async function toBlob(bmp, maxW, type, q) {
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return new Promise(r => cv.toBlob(r, type, q));
}

async function uploadImage(file, table, id) {
  const bmp = await createImageBitmap(file);
  const thumb = await toBlob(bmp, 520, 'image/webp', 0.82);
  let original = file, ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  if (file.size > 8e6 || !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) { original = await toBlob(bmp, 6000, 'image/jpeg', 0.92); ext = 'jpg'; }
  const key = uid(), base = `${table}/${id}`;
  const op = `${base}/${key}.${ext}`, tp = `${base}/${key}_thumb.webp`;
  let r = await sb.storage.from(BUCKET).upload(op, original, { contentType: original.type || 'image/jpeg' });
  if (r.error) throw r.error;
  r = await sb.storage.from(BUCKET).upload(tp, thumb, { contentType: 'image/webp' });
  if (r.error) throw r.error;
  const { error } = await sb.from('media').insert({ target_table: table, target_id: id, original_path: op, thumb_path: tp, file_name: file.name, mime_type: original.type, width: bmp.width, height: bmp.height, size_bytes: original.size });
  if (error) throw error;
}

async function mediaBox(el, table, id) {
  const draw = async () => {
    const { data, error } = await sb.from('media').select('*').eq('target_table', table).eq('target_id', id).order('is_cover', { ascending: false }).order('created_at');
    if (error) return fail(error);
    const paths = data.map(m => m.thumb_path || m.original_path);
    const { data: urls } = paths.length ? await sb.storage.from(BUCKET).createSignedUrls(paths, 3600) : { data: [] };
    const u = Object.fromEntries((urls || []).map(x => [x.path, x.signedUrl]));
    el.innerHTML = `<div class="media-grid">${data.map(m => `<div class="media">${m.is_cover ? '<span class="pill cover">Kapak</span>' : ''}<img src="${esc(u[m.thumb_path || m.original_path] || '')}" alt="${esc(m.file_name || '')}" data-view="${m.id}">
      <div class="tools">${m.is_cover ? '' : `<button data-cover="${m.id}">Kapak yap</button>`}<button data-dl="${m.id}">İndir</button><button data-del="${m.id}">Sil</button></div></div>`).join('')}</div>
      <label class="dropzone" id="dz" style="margin-top:10px">Görseli buraya sürükle ya da seçmek için tıkla<input type="file" accept="image/*" multiple hidden id="fi"></label>`;
    const handle = async files => {
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        toast(`${f.name} yükleniyor…`);
        try { await uploadImage(f, table, id); } catch (e) { fail(e); }
      }
      draw(); if (current.startsWith('c-')) route();
    };
    const dz = $('#dz', el);
    $('#fi', el).onchange = e => handle([...e.target.files]);
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('on'); };
    dz.ondragleave = () => dz.classList.remove('on');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('on'); handle([...e.dataTransfer.files]); };
    const byId = k => data.find(m => m.id === k);
    $$('[data-view]', el).forEach(b => b.onclick = () => viewImage(byId(b.dataset.view)));
    $$('[data-dl]', el).forEach(b => b.onclick = () => downloadOriginal(byId(b.dataset.dl)));
    $$('[data-cover]', el).forEach(b => b.onclick = async () => {
      await sb.from('media').update({ is_cover: false }).eq('target_table', table).eq('target_id', id);
      const { error } = await sb.from('media').update({ is_cover: true }).eq('id', b.dataset.cover);
      if (error) return fail(error); draw();
    });
    $$('[data-del]', el).forEach(b => b.onclick = async () => {
      if (!await ask('Görsel silinsin mi? Bu geri alınamaz.')) return;
      const m = byId(b.dataset.del);
      await sb.storage.from(BUCKET).remove([m.original_path, m.thumb_path].filter(Boolean));
      const { error } = await sb.from('media').delete().eq('id', m.id);
      if (error) return fail(error); draw();
    });
  };
  draw();
}

async function viewImage(m) {
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(m.original_path, 3600);
  if (error) return fail(error);
  const v = document.createElement('div');
  v.className = 'viewer';
  v.innerHTML = `<img src="${esc(data.signedUrl)}" alt=""><div class="vt"><button class="btn small" data-dl>İndir</button><button class="btn small" data-x>Kapat</button></div>`;
  $('#modal-root').append(v);
  v.onclick = e => { if (e.target.closest('[data-dl]')) downloadOriginal(m); else if (e.target === v || e.target.closest('[data-x]')) v.remove(); };
}
async function downloadOriginal(m) {
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(m.original_path, 600, { download: m.file_name || true });
  if (error) return fail(error);
  const a = Object.assign(document.createElement('a'), { href: data.signedUrl, rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
}

// ---------- team ----------
async function viewTeam(main) {
  const admin = S.me.role === 'admin';
  await loadProfiles();
  const { data: tasks } = await sb.from('tasks').select('assignee_id,status');
  const { data: invites } = admin ? await sb.from('team_invites').select('*').order('created_at') : { data: [] };
  const joined = new Set(S.profiles.map(p => p.email));
  main.innerHTML = `<div class="top"><h1>Ekip</h1></div>
  <div class="grid g2">
    <div class="card"><h2 style="margin-bottom:8px">Üyeler</h2>${S.profiles.map(p => {
      const mine = (tasks || []).filter(t => t.assignee_id === p.id);
      const done = mine.filter(t => t.status === 'bitti').length;
      return `<div class="list-row">${avatar(p, 'lg')}<div class="grow"><b>${esc(p.full_name)}</b> ${p.role === 'admin' ? '<span class="pill">Yönetici</span>' : ''} ${p.is_active ? '' : '<span class="pill p-acil">Pasif</span>'}
        <div class="muted" style="font-size:13px">${esc(p.title || '')}${p.title ? ' · ' : ''}${esc(p.email)}</div>
        <div class="muted" style="font-size:13px">${mine.length - done} açık görev, ${done} biten</div></div>
        ${admin && p.id !== S.me.id ? `<div style="display:grid;gap:6px"><button class="btn small" data-role="${p.id}">${p.role === 'admin' ? 'Üye yap' : 'Yönetici yap'}</button><button class="btn small" data-act="${p.id}">${p.is_active ? 'Pasifleştir' : 'Aktifleştir'}</button><button class="btn small" data-pw="${p.id}">Şifre sıfırla</button></div>` : ''}</div>`;
    }).join('')}</div>
    ${admin ? `<div class="card"><h2 style="margin-bottom:8px">Davet listesi</h2><p class="muted" style="margin-top:0;font-size:14px">Buraya eklenen mail, panelde hesap oluşturunca içeri girebilir. Paneli linkini o kişiye gönder.</p>
      <form id="invf" style="display:flex;gap:8px;flex-wrap:wrap"><input id="inv-email" type="email" placeholder="ornek@gmail.com" style="flex:1 1 200px;width:auto" required><select id="inv-role" style="width:auto"><option value="member">Üye</option><option value="admin">Yönetici</option></select><button class="btn primary">Ekle</button></form>
      ${(invites || []).map(i => `<div class="list-row"><div class="grow">${esc(i.email)} <span class="muted">· ${i.role === 'admin' ? 'Yönetici' : 'Üye'} · ${joined.has(i.email) ? 'katıldı' : 'hesap açmadı'}</span></div><button class="btn small danger" data-uninv="${esc(i.email)}">Kaldır</button></div>`).join('')}</div>` : ''}
  </div>`;
  if (!admin) return;
  $('#invf').onsubmit = async e => {
    e.preventDefault();
    const email = $('#inv-email').value.trim().toLowerCase();
    const { error } = await sb.from('team_invites').insert({ email, role: $('#inv-role').value, invited_by: S.me.id });
    if (error) return fail(error.code === '23505' ? new Error('Bu mail zaten listede.') : error);
    toast('Davet listesine eklendi'); viewTeam(main);
  };
  $$('[data-uninv]').forEach(b => b.onclick = async () => {
    if (!await ask(`${b.dataset.uninv} davet listesinden kaldırılsın mı? Hesabı varsa pasifleştirmeyi unutma.`, 'Kaldır')) return;
    const { error } = await sb.from('team_invites').delete().eq('email', b.dataset.uninv);
    if (error) return fail(error); viewTeam(main);
  });
  $$('[data-role]').forEach(b => b.onclick = async () => {
    const p = prof(b.dataset.role);
    const { error } = await sb.from('profiles').update({ role: p.role === 'admin' ? 'member' : 'admin' }).eq('id', p.id);
    if (error) return fail(error); viewTeam(main);
  });
  $$('[data-pw]').forEach(b => b.onclick = async () => {
    const p = prof(b.dataset.pw);
    if (!await ask(`${p.full_name} için geçici bir şifre oluşturulsun mu? Eski şifresi çalışmaz olur.`, 'Sıfırla')) return;
    b.disabled = true;
    const { data, error } = await sb.functions.invoke('uye-yonet', { body: { action: 'reset_password', user_id: p.id } });
    b.disabled = false;
    if (error || data?.error) return fail(new Error(data?.error || (await error.context?.json?.().catch(() => null))?.error || error.message));
    showSecret(`${p.full_name} için geçici şifre`, data.password, 'Bu şifreyi kişiye kendin ilet. Girişten sonra Profilim sayfasından kendi şifresini koysun. Bu pencere kapanınca şifre bir daha gösterilmez.');
  });
  $$('[data-act]').forEach(b => b.onclick = async () => {
    const p = prof(b.dataset.act);
    if (p.is_active && !await ask(`${p.full_name} pasifleştirilsin mi? Panele giremez ama verileri silinmez.`, 'Pasifleştir')) return;
    const { error } = await sb.from('profiles').update({ is_active: !p.is_active }).eq('id', p.id);
    if (error) return fail(error); viewTeam(main);
  });
}

async function viewActivity(main) {
  const { data, error } = await sb.from('activity_log').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  main.innerHTML = `<div class="top"><h1>Son hareketler</h1></div><div class="card hist">${data.map(actRow).join('') || '<div class="empty">Henüz hareket yok.</div>'}</div>`;
}

async function viewProfile(main) {
  const p = S.me;
  main.innerHTML = `<div class="top"><h1>Profilim</h1></div>
  <div class="card" style="max-width:560px"><div class="list-row">${avatar(p, 'lg')}<div class="grow"><b>${esc(p.email)}</b><div class="muted">${p.role === 'admin' ? 'Yönetici' : 'Üye'}</div></div></div>
  <form class="form" id="pf" style="margin-top:12px"><div class="wide"><label for="p-name">Ad soyad</label><input id="p-name" value="${esc(p.full_name || '')}"></div>
  <div class="wide"><label for="p-title">Ekipteki görevin</label><input id="p-title" value="${esc(p.title || '')}" placeholder="ör. Prompt ve görsel, Kurgu, Hikaye araştırma"></div>
  <div class="wide"><button class="btn primary">Kaydet</button></div></form>
  <h3 style="margin:22px 0 8px">Şifre değiştir</h3><form id="pwf" style="display:flex;gap:8px;flex-wrap:wrap"><input id="p-pw" type="password" autocomplete="new-password" placeholder="Yeni şifre (en az 8 karakter)" style="flex:1 1 220px;width:auto"><button class="btn">Değiştir</button></form></div>`;
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.from('profiles').update({ full_name: $('#p-name').value.trim(), title: $('#p-title').value.trim() || null }).eq('id', p.id);
    if (error) return fail(error);
    await loadProfiles(); toast('Kaydedildi'); renderShell(); route();
  };
  $('#pwf').onsubmit = async e => {
    e.preventDefault();
    const pw = $('#p-pw').value;
    if (pw.length < 8) return toast('Şifre en az 8 karakter olmalı.', true);
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) return fail(error);
    $('#p-pw').value = ''; toast('Şifre değişti');
  };
}

// ---------- money helpers ----------
const tl = v => v == null || v === '' ? '—' : Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ₺';
const pct = v => v == null ? '—' : (Number(v) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + '%';

async function muhasebeSummary(el) {
  const [{ data: o }, { data: borc }, { data: yz }] = await Promise.all([
    sb.from('muhasebe_ozeti').select('*').single(), sb.from('borc_ozeti').select('*'), sb.from('yz_harcamalari').select('*'),
  ]);
  if (!o) return;
  el.innerHTML = `
    <div class="card stat"><b>${tl(o.toplam_gelir)}</b><span>Toplam gelir</span></div>
    <div class="card stat"><b>${tl(o.toplam_gider)}</b><span>Toplam gider</span></div>
    <div class="card stat"><b style="color:${o.net < 0 ? 'var(--red)' : 'inherit'}">${tl(o.net)}</b><span>Net kâr / zarar</span></div>
    <div class="card stat"><b>${tl(o.geri_odenecek)}</b><span>Geri ödenmeyi bekleyen (kişisel cepten)</span></div>
    <div class="card stat"><b>${tl(o.fissiz_gider)}</b><span>Fişi olmayan gider</span></div>
    ${o.kur_eksik ? `<div class="card stat"><b class="overdue">${o.kur_eksik}</b><span>Kuru girilmemiş döviz kaydı</span></div>` : ''}
    ${(borc || []).length ? `<div class="card"><b>Kime ne kadar borçluyuz</b>${borc.map(b => `<div class="list-row"><span class="grow">${esc(b.kim_odedi)}</span><b>${tl(b.borc)}</b></div>`).join('')}</div>` : ''}
    ${(yz || []).length ? `<div class="card"><b>Yapay zekâ harcamaları</b>${yz.map(y => `<div class="list-row"><span class="grow">${esc(y.kategori.replace('Yapay zekâ – ', ''))}</span><span class="muted">${y.token_kredi ?? 0} kredi</span>&nbsp;<b>${tl(y.gider_tl)}</b></div>`).join('')}</div>` : ''}`;
}

// ---------- costs & prices ----------
const COST_COLS = [['cerceve', 'Çerçeve'], ['baski', 'Baskı'], ['paspartu', 'Paspartu'], ['montaj', 'Montaj'], ['ambalaj', 'Ambalaj'], ['kargo', 'Kargo']];
async function viewCosts(main) {
  const [{ data: ay, error: e1 }, { data: rows, error: e2 }, { data: sat }] = await Promise.all([
    sb.from('ayarlar').select('*').order('sira'), sb.from('olcu_fiyatlari').select('*').order('sira'), sb.from('satis_ozeti').select('*').single(),
  ]);
  if (e1 || e2) throw e1 || e2;
  main.innerHTML = `<div class="top"><div><h1>Maliyet ve fiyat</h1><p class="muted" style="margin:4px 0 0">Beyaz kutular girdi: teklif geldikçe güncelleyin. "Elle fiyat" boşsa önerilen fiyat kullanılır. Hikaye ve tablolarda "Ölçü" seçilince satış özeti buradan hesaplanır.</p></div>
    <div class="actions"><button class="btn" id="xl">Excel olarak indir</button></div></div>
  <div class="grid g4" style="margin-bottom:14px">
    ${ay.map(a => `<div class="card"><label for="ay-${a.anahtar}">${esc(a.etiket)}</label><input id="ay-${a.anahtar}" data-ay="${a.anahtar}" data-bicim="${a.bicim}" type="number" step="any" value="${a.bicim === 'yuzde' ? +(a.deger * 100).toFixed(4) : a.deger ?? ''}"><span class="muted" style="font-size:12px">${a.bicim === 'yuzde' ? 'yüzde (%)' : a.bicim === 'carpan' ? 'maliyet × bu sayı = önerilen fiyat' : ''}</span></div>`).join('')}
  </div>
  <div class="tablewrap"><div class="scroll"><table class="costs"><thead><tr><th class="name">Ölçü (cm)</th>${COST_COLS.map(c => `<th>${c[1]}</th>`).join('')}<th>Toplam maliyet</th><th>Önerilen fiyat</th><th>Elle fiyat</th><th>Kullanılan fiyat</th><th>Komisyon</th><th>İade payı</th><th>Net kâr</th><th>Kâr marjı</th><th>Başabaş</th><th></th></tr></thead>
  <tbody>${rows.map(r => `<tr data-id="${r.id}" style="cursor:default"><td class="name"><input data-col="ad" value="${esc(r.ad)}" style="min-width:110px"></td>
    ${COST_COLS.map(c => `<td><input type="number" step="any" data-col="${c[0]}" value="${r[c[0]] ?? ''}" style="min-width:80px"></td>`).join('')}
    <td><b>${tl(r.toplam_maliyet)}</b></td><td>${tl(r.onerilen_fiyat)}</td>
    <td><input type="number" step="any" data-col="satis_fiyati_elle" value="${r.satis_fiyati_elle ?? ''}" style="min-width:90px"></td>
    <td><b>${tl(r.kullanilan_fiyat)}</b></td><td>${tl(r.komisyon)}</td><td>${tl(r.iade_payi)}</td><td><b style="color:var(--green)">${tl(r.net_kar)}</b></td><td>${pct(r.kar_marji)}</td><td>${tl(r.basabas_fiyati)}</td>
    <td><button class="btn small danger" data-delo="${r.id}">Sil</button></td></tr>`).join('')}</tbody></table></div></div>
  <button class="btn" id="addsize" style="margin-top:10px">Ölçü ekle</button>
  <h2 style="margin:26px 0 10px">Satış özeti</h2>
  <div class="grid g4"><div class="card stat"><b>${sat?.toplam_adet ?? 0}</b><span>Toplam satılan adet</span></div>
  <div class="card stat"><b>${tl(sat?.toplam_ciro ?? 0)}</b><span>Toplam ciro</span></div>
  <div class="card stat"><b>${tl(sat?.toplam_kar ?? 0)}</b><span>Toplam kâr</span></div></div>`;
  $$('[data-ay]').forEach(inp => inp.onchange = async () => {
    let v = inp.value === '' ? null : Number(inp.value);
    if (v != null && inp.dataset.bicim === 'yuzde') v = v / 100;
    const { error } = await sb.from('ayarlar').update({ deger: v }).eq('anahtar', inp.dataset.ay);
    if (error) return fail(error); toast('Kaydedildi'); viewCosts(main);
  });
  $$('tbody [data-col]').forEach(inp => inp.onchange = async () => {
    const col = inp.dataset.col, id = inp.closest('tr').dataset.id;
    let v = inp.value.trim();
    v = col === 'ad' ? v : v === '' ? (col === 'satis_fiyati_elle' ? null : 0) : Number(v);
    if (col === 'ad' && !v) return toast('Ölçü adı boş olamaz.', true);
    const { error } = await sb.from('olculer').update({ [col]: v }).eq('id', id);
    if (error) return fail(error); toast('Kaydedildi'); await loadOptions(); viewCosts(main);
  });
  $$('[data-delo]').forEach(b => b.onclick = async () => {
    if (!await ask('Bu ölçü silinsin mi? Bu ölçüyü seçmiş hikaye/tabloların fiyatı hesaplanmaz.')) return;
    const { error } = await sb.from('olculer').delete().eq('id', b.dataset.delo);
    if (error) return fail(error); await loadOptions(); viewCosts(main);
  });
  $('#addsize').onclick = async () => {
    const n = rows.length + 1;
    const { error } = await sb.from('olculer').insert({ ad: `Yeni ölçü ${n}`, sira: n });
    if (error) return fail(error); await loadOptions(); viewCosts(main);
  };
  $('#xl').onclick = async () => {
    try {
      const X = await xlsx(); const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, X.utils.json_to_sheet(ay.map(a => ({ 'Varsayım': a.etiket, 'Değer': a.deger }))), 'Varsayımlar');
      X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows.map(r => ({ 'Ölçü (cm)': r.ad, ...Object.fromEntries(COST_COLS.map(c => [c[1], r[c[0]]])), 'Toplam maliyet': r.toplam_maliyet, 'Önerilen fiyat': r.onerilen_fiyat, 'Satış fiyatı (elle)': r.satis_fiyati_elle ?? '', 'Kullanılan fiyat': r.kullanilan_fiyat, 'Komisyon': r.komisyon, 'İade / hasar payı': r.iade_payi, 'Net kâr': r.net_kar, 'Kâr marjı': r.kar_marji, 'Başabaş fiyatı': r.basabas_fiyati }))), 'Ölçüler');
      save(X, wb, 'tablolan_maliyet');
    } catch (e) { fail(e); }
  };
}

// ---------- Claude guide ----------
const CLAUDE_EXAMPLES = [
  'tablolan Supabase projesinde, Gerçek hikayelere şu hikayeyi ekle: … Kurallar tablosundaki hikaye kurallarına uy.',
  'Durumu "Senaryo" olan gerçek hikayeleri listele, her birinin kancasını göster.',
  'Metehan\'a "Ertuğrul hikayesinin seslendirmesi" görevini ata, bitiş tarihi cuma olsun.',
  'Prompt kaydına bugünkü fal isteğini ekle: model …, prompt …, çıktı linki …, request ID ….',
  'Muhasebeye ekle: bugün fal.ai için 10 USD kredi aldım, kur 42, kişisel cebimden ödedim, fiş yok.',
  'Dönem stillerinden ROMANTIK-DENIZ kartını kullanarak Pelorus Jack hikayesi için bir görsel promptu yaz ve hikayenin AI prompt alanını güncelle.',
];
function viewClaude(main) {
  main.innerHTML = `<div class="top"><div><h1>Claude ile kullanım</h1><p class="muted" style="margin:4px 0 0">Kendi Claude'unu panelin veritabanına bağlarsan, panele elle girmek yerine Claude'a söyleyerek kayıt ekletip güncelletebilirsin.</p></div></div>
  <div class="grid g2">
    <div class="card"><h2 style="margin-bottom:10px">Bağlanmak için</h2>
      <ol style="margin:0;padding-left:20px;display:grid;gap:8px">
        <li>Yönetici seni Supabase'deki <b>tablolan</b> ekibine davet eder (Supabase › Organization settings › Team › Invite, rol: <b>Developer</b>). Mailine gelen daveti kabul et.</li>
        <li>claude.ai'de Ayarlar › Bağlayıcılar › <b>Supabase</b> › Bağlan. Giriş ekranında kendi mailinle devam et ve <b>tablolan</b> organizasyonunu seçip izin ver.</li>
        <li>Claude'a yazarken "tablolan Supabase projesinde…" diye başla. Claude tabloları ve açıklamalarını kendisi okuyabiliyor.</li>
      </ol>
      <p class="muted" style="font-size:14px;margin-bottom:0">Claude'un yaptığı değişiklikler de kaydedilir; Son hareketler'de "Claude / sistem" olarak görünür. Silme gibi geri alınamaz işlerde Claude'dan önce ne yapacağını göstermesini iste.</p>
    </div>
    <div class="card"><h2 style="margin-bottom:10px">Örnek komutlar</h2>${CLAUDE_EXAMPLES.map((t, i) => `<div class="list-row"><div class="grow" style="font-size:14px">${esc(t)}</div><button class="btn small" data-cp="${i}">Kopyala</button></div>`).join('')}</div>
  </div>`;
  $$('[data-cp]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(CLAUDE_EXAMPLES[b.dataset.cp]); toast('Kopyalandı'); } catch { toast('Kopyalanamadı', true); } });
}

// ---------- option lists ----------
const LIST_LABELS = { durum: 'Durum (hikaye ve tablolar)', kitle: 'Kitle', duygu: 'Duygu', dekor_uyumu: 'Dekor uyumu', sorumlu: 'Sorumlu kişiler', review: 'Review seçenekleri', uretici_durum: 'Üretici durumu', muhasebe_tur: 'Muhasebe türü', muhasebe_kategori: 'Muhasebe kategorisi', para_birimi: 'Para birimi', muhasebe_kaynak: 'Ödeme kaynağı', evet_hayir: 'Geri ödendi mi?', fis: 'Fiş' };
async function viewOptions(main) {
  const { data, error } = await sb.from('secenekler').select('*').order('liste').order('sira');
  if (error) throw error;
  const lists = {};
  data.forEach(o => (lists[o.liste] ||= []).push(o));
  Object.keys(LIST_LABELS).forEach(k => lists[k] ||= []);
  main.innerHTML = `<div class="top"><div><h1>Seçenek listeleri</h1><p class="muted" style="margin:4px 0 0">Excel'deki açılır listelerin karşılığı. Buraya eklediğin seçenek formlarda hemen çıkar. Silmek, o değeri kullanan kayıtları değiştirmez.</p></div></div>
  <div class="grid g2">${Object.entries(lists).map(([k, vs]) => `<div class="card"><h3 style="margin-bottom:8px">${esc(LIST_LABELS[k] || k)}</h3>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">${vs.map(o => `<span class="pill" style="font-size:13px;padding:4px 10px">${esc(o.deger)} <button class="linkbtn" data-delopt="${o.id}" aria-label="Sil" style="margin-left:6px;color:var(--muted)">×</button></span>`).join('') || '<span class="muted">Boş</span>'}</div>
    <form data-addopt="${esc(k)}" style="display:flex;gap:8px"><input placeholder="Yeni seçenek" style="flex:1;width:auto"><button class="btn small">Ekle</button></form></div>`).join('')}</div>`;
  $$('[data-addopt]').forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    const v = f.querySelector('input').value.trim(); if (!v) return;
    const liste = f.dataset.addopt;
    const { error } = await sb.from('secenekler').insert({ liste, deger: v, sira: (lists[liste]?.length || 0) + 1 });
    if (error) return fail(error.code === '23505' ? new Error('Bu seçenek zaten var.') : error);
    await loadOptions(); viewOptions(main);
  });
  $$('[data-delopt]').forEach(b => b.onclick = async () => {
    const { error } = await sb.from('secenekler').delete().eq('id', b.dataset.delopt);
    if (error) return fail(error); await loadOptions(); viewOptions(main);
  });
}

// ---------- Excel export ----------
let XLSX = null;
async function xlsx() { return XLSX ||= await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/xlsx.mjs'); }
function sheetFromCollection(X, c, rows) {
  const data = rows.map(r => Object.fromEntries(c.fields.map(f => [f.label, f.type === 'bool' ? (r[f.name] ? 'Evet' : '') : r[f.name] ?? ''])));
  return X.utils.json_to_sheet(data, { header: c.fields.map(f => f.label) });
}
function taskSheet(X, tasks) {
  return X.utils.json_to_sheet(tasks.map(t => ({
    'Başlık': t.title, 'Durum': statusLabel(t.status), 'Öncelik': prioLabel(t.priority), 'Sorumlu': prof(t.assignee_id)?.full_name || '',
    'Bitiş tarihi': t.due_date || '', 'Bağlı bölüm': t.related_table ? tableLabel(t.related_table) : '', 'Açıklama': t.description || '', 'Oluşturulma': fmtTime(t.created_at),
  })));
}
function save(X, wb, name) {
  const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
  const url = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}_${today()}.xlsx` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const sheetName = s => s.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
async function exportCollection(c, rows) {
  try { const X = await xlsx(); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, sheetFromCollection(X, c, rows), sheetName(c.label)); save(X, wb, 'tablolan_' + c.key); } catch (e) { fail(e); }
}
async function exportTasks() {
  try { const X = await xlsx(); const { data, error } = await sb.from('tasks').select('*').order('created_at'); if (error) throw error;
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, taskSheet(X, data), 'Görevler'); save(X, wb, 'tablolan_gorevler'); } catch (e) { fail(e); }
}
async function exportAll() {
  try {
    toast('Excel hazırlanıyor…');
    const X = await xlsx(); const wb = X.utils.book_new();
    for (const c of COLLECTIONS) X.utils.book_append_sheet(wb, sheetFromCollection(X, c, await fetchAll(c.table, c.order, c.where)), sheetName(c.label));
    const { data } = await sb.from('tasks').select('*').order('created_at');
    X.utils.book_append_sheet(wb, taskSheet(X, data || []), 'Görevler');
    const { data: pl } = await sb.from('paylasimlar').select('*').order('tarih').order('saat', { nullsFirst: true });
    X.utils.book_append_sheet(wb, calSheet(X, pl || [], await storyList()), 'Paylaşım takvimi');
    const { data: of } = await sb.from('olcu_fiyatlari').select('*').order('sira');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet((of || []).map(r => ({ 'Ölçü (cm)': r.ad, ...Object.fromEntries(COST_COLS.map(c => [c[1], r[c[0]]])), 'Toplam maliyet': r.toplam_maliyet, 'Önerilen fiyat': r.onerilen_fiyat, 'Satış fiyatı (elle)': r.satis_fiyati_elle ?? '', 'Kullanılan fiyat': r.kullanilan_fiyat, 'Net kâr': r.net_kar, 'Kâr marjı': r.kar_marji }))), 'Maliyet ve fiyat');
    save(X, wb, 'tablolan_tum_veriler');
  } catch (e) { fail(e); }
}

// ---------- boot ----------
let booted = false, starting = null;
function start() { return starting ||= boot().finally(() => { starting = null; }); }
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  S.session = session;
  if (!session) { booted = false; return renderAuth(); }
  try {
    await loadProfiles();
    if (!S.me) { await new Promise(r => setTimeout(r, 800)); await loadProfiles(); }
  } catch (e) { fail(e); }
  if (!S.me || !S.me.is_active) { booted = false; return renderPending(); }
  try { await loadOptions(); } catch (e) { fail(e); }
  renderShell();
  booted = true;
  route();
}
window.addEventListener('hashchange', () => { if (booted) route(); });
sb.auth.onAuthStateChange((ev) => { setTimeout(() => { if (ev === 'SIGNED_IN' && !booted) start(); if (ev === 'SIGNED_OUT') { booted = false; S.me = null; renderAuth(); } }, 0); });
start();
