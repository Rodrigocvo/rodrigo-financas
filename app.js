
// Finanças PRO (PWA) — a42115 — Tema Preto & Dourado (fosco)
(function() {
  'use strict';

  // --- Theme ---
  const root = document.documentElement;
  const THEME_KEY = 'fin_theme';
  const AUTO_KEY = 'fin_theme_auto';
  const btnTheme = document.getElementById('btnTheme');
  const prefAuto = document.getElementById('prefAutoTheme');

  function applyTheme(mode) {
    root.classList.remove('light');
    if (mode === 'light') root.classList.add('light');
    btnTheme.textContent = mode === 'light' ? '☀️' : '🌙';
  }

  function resolveTheme() {
    const auto = localStorage.getItem(AUTO_KEY) === '1';
    if (auto) {
      const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      applyTheme(sysDark ? 'dark' : 'light');
    } else {
      applyTheme(localStorage.getItem(THEME_KEY) || 'dark');
    }
    prefAuto.checked = localStorage.getItem(AUTO_KEY) === '1';
  }

  btnTheme.addEventListener('click', () => {
    const current = root.classList.contains('light') ? 'light' : 'dark';
    const next = current === 'light' ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, next);
    localStorage.setItem(AUTO_KEY, '0');
    resolveTheme();
  });

  prefAuto?.addEventListener('change', (e) => {
    localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0');
    resolveTheme();
  });

  resolveTheme();

  // --- Tabs ---
  const tabs = document.querySelectorAll('.tab');
  const views = document.querySelectorAll('.view');
  tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    views.forEach(v => v.classList.remove('active'));
    document.querySelector(t.dataset.target).classList.add('active');
  }));

  // --- Categories default ---
  const DEFAULT_CATEGORIES = ["Cartão de crédito", "Despesas de casa", "Empréstimo", "Seguro de vida", "Mercado", "Pets", "Saúde", "Transporte", "Internet", "Água", "Luz", "Outros"];

  // --- IndexedDB setup ---
  const DB_NAME = 'finapp_db';
  const DB_VERSION = 1;
  let db;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('entries')) {
          const s = d.createObjectStore('entries', { keyPath: 'id', autoIncrement: true });
          s.createIndex('by_date', 'date');
          s.createIndex('by_category', 'category');
          s.createIndex('by_type', 'type');
        }
        if (!d.objectStoreNames.contains('categories')) {
          const s2 = d.createObjectStore('categories', { keyPath: 'name' });
          // preload
          DEFAULT_CATEGORIES.forEach(c => s2.add({ name: c }));
        }
      };
      req.onsuccess = () => { db = req.result; resolve(db); };
      req.onerror = () => reject(req.error);
    });
  }

  function tx(store, mode='readonly') { return db.transaction(store, mode).objectStore(store); }

  // --- Categories UI ---
  const selCategoria = document.getElementById('categoria');
  const selFiltroCat = document.getElementById('fltCategoria');
  const listCats = document.getElementById('listaCategorias');
  const btnAddCat = document.getElementById('btnAddCat');
  const inpNovaCat = document.getElementById('novaCategoria');

  async function loadCategories() {
    const s = tx('categories');
    const r = s.getAll();
    const cats = await new Promise(res => { r.onsuccess = () => res(r.result.map(x=>x.name)); });
    cats.sort((a,b)=>a.localeCompare(b));
    selCategoria.innerHTML = cats.map(c=>`<option>${c}</option>`).join('');
    selFiltroCat.innerHTML = '<option value="">Todas</option>' + cats.map(c=>`<option>${c}</option>`).join('');
    listCats.innerHTML = cats.map(c=>`<li>${c}</li>`).join('');
  }

  btnAddCat?.addEventListener('click', async () => {
    const name = (inpNovaCat.value||'').trim();
    if (!name) return;
    await new Promise((resolve,reject)=>{
      const req = tx('categories','readwrite').add({ name });
      req.onsuccess = resolve; req.onerror = resolve; // ignore duplicates
    });
    inpNovaCat.value='';
    loadCategories();
  });

  // --- Entries (lancamentos) ---
  const form = document.getElementById('formLanc');
  const tbl = document.getElementById('tblLanc').querySelector('tbody');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const entry = {
      type: document.getElementById('tipo').value,
      category: selCategoria.value,
      amount: parseFloat(document.getElementById('valor').value||'0'),
      date: document.getElementById('data').value,
      due: document.getElementById('venc').value || null,
      status: document.getElementById('status').value,
      desc: document.getElementById('descricao').value || ''
    };
    if (!entry.date || !entry.category || !entry.amount) return;
    await new Promise((resolve, reject) => {
      const req = tx('entries','readwrite').add(entry);
      req.onsuccess = resolve; req.onerror = reject;
    });
    form.reset();
    refreshEntries();
    refreshEverything();
  });

  document.getElementById('fltPeriodo').addEventListener('change', refreshEntries);
  document.getElementById('fltStatus').addEventListener('change', refreshEntries);
  selFiltroCat.addEventListener('change', refreshEntries);

  function inMonth(dtStr, year, month) {
    if (!dtStr) return false;
    const d = new Date(dtStr + 'T00:00:00');
    return d.getFullYear()===year && (d.getMonth()+1)===month;
  }

  async function getAllEntries() {
    return await new Promise((resolve) => {
      const r = tx('entries').getAll();
      r.onsuccess = () => resolve(r.result||[]);
    });
  }

  async function refreshEntries() {
    const period = document.getElementById('fltPeriodo').value || new Date().toISOString().slice(0,7);
    const [year, month] = period.split('-').map(Number);
    const cat = selFiltroCat.value;
    const st = document.getElementById('fltStatus').value;
    const list = await getAllEntries();
    const filtered = list.filter(x => inMonth(x.date, year, month) && (!cat || x.category===cat) && (!st || x.status===st));

    // Render
    tbl.innerHTML = filtered.sort((a,b)=> (a.date||'').localeCompare(b.date)).map(x=>`<tr>
      <td>${fmtDate(x.date)}</td>
      <td>${fmtDate(x.due)}</td>
      <td>${x.type}</td>
      <td>${x.category}</td>
      <td>${escapeHTML(x.desc||'')}</td>
      <td>${fmtCurrency(x.amount)}</td>
      <td><span class="pill ${x.status==='Pago'?'ok':'warn'}">${x.status}</span></td>
      <td><button class="btn ghost" data-id="${x.id}">Excluir</button></td>
    </tr>`).join('');

    // bind delete
    tbl.querySelectorAll('button[data-id]').forEach(btn=>btn.addEventListener('click', async ()=>{
      const id = Number(btn.dataset.id);
      await new Promise((resolve)=>{ const rq = tx('entries','readwrite').delete(id); rq.onsuccess=resolve; });
      refreshEntries(); refreshEverything();
    }));
  }

  // --- Dashboard & Reports ---
  const dashPeriodo = document.getElementById('dashPeriodo');
  const repPeriodo = document.getElementById('repPeriodo');
  const kpiReceitas = document.getElementById('kpiReceitas');
  const kpiDespesas = document.getElementById('kpiDespesas');
  const kpiSaldo = document.getElementById('kpiSaldo');
  const kpiCartao = document.getElementById('kpiCartao');

  [dashPeriodo, repPeriodo].forEach(el=> el.addEventListener('change', refreshEverything));

  function fmtCurrency(v) { return (v||0).toLocaleString('pt-BR',{ style:'currency', currency:'BRL' }); }
  function fmtDate(s) { if(!s) return ''; const d = new Date(s+'T00:00:00'); return d.toLocaleDateString('pt-BR'); }
  function escapeHTML(s) { return (s||'').replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[m])); }

  async function refreshEverything() {
    const p = dashPeriodo.value || new Date().toISOString().slice(0,7);
    const [Y, M] = p.split('-').map(Number);
    repPeriodo.value = p; // sync
    document.getElementById('fltPeriodo').value = p; // sync

    const list = await getAllEntries();
    const monthList = list.filter(x=>inMonth(x.date, Y, M));

    const receitas = monthList.filter(x=>x.type==='Receita').reduce((a,b)=>a+b.amount,0);
    const despesas = monthList.filter(x=>x.type==='Despesa').reduce((a,b)=>a+b.amount,0);
    const cartao = monthList.filter(x=>x.category==='Cartão de crédito' && x.type==='Despesa').reduce((a,b)=>a+b.amount,0);

    kpiReceitas.textContent = fmtCurrency(receitas);
    kpiDespesas.textContent = fmtCurrency(despesas);
    kpiSaldo.textContent = fmtCurrency(receitas-despesas);
    kpiCartao.textContent = fmtCurrency(cartao);

    // Próximos vencimentos (15 dias)
    const tbody = document.querySelector('#tblVencimentos tbody');
    const now = new Date();
    const in15 = new Date(now.getTime()+15*24*3600*1000);
    const prox = monthList.filter(x=> x.due && new Date(x.due+'T00:00:00')>=now && new Date(x.due+'T00:00:00')<=in15 )
                          .sort((a,b)=> (a.due||'').localeCompare(b.due));
    tbody.innerHTML = prox.map(x=>`<tr>
      <td>${fmtDate(x.date)}</td>
      <td>${fmtDate(x.due)}</td>
      <td>${x.category}</td>
      <td>${escapeHTML(x.desc||'')}</td>
      <td>${fmtCurrency(x.amount)}</td>
      <td>${x.status}</td>
    </tr>`).join('');

    // Relatório por categoria
    const res = Object.create(null);
    monthList.filter(x=>x.type==='Despesa').forEach(x=> res[x.category] = (res[x.category]||0) + x.amount);
    const tbodyR = document.querySelector('#tblResumoMes tbody');
    tbodyR.innerHTML = Object.entries(res).sort((a,b)=>b[1]-a[1]).map(([cat,tot])=>`<tr><td>${cat}</td><td>${fmtCurrency(tot)}</td></tr>`).join('');

    drawPie('pieCategorias', res);
    drawBars('barDiaria', monthList);
  }

  // --- Minimal charts (no external libs) ---
  function drawPie(id, data) {
    const cv = document.getElementById(id); const ctx = cv.getContext('2d');
    ctx.clearRect(0,0,cv.width,cv.height);
    const vals = Object.values(data);
    const keys = Object.keys(data);
    const total = vals.reduce((a,b)=>a+b,0) || 1;
    let ang = -Math.PI/2; const cx=110, cy=110, r=90;
    const palette = ['#C2A35E','#9E8447','#D8BF7E','#B6954B','#7A632E','#E4CF9B','#8F7B49'];
    keys.forEach((k,i)=>{
      const frac = vals[i]/total; const a2=ang+frac*2*Math.PI;
      ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,r,ang,a2); ctx.closePath();
      ctx.fillStyle = palette[i%palette.length]; ctx.fill();
      ang = a2;
    });
    // legend
    ctx.font = '12px system-ui'; ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text');
    keys.slice(0,6).forEach((k,i)=>{
      ctx.fillStyle = palette[i%palette.length]; ctx.fillRect(220, 20+i*20, 12, 12);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text');
      ctx.fillText(k, 240, 31+i*20);
    });
  }

  function drawBars(id, list) {
    const cv = document.getElementById(id); const ctx = cv.getContext('2d');
    ctx.clearRect(0,0,cv.width,cv.height);
    // sum by day (despesas)
    const mp = new Map();
    list.forEach(x=>{ if(!x.date) return; const d=x.date.slice(-2); const v = (mp.get(d)||0) + (x.type==='Despesa'?x.amount:0); mp.set(d,v); });
    const days = Array.from({length:31}, (_,i)=>String(i+1).padStart(2,'0'));
    const vals = days.map(d=> mp.get(d)||0);
    const w = cv.width, h = cv.height, pad=24, gw=(w-2*pad)/days.length;
    const maxV = Math.max(1, ...vals);
    ctx.fillStyle = '#2A2A2A'; ctx.fillRect(pad, pad, w-2*pad, h-2*pad);
    vals.forEach((v,i)=>{
      const x=pad+i*gw+2; const barH = (h-2*pad-10)*v/maxV; const y=h-pad-barH;
      ctx.fillStyle = '#C2A35E'; ctx.fillRect(x,y,Math.max(1,gw-3),barH);
    });
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted');
    ctx.font='10px system-ui';
    for(let i=0;i<days.length;i+=3) ctx.fillText(days[i], pad+i*gw, h-6);
  }

  // --- Export CSV ---
  document.getElementById('btnExport').addEventListener('click', async () => {
    const rows = await getAllEntries();
    const head = ['id','type','category','amount','date','due','status','desc'];
    const csv = [head.join(';')].concat(rows.map(r=> head.map(k=>`"${String(r[k]??'').replace(/"/g,'""')}"`).join(';'))).join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download='financas.csv'; a.click();
  });

  // --- Init ---
  function setDefaultPeriodInputs() {
    const ym = new Date().toISOString().slice(0,7);
    document.getElementById('fltPeriodo').value = ym;
    document.getElementById('dashPeriodo').value = ym;
    document.getElementById('repPeriodo').value = ym;
  }

  openDB().then(() => loadCategories()).then(() => {
    setDefaultPeriodInputs();
    refreshEntries();
    refreshEverything();
  });

  // --- Service worker ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js'));
  }

})();
