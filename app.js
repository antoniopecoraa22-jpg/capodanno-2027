/* Gestionale Capodanno — app statica (GitHub Pages) + Google Sheet come database */
(function () {
  'use strict';

  const CFG = window.CONFIG || {};
  const DEMO = !CFG.API_URL;
  const LS_ME = 'capo_me';
  const LS_KEY = 'capo_chiave';
  const LS_DEMO = 'capo_demo_v2';
  const LS_LAST = 'capo_last_choice';

  // La chiave arriva nel link (https://sito/#chiave) e viene ricordata su questo dispositivo
  const hashKey = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
  // la chiave resta nel link: così "Aggiungi a Home" su iPhone salva il link completo
  // (l'app dalla Home ha una memoria separata da Safari e senza chiave non entrerebbe)
  if (hashKey) localStorage.setItem(LS_KEY, hashKey);
  else if (localStorage.getItem(LS_KEY)) history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(localStorage.getItem(LS_KEY)));

  const S = {
    me: localStorage.getItem(LS_ME) || '',
    chiave: localStorage.getItem(LS_KEY) || '',
    data: { organizzatori: [], fasce: [], gruppi: [], quote: [], spese: [], movimenti: [], bar: [], lineup: [], sale: [] },
    loaded: false,
    view: 'riepilogo',
    f: { fascia: 'all', gruppo: 'all', q: '', mine: false },
  };

  const TABLE_KEY = { Quote: 'quote', Spese: 'spese', Movimenti: 'movimenti', Bar: 'bar', Lineup: 'lineup' };
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v));
  const fmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0, useGrouping: 'always' });
  const eur = (n) => fmt.format(n || 0);
  const sum = (arr, fn) => arr.reduce((a, x) => a + fn(x), 0);
  const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dIT = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const isoDay = (v) => (v ? String(v).slice(0, 10) : '');
  const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };

  // ------------------------------------------------------------------ API
  async function api(body) {
    if (DEMO) return demoApi(body);
    const res = await fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // niente preflight CORS
      body: JSON.stringify(Object.assign({}, body, { chi: S.me, chiave: S.chiave })),
    });
    return res.json();
  }

  function demoSeed() {
    const now = new Date().toISOString();
    const spese = [['villa', 4500], ['carico bar', 6000], ['barman', 2000, '3 sotto, 3 dentro e fuori il resto'], ['allestimento', 2200], ['siae', 1400], ['cassiera', 300], ['parcheggiatore', 150], ['mondialol', 140], ['pulizia', 500], ['sicurezza', 2000], ['service', 1700], ['colazione', 500], ['dj', 1000]]
      .map((r, i) => ({ id: 's' + i, voce: r[0], qta: 1, prezzo: r[1], tipo: 'Spesa', stato: 'DA PAGARE', pagatoDa: '', note: r[2] || '', creatoDa: 'import Excel', creatoIl: now }));
    return {
      organizzatori: ['Organizzatore 1', 'Organizzatore 2', 'Organizzatore 3'],
      fasce: [
        { id: 'q35', nome: 'QUOTE 35 AMICI', prezzo: 35, tipo: 'lista', dal: '', al: '2026-12-20' },
        { id: 'q40', nome: 'QUOTE 40', prezzo: 40, tipo: 'lista', dal: '2026-12-21', al: '2026-12-25' },
        { id: 'q45', nome: 'QUOTE 45', prezzo: 45, tipo: 'lista', dal: '2026-12-26', al: '2026-12-30' },
        { id: 'q50', nome: 'QUOTE 50', prezzo: 50, tipo: 'lista', dal: '2026-12-31', al: '2026-12-31' },
        { id: 'fuori', nome: 'Fuorilista', prezzo: '', tipo: 'fuorilista', dal: '', al: '' },
        { id: 'omaggio', nome: 'Omaggi', prezzo: 0, tipo: 'omaggio', dal: '', al: '' },
      ],
      gruppi: [{ id: 'g1', nome: 'Gruppo 1', membri: 'Organizzatore 1, Organizzatore 2' }, { id: 'g2', nome: 'Gruppo 2', membri: 'Organizzatore 3' }],
      quote: [], spese, movimenti: [], bar: [], lineup: [], sale: [{ id: '1', nome: 'HOUSE' }, { id: '2', nome: 'COMMERCIALE' }],
    };
  }

  function demoApi(body) {
    const db = JSON.parse(localStorage.getItem(LS_DEMO) || 'null') || demoSeed();
    const save = () => localStorage.setItem(LS_DEMO, JSON.stringify(db));
    const t = TABLE_KEY[body.table];
    const now = new Date().toISOString();
    if (body.action === 'load') { save(); return Promise.resolve({ ok: true, data: db }); }
    if (body.action === 'addMany') {
      const rows = body.rows.map((r) => Object.assign({}, r, { id: Math.random().toString(36).slice(2), creatoDa: S.me, creatoIl: now }));
      db[t].push(...rows); save(); return Promise.resolve({ ok: true, rows });
    }
    if (body.action === 'add') {
      const row = Object.assign({}, body.row, { id: Math.random().toString(36).slice(2), creatoDa: S.me, creatoIl: now });
      db[t].push(row); save(); return Promise.resolve({ ok: true, row });
    }
    const i = db[t].findIndex((r) => r.id === body.id);
    if (i < 0) return Promise.resolve({ ok: false, error: 'Riga non trovata' });
    if (body.action === 'delete') { db[t].splice(i, 1); save(); return Promise.resolve({ ok: true }); }
    db[t][i] = Object.assign({}, db[t][i], body.row, { modificatoDa: S.me, modificatoIl: now }); save();
    return Promise.resolve({ ok: true, row: db[t][i] });
  }

  function setSync(state) { $('#sync').className = 'sync ' + (state || ''); }

  async function load(silent) {
    if (!silent) setSync('busy');
    try {
      const r = await api({ action: 'load' });
      if (!r.ok) {
        if (r.chiave === false) { S.loaded = false; showBlocked(r.error); return false; }
        throw new Error(r.error);
      }
      S.data = normalize(r.data);
      S.loaded = true;
      setSync('');
      return true;
    } catch (e) {
      setSync('off');
      if (!silent) toast('Connessione non riuscita: ' + e.message, true);
      return false;
    }
  }

  function normalize(d) {
    d.fasce = (d.fasce || []).filter((f) => f.id).map((f) => Object.assign(f, { id: String(f.id), dal: isoDay(f.dal), al: isoDay(f.al), tipo: String(f.tipo || 'lista').toLowerCase() }));
    d.gruppi = (d.gruppi || []).filter((g) => g.id).map((g) => Object.assign(g, { id: String(g.id), membriList: String(g.membri || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean) }));
    d.organizzatori = (d.organizzatori || []).map(String).filter(Boolean);
    ['quote', 'spese', 'movimenti', 'bar', 'lineup'].forEach((k) => (d[k] = d[k] || []));
    d.sale = (d.sale && d.sale.length ? d.sale : [{ id: '1', nome: 'HOUSE' }, { id: '2', nome: 'COMMERCIALE' }]).map((x) => ({ id: String(x.id), nome: String(x.nome) }));
    d.lineup.forEach((x) => { x.sala = String(x.sala || ''); x.dalle = oraIT(x.dalle); x.alle = oraIT(x.alle); });
    return d;
  }

  // Salvataggio "ottimista": la modifica si vede subito, il server lavora in sottofondo.
  // Se il server risponde con un errore la modifica viene annullata e compare un avviso.
  let pending = 0, lastFail = false;
  const isTmp = (id) => String(id || '').startsWith('tmp-');
  function mutate(action, table, row, id) {
    const key = TABLE_KEY[table];
    const before = S.data[key].slice();
    const old = before.find((x) => x.id === id);
    const desc = (r) => (r ? (r.cognome ? `${r.cognome} ${r.nome || ''}`.trim() : r.voce || r.prodotto || r.nome || `${r.da || ''} → ${r.a || ''}`) : '');
    const tmpId = 'tmp-' + Math.random().toString(36).slice(2);
    if (action === 'add') S.data[key].push(Object.assign({}, row, { id: tmpId, creatoDa: S.me, creatoIl: new Date().toISOString() }));
    if (action === 'update') S.data[key] = S.data[key].map((x) => (x.id === id ? Object.assign({}, x, row, { modificatoDa: S.me }) : x));
    if (action === 'delete') S.data[key] = S.data[key].filter((x) => x.id !== id);
    pending++;
    setSync('busy');
    render();
    api({ action, table, row, id })
      .then((r) => {
        if (!r.ok) throw new Error(r.error);
        if (action === 'add') S.data[key] = S.data[key].map((x) => (x.id === tmpId ? r.row : x));
        if (action === 'update') S.data[key] = S.data[key].map((x) => (x.id === id ? r.row : x));
        lastFail = false;
      })
      .catch((e) => {
        if (action === 'add') S.data[key] = S.data[key].filter((x) => x.id !== tmpId);
        if (action === 'update' && old) S.data[key] = S.data[key].map((x) => (x.id === id ? old : x));
        if (action === 'delete' && old) S.data[key].push(old);
        lastFail = true;
        toast(`NON salvato: ${desc(row || old)} — ${e.message}. Riprova.`, true);
      })
      .finally(() => {
        pending--;
        if (!pending) setSync(lastFail ? 'off' : '');
        render();
      });
    return Promise.resolve(true);
  }
  // Tante righe in una sola chiamata (un solo aggiornamento dell'Excel)
  function mutateMany(table, rows) {
    const key = TABLE_KEY[table];
    const tmpIds = rows.map(() => 'tmp-' + Math.random().toString(36).slice(2));
    rows.forEach((row, i) => S.data[key].push(Object.assign({}, row, { id: tmpIds[i], creatoDa: S.me, creatoIl: new Date().toISOString() })));
    pending++;
    setSync('busy');
    render();
    api({ action: 'addMany', table, rows })
      .then((r) => {
        if (!r.ok) throw new Error(r.error);
        const byTmp = {}; tmpIds.forEach((t, i) => (byTmp[t] = r.rows[i]));
        S.data[key] = S.data[key].map((x) => byTmp[x.id] || x);
        lastFail = false;
        toast(`${rows.length} ${rows.length === 1 ? 'persona salvata' : 'persone salvate'} ✓`);
      })
      .catch((e) => {
        S.data[key] = S.data[key].filter((x) => tmpIds.indexOf(x.id) < 0);
        lastFail = true;
        toast(`NON salvato l'elenco di ${rows.length} persone — ${e.message}. Riprova.`, true);
      })
      .finally(() => {
        pending--;
        if (!pending) setSync(lastFail ? 'off' : '');
        render();
      });
  }
  window.addEventListener('beforeunload', (e) => { if (pending) { e.preventDefault(); e.returnValue = ''; } });

  // ------------------------------------------------------------- calcoli
  const fasciaById = (id) => S.data.fasce.find((f) => f.id === String(id));
  const gruppoById = (id) => S.data.gruppi.find((g) => g.id === String(id));
  const fasciaNome = (id) => (fasciaById(id) || { nome: id || '—' }).nome;
  const gruppoNome = (id) => (gruppoById(id) || { nome: id || 'Senza gruppo' }).nome;
  // Il gruppo di una quota è il gruppo di chi l'ha presa (foglio Gruppi, colonna "membri")
  const gruppoDi = (nome) => S.data.gruppi.find((g) => g.membriList.some((m) => same(m, nome)));
  const gruppoQuota = (q) => { const g = gruppoDi(q.incassatoDa); return g ? g.id : (gruppoById(q.gruppo) ? String(q.gruppo) : ''); };
  const rigaSpesa = (s) => (num(s.qta) ? num(s.qta) * num(s.prezzo) : num(s.prezzo));
  const rigaBar = (b) => (b.qta === '' || b.qta == null ? 1 : num(b.qta)) * num(b.prezzo);
  const totBar = () => sum(S.data.bar, rigaBar);
  const totDj = () => sum(S.data.lineup, (d) => num(d.cachet));
  // Le spese "carico bar" e "dj" seguono da sole i totali di Bar e Line-up (come fa il server)
  const AUTO = [{ voce: 'carico bar', tot: totBar, da: 'Bar', view: 'bar' }, { voce: 'dj', tot: totDj, da: 'Line-up', view: 'lineup' }];
  const autoDi = (s) => AUTO.find((a) => same(a.voce, s && s.voce) && a.tot() > 0);
  function applyAuto() {
    AUTO.forEach((a) => {
      const t = Math.round(a.tot() * 100) / 100;
      if (!(t > 0)) return;
      const s = S.data.spese.find((x) => same(x.voce, a.voce));
      if (s) { s.prezzo = t; s.qta = 1; }
    });
  }
  function oraIT(t) { const m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
  const chiaveOra = (d) => (!d.dalle ? '9' : (d.dalle < '12:00' ? '1' : '0') + d.dalle);
  const salaNome = (id) => (S.data.sale.find((x) => x.id === String(id)) || { nome: '' }).nome;
  const isCauzione = (s) => String(s.tipo).toLowerCase() === 'cauzione';
  const isSaldato = (s) => String(s.stato).toUpperCase() === 'SALDATO';
  const isOmaggio = (q) => (fasciaById(q.fascia) || {}).tipo === 'omaggio';
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  function fasciaAttuale(day = todayISO()) {
    return S.data.fasce.filter((f) => f.tipo === 'lista').find((f) => (!f.dal || f.dal <= day) && (!f.al || f.al >= day)) || null;
  }

  function organizzatori() {
    const set = new Map();
    const add = (n) => { n = String(n || '').trim(); if (n && !set.has(n.toLowerCase())) set.set(n.toLowerCase(), n); };
    S.data.organizzatori.forEach(add);
    S.data.quote.forEach((q) => add(q.incassatoDa));
    S.data.spese.forEach((s) => add(s.pagatoDa));
    S.data.movimenti.forEach((m) => { add(m.da); add(m.a); });
    return [...set.values()];
  }

  function cassa() {
    const d = S.data;
    const rows = organizzatori().map((nome) => {
      const qs = d.quote.filter((q) => same(q.incassatoDa, nome));
      const incassato = sum(qs, (q) => num(q.importo));
      const pagato = sum(d.spese.filter((s) => isSaldato(s) && same(s.pagatoDa, nome)), rigaSpesa);
      const dato = sum(d.movimenti.filter((m) => same(m.da, nome)), (m) => num(m.importo));
      const ricevuto = sum(d.movimenti.filter((m) => same(m.a, nome)), (m) => num(m.importo));
      return { nome, n: qs.length, incassato, pagato, dato, ricevuto, saldo: incassato - pagato - dato + ricevuto };
    });
    const nonAssegnati = sum(d.quote.filter((q) => !String(q.incassatoDa || '').trim()), (q) => num(q.importo));
    return { rows, nonAssegnati, totale: sum(rows, (r) => r.saldo) };
  }

  function stats() {
    const d = S.data;
    const quote = d.quote;
    const incassi = sum(quote, (q) => num(q.importo));
    const omaggi = quote.filter(isOmaggio).length;
    const paganti = quote.length - omaggi;
    const spese = sum(d.spese.filter((s) => !isCauzione(s)), rigaSpesa);
    const cauzioni = sum(d.spese.filter(isCauzione), rigaSpesa);
    const saldate = sum(d.spese.filter(isSaldato), rigaSpesa);
    const daPagare = sum(d.spese.filter((s) => !isSaldato(s)), rigaSpesa);
    const perFascia = d.fasce.map((f) => {
      const qs = quote.filter((q) => String(q.fascia) === f.id);
      return { f, n: qs.length, tot: sum(qs, (q) => num(q.importo)) };
    });
    const ids = d.gruppi.map((g) => g.id);
    const perGruppo = ids.concat(quote.some((q) => gruppoQuota(q) === '') ? [''] : []).map((id) => {
      const qs = quote.filter((q) => gruppoQuota(q) === id);
      const g = gruppoById(id);
      return { id, nome: id === '' ? 'Senza gruppo' : gruppoNome(id), membri: g ? g.membriList : [], n: qs.length, omaggi: qs.filter(isOmaggio).length, tot: sum(qs, (q) => num(q.importo)) };
    });
    return { incassi, omaggi, paganti, spese, cauzioni, saldate, daPagare, utile: incassi - spese, perFascia, perGruppo, cassa: cassa() };
  }

  // ------------------------------------------------------------- render
  function render() {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === S.view));
    applyAuto();
    $('#fab').title = { spese: 'Nuova spesa', cassa: 'Registra passaggio di soldi', bar: 'Aggiungi prodotto', lineup: 'Aggiungi DJ' }[S.view] || 'Nuovo ingresso';
    $('#main').innerHTML = { riepilogo: viewRiepilogo, ingressi: viewIngressi, spese: viewSpese, cassa: viewCassa, bar: viewBar, lineup: viewLineup }[S.view]();
  }

  const kpi = (lbl, val, sub) => `<div class="card kpi"><div class="lbl">${lbl}</div><div class="val">${val}</div><div class="sub">${esc(sub)}</div></div>`;

  function hero() {
    const fa = fasciaAttuale();
    const day = todayISO();
    let txt = '';
    if (fa && fa.al) {
      const days = Math.round((new Date(fa.al) - new Date(day)) / 864e5);
      txt = days === 0 ? 'ultimo giorno a questo prezzo' : `ancora ${days} ${days === 1 ? 'giorno' : 'giorni'} (fino al ${dIT(fa.al)})`;
    }
    const steps = S.data.fasce.filter((f) => f.tipo === 'lista').map((f) => {
      const cls = fa && f.id === fa.id ? 'now' : f.al && f.al < day ? 'past' : '';
      const per = f.dal && f.al && f.dal === f.al ? dIT(f.al) : f.dal && f.al ? `${dIT(f.dal)}–${dIT(f.al)}` : f.al ? `fino al ${dIT(f.al)}` : f.dal ? `dal ${dIT(f.dal)}` : '';
      return `<span class="step ${cls}">${eur(num(f.prezzo))} · ${per}</span>`;
    }).join('');
    return `<div class="card hero">
      <div><div class="muted small">Prezzo biglietto oggi</div><div class="price">${fa ? eur(num(fa.prezzo)) : '—'}</div></div>
      <div><div style="font-weight:600">${fa ? esc(fa.nome) : 'Nessuna fascia attiva oggi'}</div><div class="muted small">${esc(txt)}</div></div>
      <div class="steps">${steps}</div>
    </div>`;
  }

  function cassaTable(c, compact) {
    const max = Math.max(1, ...c.rows.map((r) => Math.abs(r.saldo)));
    const rows = c.rows.filter((r) => !compact || r.incassato || r.pagato || r.dato || r.ricevuto);
    if (!rows.length) return '<div class="empty">Nessun soldo incassato o speso ancora.</div>';
    return `<table>
      <thead><tr><th>Organizzatore</th>${compact ? '' : '<th class="num hide-m">Incassato</th><th class="num hide-m">Spese pagate</th><th class="num hide-m">Dato / ricevuto</th>'}<th class="num">Deve avere</th></tr></thead>
      <tbody>${rows.map((r) => {
        const mov = r.ricevuto - r.dato;
        const detail = [r.n ? `${r.n} ${r.n === 1 ? 'ingresso' : 'ingressi'} · ${eur(r.incassato)}` : '', r.pagato ? `spese −${eur(r.pagato)}` : '', mov ? `${mov > 0 ? 'ricevuti +' : 'dati −'}${eur(Math.abs(mov))}` : ''].filter(Boolean).join(' · ');
        return `<tr>
          <td><b>${esc(r.nome)}</b>${same(r.nome, S.me) ? ' <span class="badge">tu</span>' : ''}<div class="muted small ${compact ? '' : 'show-m-block'}">${esc(detail)}</div>
            <div class="mini-bar"><span style="width:${(Math.abs(r.saldo) / max) * 100}%;${r.saldo < 0 ? 'background:var(--red)' : ''}"></span></div></td>
          ${compact ? '' : `<td class="num hide-m">${eur(r.incassato)}</td><td class="num hide-m">${r.pagato ? '−' + eur(r.pagato) : '—'}</td><td class="num hide-m">${mov ? (mov > 0 ? '+' : '−') + eur(Math.abs(mov)) : '—'}</td>`}
          <td class="num"><b class="${r.saldo < 0 ? 'neg' : 'gold'}" style="font-size:17px">${eur(r.saldo)}</b></td>
        </tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td>Totale soldi in mano</td>${compact ? '' : `<td class="num hide-m">${eur(sum(c.rows, (r) => r.incassato))}</td><td class="num hide-m">−${eur(sum(c.rows, (r) => r.pagato))}</td><td class="num hide-m"></td>`}<td class="num">${eur(c.totale)}</td></tr></tfoot>
    </table>`;
  }

  function viewRiepilogo() {
    const st = stats();
    const cover = st.spese ? Math.min(100, (st.incassi / st.spese) * 100) : 100;
    const fa = fasciaAttuale();
    const mancano = Math.max(0, st.spese - st.incassi);
    const biglietti = fa && num(fa.prezzo) ? Math.ceil(mancano / num(fa.prezzo)) : null;
    const maxF = Math.max(1, ...st.perFascia.map((x) => x.n));
    const maxG = Math.max(1, ...st.perGruppo.map((x) => x.n));
    const pagPct = st.saldate + st.daPagare ? (st.saldate / (st.saldate + st.daPagare)) * 100 : 0;
    const ultimi = [...S.data.quote].sort((a, b) => String(b.creatoIl).localeCompare(String(a.creatoIl))).slice(0, 6);

    return `${hero()}
    <div class="grid kpis">
      ${kpi('Incassato', eur(st.incassi), `${st.paganti} paganti`)}
      ${kpi('Spese', eur(st.spese), 'senza cauzioni')}
      ${kpi('Utile', `<span class="${st.utile >= 0 ? 'pos' : 'neg'}">${eur(st.utile)}</span>`, st.utile >= 0 ? 'in attivo' : 'ancora da coprire')}
      ${kpi('Cauzioni', `<span style="color:var(--blue)">${eur(st.cauzioni)}</span>`, 'da recuperare')}
      ${kpi('Ingressi', st.paganti + st.omaggi, `${st.paganti} paganti · ${st.omaggi} omaggi`)}
    </div>

    <div class="card">
      <h3>Chi ha i soldi · quanto deve avere ogni organizzatore</h3>
      ${cassaTable(st.cassa, true)}
      ${st.cassa.nonAssegnati ? `<p class="hint gold" style="margin:10px 0 0">⚠ ${eur(st.cassa.nonAssegnati)} di ingressi senza "incassato da".</p>` : ''}
    </div>

    <div class="card">
      <h3>Copertura spese</h3>
      <div class="bar"><span style="width:${cover}%"></span></div>
      <div class="legend"><span>${eur(st.incassi)} incassati su ${eur(st.spese)} di spese</span><span>${Math.round(cover)}%</span></div>
      <p style="margin:12px 0 0">${mancano > 0
        ? `Mancano <b class="gold">${eur(mancano)}</b>${biglietti != null ? ` → circa <b class="gold">${biglietti}</b> biglietti a ${eur(num(fa.prezzo))}` : ''} per andare in pari.`
        : '<span class="pos">Spese coperte ✓</span> Tutto quello che entra da adesso è utile.'}</p>
    </div>

    <div class="grid two">
      <div class="card"><h3>Per fascia</h3><table>
        <thead><tr><th>Fascia</th><th class="num">Persone</th><th class="num">Incasso</th></tr></thead>
        <tbody>${st.perFascia.map((x) => `<tr class="click" data-goto-fascia="${esc(x.f.id)}"><td>${esc(x.f.nome)}<div class="mini-bar"><span style="width:${(x.n / maxF) * 100}%"></span></div></td><td class="num">${x.n}</td><td class="num">${eur(x.tot)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Totale</td><td class="num">${S.data.quote.length}</td><td class="num">${eur(st.incassi)}</td></tr></tfoot>
      </table></div>
      <div class="card"><h3>Per gruppo</h3><table>
        <thead><tr><th>Gruppo</th><th class="num">Persone</th><th class="num">Incasso</th></tr></thead>
        <tbody>${st.perGruppo.map((x) => `<tr class="click" data-goto-gruppo="${esc(x.id)}"><td>${esc(x.nome)}${x.membri.length && !x.membri.every((m) => x.nome.toLowerCase().includes(m.toLowerCase())) ? `<div class="muted small">${esc(x.membri.join(' · '))}</div>` : ''}<div class="mini-bar"><span style="width:${(x.n / maxG) * 100}%"></span></div></td><td class="num">${x.n}${x.omaggi ? ` <span class="muted small">(${x.omaggi} omg)</span>` : ''}</td><td class="num">${eur(x.tot)}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>

    <div class="grid two">
      <div class="card"><h3>Pagamento spese</h3>
        <div class="bar green"><span style="width:${pagPct}%"></span></div>
        <div class="legend"><span class="pos">Saldate ${eur(st.saldate)}</span><span class="neg">Da pagare ${eur(st.daPagare)}</span></div>
        <p class="muted small" style="margin:12px 0 0">Lordo (spese + cauzioni): ${eur(st.spese + st.cauzioni)}</p>
      </div>
      <div class="card"><h3>Ultimi inseriti</h3>
        ${ultimi.length ? `<table><tbody>${ultimi.map((q) => `<tr><td>${esc(q.cognome)} ${esc(q.nome)}<div class="muted small">${esc(fasciaNome(q.fascia))} · da ${esc(q.creatoDa)} · ${when(q.creatoIl)}</div></td><td class="num">${eur(num(q.importo))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ancora nessun ingresso. Premi ＋ per aggiungere il primo.</div>'}
      </div>
    </div>`;
  }

  function viewIngressi() {
    const f = S.f;
    const all = S.data.quote;
    const q = f.q.trim().toLowerCase();
    const rows = all.filter((r) =>
      (f.fascia === 'all' || String(r.fascia) === f.fascia) &&
      (f.gruppo === 'all' || gruppoQuota(r) === f.gruppo) &&
      (!f.mine || same(r.creatoDa, S.me) || same(r.incassatoDa, S.me)) &&
      (!q || `${r.cognome} ${r.nome} ${r.note}`.toLowerCase().includes(q)));
    const chips = [`<button class="chip ${f.fascia === 'all' ? 'active' : ''}" data-fascia="all">Tutte<b>${all.length}</b></button>`]
      .concat(S.data.fasce.map((x) => `<button class="chip ${f.fascia === x.id ? 'active' : ''}" data-fascia="${esc(x.id)}">${esc(x.nome)}<b>${all.filter((r) => String(r.fascia) === x.id).length}</b></button>`)).join('');

    const ids = S.data.gruppi.map((g) => g.id);
    const groups = ids.concat(['']).map((id) => ({
      id, rows: rows.filter((r) => gruppoQuota(r) === id)
        .sort((a, b) => `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it')),
    })).filter((g) => g.rows.length);

    const body = groups.map((g) => `<tr class="group-head"><td colspan="5">${esc(g.id === '' ? 'Senza gruppo' : gruppoNome(g.id)).toUpperCase()} · ${g.rows.length} ${g.rows.length === 1 ? 'persona' : 'persone'} · ${eur(sum(g.rows, (r) => num(r.importo)))}</td></tr>` +
      g.rows.map((r, i) => `<tr class="click" data-edit-quota="${esc(r.id)}">
        <td class="muted hide-m">${i + 1}</td>
        <td><b>${esc(r.cognome)}</b> ${esc(r.nome)}<div class="muted small">${[`<span class="show-m-inline">${esc(fasciaNome(r.fascia))} · </span>`, r.incassatoDa ? `<span class="show-m-inline">da ${esc(r.incassatoDa)}</span>` : '', r.note ? ` ${esc(r.note)}` : ''].join('')}</div></td>
        <td class="hide-m">${esc(fasciaNome(r.fascia))}</td>
        <td class="hide-m">${esc(r.incassatoDa) || '<span class="neg">—</span>'}</td>
        <td class="num"><b>${eur(num(r.importo))}</b></td>
      </tr>`).join('')).join('');

    return `<div class="toolbar">
        <input id="fq" type="search" placeholder="Cerca nome o cognome…" value="${esc(f.q)}">
        <select id="fg"><option value="all">Tutti i gruppi</option>${S.data.gruppi.map((g) => `<option value="${esc(g.id)}" ${f.gruppo === g.id ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select>
        <button class="chip ${f.mine ? 'active' : ''}" id="fmine">Solo i miei</button>
        <button class="chip" id="felenco">📋 Incolla elenco</button>
      </div>
      <div class="chips">${chips}</div>
      <div class="card scroll" style="padding:6px 8px">
        ${rows.length ? `<table>
          <thead><tr><th class="hide-m">#</th><th>Cognome Nome</th><th class="hide-m">Fascia</th><th class="hide-m">Incassato da</th><th class="num">Pagato</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr><td class="hide-m"></td><td>${rows.length} ${rows.length === 1 ? 'persona' : 'persone'}</td><td class="hide-m"></td><td class="hide-m"></td><td class="num">${eur(sum(rows, (r) => num(r.importo)))}</td></tr></tfoot>
        </table>` : `<div class="empty">${all.length ? 'Nessun risultato con questi filtri.' : 'Ancora nessun ingresso. Premi ＋ per aggiungere il primo.'}</div>`}
      </div>`;
  }

  function viewSpese() {
    const st = stats();
    const rows = [...S.data.spese].sort((a, b) => rigaSpesa(b) - rigaSpesa(a));
    return `<div class="grid kpis">
        ${kpi('Totale spese', eur(st.spese), 'senza cauzioni')}
        ${kpi('Cauzioni', `<span style="color:var(--blue)">${eur(st.cauzioni)}</span>`, 'tornano indietro')}
        ${kpi('Lordo', eur(st.spese + st.cauzioni), 'spese + cauzioni')}
        ${kpi('Saldate', `<span class="pos">${eur(st.saldate)}</span>`, '')}
        ${kpi('Da pagare', `<span class="neg">${eur(st.daPagare)}</span>`, '')}
      </div>
      <div class="card scroll" style="padding:6px 8px">
        ${rows.length ? `<table>
          <thead><tr><th>Voce</th><th class="num hide-m">Q.tà</th><th class="num hide-m">Prezzo</th><th class="num">Totale</th><th class="hide-m">Tipo</th><th>Stato</th><th class="hide-m">Pagato da</th></tr></thead>
          <tbody>${rows.map((s) => `<tr class="click" data-edit-spesa="${esc(s.id)}">
            <td><b>${esc(s.voce)}</b>${isCauzione(s) ? ' <span class="badge cauzione show-m-inline">Cauzione</span>' : ''}${autoDi(s) ? ` <span class="badge auto" data-goto-view="${autoDi(s).view}">auto · ${autoDi(s).da}</span>` : ''}<div class="muted small">${s.pagatoDa ? `<span class="show-m-inline">pagato da ${esc(s.pagatoDa)} · </span>` : ''}${esc(s.note)}</div></td>
            <td class="num hide-m">${num(s.qta) || ''}</td>
            <td class="num hide-m">${eur(num(s.prezzo))}</td>
            <td class="num"><b>${eur(rigaSpesa(s))}</b></td>
            <td class="hide-m"><span class="badge ${isCauzione(s) ? 'cauzione' : 'spesa'}">${isCauzione(s) ? 'Cauzione' : 'Spesa'}</span></td>
            <td><button class="badge ${isSaldato(s) ? 'saldato' : 'dapagare'}" data-toggle-stato="${esc(s.id)}" title="Clicca per cambiare">${isSaldato(s) ? 'SALDATO' : 'DA PAGARE'}</button></td>
            <td class="hide-m">${esc(s.pagatoDa)}</td>
          </tr>`).join('')}</tbody>
        </table>` : '<div class="empty">Nessuna spesa. Premi ＋ per aggiungerne una.</div>'}
      </div>`;
  }

  function viewBar() {
    const rows = S.data.bar;
    return `<div class="grid kpis">
        ${kpi('Totale carico bar', eur(totBar()), 'va da solo nella spesa "carico bar"')}
        ${kpi('Prodotti', rows.length, `${sum(rows, (b) => (b.qta === '' ? 1 : num(b.qta)))} pezzi in tutto`)}
      </div>
      <div class="toolbar"><button class="chip" id="felencoBar">📋 Incolla elenco</button></div>
      <div class="card scroll" style="padding:6px 8px">
        ${rows.length ? `<table>
          <thead><tr><th>Prodotto</th><th class="num">Q.tà</th><th class="num">Prezzo</th><th class="num">Totale</th></tr></thead>
          <tbody>${rows.map((b) => `<tr class="click" data-edit-bar="${esc(b.id)}">
            <td><b>${esc(b.prodotto)}</b>${b.note ? `<div class="muted small">${esc(b.note)}</div>` : ''}</td>
            <td class="num">${b.qta === '' ? '' : num(b.qta)}</td>
            <td class="num">${eur(num(b.prezzo))}</td>
            <td class="num"><b>${eur(rigaBar(b))}</b></td>
          </tr>`).join('')}</tbody>
          <tfoot><tr><td>Totale carico bar</td><td></td><td></td><td class="num">${eur(totBar())}</td></tr></tfoot>
        </table>` : '<div class="empty">Nessun prodotto. Premi ＋ per aggiungere bottiglie, diluenti, ghiaccio…<br><span class="small">Finché la lista è vuota, la spesa "carico bar" resta la stima scritta a mano.</span></div>'}
      </div>`;
  }

  function viewLineup() {
    const djs = S.data.lineup;
    const riga = (d) => `<tr class="click" data-edit-dj="${esc(d.id)}">
        <td class="muted">${d.dalle || d.alle ? `${esc(d.dalle || '?')}–${esc(d.alle || '?')}` : '—'}</td>
        <td><b>${esc(d.nome)}</b>${d.note ? `<div class="muted small">${esc(d.note)}</div>` : ''}</td>
        <td class="num">${num(d.cachet) ? eur(num(d.cachet)) : '<span class="muted">—</span>'}</td>
      </tr>`;
    const tab = (list) => `<table><thead><tr><th>Orario</th><th>DJ</th><th class="num">Cachet</th></tr></thead><tbody>${list.map(riga).join('')}</tbody>
      <tfoot><tr><td></td><td>${list.length} DJ</td><td class="num">${eur(sum(list, (d) => num(d.cachet)))}</td></tr></tfoot></table>`;
    const sale = S.data.sale.map((sa) => {
      const list = djs.filter((d) => d.sala === sa.id).sort((a, b) => chiaveOra(a).localeCompare(chiaveOra(b)));
      return `<div class="card"><h3>${esc(sa.nome)}</h3>${list.length ? `<div class="scroll">${tab(list)}</div>` : '<div class="empty">Nessun DJ in questa sala.</div>'}</div>`;
    }).join('');
    const senza = djs.filter((d) => !S.data.sale.some((sa) => sa.id === d.sala));
    return `<div class="grid kpis">
        ${kpi('Totale DJ', eur(totDj()), 'va da solo nella spesa "dj"')}
        ${kpi('DJ', djs.length, `${djs.filter((d) => num(d.cachet)).length} con cachet`)}
      </div>
      <div class="grid two">${sale}</div>
      ${senza.length ? `<div class="card"><h3>DJ senza sala</h3><div class="scroll">${tab(senza)}</div></div>` : ''}
      <p class="hint">Il nome delle sale si cambia nell'Excel (scheda line-up, celle B4 e F4).</p>`;
  }

  function formBar(row) {
    const isNew = !row;
    row = row || { qta: 1 };
    form.innerHTML = `<h2>${isNew ? 'Nuovo prodotto bar' : 'Modifica prodotto'}</h2>
      <label>Prodotto<input name="prodotto" value="${esc(row.prodotto)}" required placeholder="es. Vodka 1L, Tonica, Ghiaccio…"></label>
      <div class="row2">
        <label>Quantità<input name="qta" type="number" step="1" min="0" inputmode="numeric" value="${esc(row.qta)}"></label>
        <label>Prezzo cad. €<input name="prezzo" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(row.prezzo)}" required></label>
      </div>
      <p class="hint" id="totBar"></p>
      <label>Note<input name="note" value="${esc(row.note)}" placeholder="es. fornitore, cauzione vuoti…"></label>
      ${stamp(isNew ? null : row)}
      ${footer(isNew, isNew ? '<button type="submit" class="btn" value="again">Salva e aggiungi altro</button>' : '')}`;
    const upd = () => { $('#totBar').textContent = 'Totale: ' + eur(rigaBar({ qta: form.elements.qta.value, prezzo: form.elements.prezzo.value })); };
    form.elements.qta.oninput = upd; form.elements.prezzo.oninput = upd; upd();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      data.prodotto = data.prodotto.trim();
      data.qta = data.qta === '' ? '' : Number(data.qta);
      data.prezzo = Number(data.prezzo || 0);
      const again = e.submitter && e.submitter.value === 'again';
      await mutate(isNew ? 'add' : 'update', 'Bar', data, row.id);
      toast(`${data.prodotto} salvato ✓`);
      if (again) { formBar(); form.elements.prodotto.focus(); } else modal.close();
    };
    bindCommon(() => mutate('delete', 'Bar', null, row.id), row.prodotto);
    openModal();
    if (isNew) form.elements.prodotto.focus();
  }

  // Elenco bar incollato: "10 Vodka 15" / "Vodka 10 x 15" / "Ghiaccio 80"
  function parseBar(text) {
    return String(text || '').split(/\r?\n/).map((l) => l.replace(/^\s*[-•*·–—>]\s*/, '').replace(/€/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean).map((l) => {
      let qta = '', prezzo = 0, prodotto = l, m;
      if ((m = l.match(/^(\d+)\s*[x×]?\s+(.+?)\s+(\d+(?:[.,]\d{1,2})?)$/i))) { qta = Number(m[1]); prodotto = m[2]; prezzo = Number(m[3].replace(',', '.')); }
      else if ((m = l.match(/^(.+?)\s+(\d+)\s*[x×*]\s*(\d+(?:[.,]\d{1,2})?)$/i))) { prodotto = m[1]; qta = Number(m[2]); prezzo = Number(m[3].replace(',', '.')); }
      else if ((m = l.match(/^(.+?)\s+(\d+(?:[.,]\d{1,2})?)$/))) { prodotto = m[1]; prezzo = Number(m[2].replace(',', '.')); }
      return { prodotto: prodotto.replace(/[\s:,;-]+$/, ''), qta, prezzo, note: '' };
    });
  }

  function formElencoBar() {
    form.innerHTML = `<h2>Incolla elenco bar</h2>
      <label>Prodotti (uno per riga)<textarea name="elenco" rows="9" required placeholder="10 Vodka 15&#10;Tonica 48 x 1,20&#10;Ghiaccio 80"></textarea></label>
      <p class="hint">Formati: "quantità prodotto prezzo" (10 Vodka 15), "prodotto quantità x prezzo" (Tonica 48 x 1,20) oppure "prodotto prezzo" (Ghiaccio 80). Il prezzo è quello di un pezzo.</p>
      <div id="anteprima"></div>
      <div class="actions"><button type="button" class="btn ghost" data-act="close">Annulla</button><button type="submit" class="btn primary" id="salvaElenco">Salva</button></div>`;
    const preview = () => {
      const rs = parseBar(form.elements.elenco.value);
      $('#anteprima').innerHTML = rs.length ? `<div class="card scroll" style="padding:6px 8px;max-height:240px"><table>
        <thead><tr><th>Prodotto</th><th class="num">Q.tà</th><th class="num">Prezzo</th><th class="num">Totale</th></tr></thead>
        <tbody>${rs.map((b) => `<tr><td><b>${esc(b.prodotto)}</b></td><td class="num">${b.qta === '' ? '' : b.qta}</td><td class="num">${eur(b.prezzo)}</td><td class="num">${eur(rigaBar(b))}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>${rs.length} prodotti</td><td></td><td></td><td class="num">${eur(sum(rs, rigaBar))}</td></tr></tfoot></table></div>` : '';
      $('#salvaElenco').textContent = rs.length ? `Salva ${rs.length} prodotti` : 'Salva';
    };
    form.elements.elenco.oninput = preview;
    form.onsubmit = (e) => {
      e.preventDefault();
      const rs = parseBar(form.elements.elenco.value);
      if (!rs.length) return toast('Scrivi almeno un prodotto', true);
      mutateMany('Bar', rs);
      modal.close();
    };
    bindCommon(null, '');
    openModal();
    form.elements.elenco.focus();
  }

  function formDj(row) {
    const isNew = !row;
    row = row || { sala: (S.data.sale[0] || {}).id || '' };
    form.innerHTML = `<h2>${isNew ? 'Nuovo DJ' : 'Modifica DJ'}</h2>
      <label>Nome DJ<input name="nome" value="${esc(row.nome)}" required></label>
      <label>Sala<select name="sala">${S.data.sale.map((sa) => opt(sa.id, sa.nome, row.sala)).join('')}${opt('', '— nessuna (solo cachet) —', row.sala)}</select></label>
      <div class="row2">
        <label>Dalle<input name="dalle" type="time" value="${esc(row.dalle)}"></label>
        <label>Alle<input name="alle" type="time" value="${esc(row.alle)}"></label>
      </div>
      <label>Cachet €<input name="cachet" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(row.cachet)}"></label>
      <label>Note<input name="note" value="${esc(row.note)}"></label>
      ${stamp(isNew ? null : row)}
      ${footer(isNew)}`;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      data.nome = data.nome.trim();
      data.cachet = data.cachet === '' ? '' : Number(data.cachet);
      await mutate(isNew ? 'add' : 'update', 'Lineup', data, row.id);
      toast(`${data.nome} salvato ✓`);
      modal.close();
    };
    bindCommon(() => mutate('delete', 'Lineup', null, row.id), row.nome);
    openModal();
    if (isNew) form.elements.nome.focus();
  }

  function viewCassa() {
    const st = stats();
    const c = st.cassa;
    const senzaPagatore = S.data.spese.filter((s) => isSaldato(s) && !String(s.pagatoDa || '').trim());
    const atteso = st.incassi - st.saldate;
    const movs = [...S.data.movimenti].sort((a, b) => String(b.creatoIl).localeCompare(String(a.creatoIl)));
    return `<div class="card">
        <h3>Quanto deve avere ogni organizzatore</h3>
        <p class="muted small" style="margin:-4px 0 12px">Soldi incassati − spese che ha pagato − soldi passati ad altri + soldi ricevuti.</p>
        <div class="scroll">${cassaTable(c, false)}</div>
      </div>
      <div class="card">
        <h3>Controllo</h3>
        <table><tbody>
          <tr><td>Incassato in tutto</td><td class="num">${eur(st.incassi)}</td></tr>
          <tr><td>Spese già saldate</td><td class="num">−${eur(st.saldate)}</td></tr>
          <tr><td><b>Dovrebbero esserci in giro</b></td><td class="num"><b>${eur(atteso)}</b></td></tr>
          <tr><td>Somma di quello che hanno gli organizzatori</td><td class="num">${eur(c.totale)}</td></tr>
          <tr><td>Differenza</td><td class="num"><b class="${Math.abs(atteso - c.totale) < 0.01 ? 'pos' : 'neg'}">${Math.abs(atteso - c.totale) < 0.01 ? 'Torna ✓' : eur(atteso - c.totale)}</b></td></tr>
        </tbody></table>
        ${c.nonAssegnati ? `<p class="hint gold" style="margin:10px 0 0">⚠ ${eur(c.nonAssegnati)} di ingressi non hanno "incassato da": apri l'ingresso e indica chi ha preso i soldi.</p>` : ''}
        ${senzaPagatore.length ? `<p class="hint gold" style="margin:10px 0 0">⚠ Spese saldate senza "pagato da": ${senzaPagatore.map((s) => `<b>${esc(s.voce)}</b> (${eur(rigaSpesa(s))})`).join(', ')}.</p>` : ''}
      </div>
      <div class="card">
        <h3>Passaggi di soldi tra organizzatori</h3>
        <p class="muted small" style="margin:-4px 0 12px">Quando uno dà dei soldi a un altro (es. li consegna a chi tiene la cassa). Premi ＋ per registrarlo.</p>
        ${movs.length ? `<table><tbody>${movs.map((m) => `<tr class="click" data-edit-mov="${esc(m.id)}"><td><b>${esc(m.da)}</b> → <b>${esc(m.a)}</b><div class="muted small">${when(m.creatoIl)}${m.note ? ' · ' + esc(m.note) : ''}</div></td><td class="num"><b>${eur(num(m.importo))}</b></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:16px">Nessun passaggio registrato.</div>'}
      </div>`;
  }

  // -------------------------------------------------------------- forms
  const modal = $('#modal');
  const form = $('#modalForm');
  const opt = (v, label, sel) => `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
  const seg = (name, values, sel) => `<div class="seg">${values.map((v) => `<label><input type="radio" name="${name}" value="${esc(v)}" ${v === sel ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div>`;
  const orgOpts = (sel, empty) => (empty ? opt('', empty, sel) : '') +
    organizzatori().map((n) => opt(n, n, sel)).join('') + (sel && !organizzatori().some((n) => same(n, sel)) ? opt(sel, sel, sel) : '');
  const meOrg = () => organizzatori().find((n) => same(n, S.me)) || '';
  const footer = (isNew, extra = '') => `<div class="actions">
      ${!isNew ? '<button type="button" class="btn danger left" data-act="delete">Elimina</button>' : ''}
      <button type="button" class="btn ghost" data-act="close">Annulla</button>${extra}
      <button type="submit" class="btn primary" value="save">Salva</button>
    </div>`;
  const stamp = (row) => (row && row.creatoDa ? `<p class="hint">Inserito da ${esc(row.creatoDa)} ${when(row.creatoIl)}${row.modificatoDa ? ` · modificato da ${esc(row.modificatoDa)} ${when(row.modificatoIl)}` : ''}</p>` : '');

  function formQuota(row) {
    const last = JSON.parse(localStorage.getItem(LS_LAST) || '{}');
    const isNew = !row;
    const fa = fasciaAttuale();
    row = row || {
      fascia: (fa && fa.id) || last.fascia || (S.data.fasce[0] || {}).id,
      incassatoDa: meOrg(),
    };
    if (isNew) row.importo = num((fasciaById(row.fascia) || {}).prezzo) || '';
    form.innerHTML = `<h2>${isNew ? 'Nuovo ingresso' : 'Modifica ingresso'}</h2>
      <label>Fascia<select name="fascia">${S.data.fasce.map((f) => opt(f.id, f.nome + (f.prezzo !== '' ? ` · ${eur(num(f.prezzo))}` : ''), row.fascia)).join('')}</select></label>
      <div class="row2">
        <label>Cognome<input name="cognome" value="${esc(row.cognome)}" required autocapitalize="words"></label>
        <label>Nome<input name="nome" value="${esc(row.nome)}" autocapitalize="words"></label>
      </div>
      <div class="row2">
        <label>Pagato €<input name="importo" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(row.importo)}"></label>
        <label>Chi prende la quota<select name="incassatoDa" required>${orgOpts(row.incassatoDa, '— scegli —')}</select></label>
      </div>
      <p class="hint" id="gruppoHint"></p>
      <label>Note<input name="note" value="${esc(row.note)}" placeholder="es. pagato con Revolut, deve ancora 10 €…"></label>
      <p id="dupWarn" class="hint gold"></p>
      ${stamp(isNew ? null : row)}
      ${isNew ? '<p class="hint"><button type="button" class="btn" id="toElenco">📋 Devi inserire più persone? Incolla un elenco</button></p>' : ''}
      ${footer(isNew, isNew ? '<button type="submit" class="btn" value="again">Salva e aggiungi altro</button>' : '')}`;
    if (isNew) $('#toElenco').onclick = () => formElenco({ fascia: form.elements.fascia.value, importo: form.elements.importo.value, incassatoDa: form.elements.incassatoDa.value, note: form.elements.note.value });

    const updGruppo = () => { const g = gruppoDi(form.elements.incassatoDa.value); $('#gruppoHint').textContent = g ? `Va nel gruppo: ${g.nome}` : (form.elements.incassatoDa.value ? 'Questa persona non è in nessun gruppo (foglio Gruppi)' : ''); };
    form.elements.incassatoDa.onchange = updGruppo; updGruppo();
    const fSel = form.elements.fascia;
    fSel.onchange = () => { const f = fasciaById(fSel.value); form.elements.importo.value = f && f.prezzo !== '' ? num(f.prezzo) : ''; };
    const checkDup = () => {
      const c = form.elements.cognome.value.trim().toLowerCase(), n = form.elements.nome.value.trim().toLowerCase();
      const dup = c && S.data.quote.find((q) => q.id !== row.id && String(q.cognome).trim().toLowerCase() === c && String(q.nome).trim().toLowerCase() === n);
      $('#dupWarn').textContent = dup ? `⚠ ${dup.cognome} ${dup.nome} è già in lista (${fasciaNome(dup.fascia)}, inserito da ${dup.creatoDa}).` : '';
    };
    form.elements.cognome.oninput = checkDup;
    form.elements.nome.oninput = checkDup;

    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      data.cognome = data.cognome.trim(); data.nome = data.nome.trim();
      data.importo = data.importo === '' ? 0 : Number(data.importo);
      data.gruppo = (gruppoDi(data.incassatoDa) || {}).id || '';
      localStorage.setItem(LS_LAST, JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(LS_LAST) || '{}'), { fascia: data.fascia })));
      const again = e.submitter && e.submitter.value === 'again';
      lockForm(true);
      const ok = await mutate(isNew ? 'add' : 'update', 'Quote', data, row.id);
      lockForm(false);
      if (!ok) return;
      toast(`${data.cognome} ${data.nome} salvato ✓`);
      if (again) { formQuota(); form.elements.cognome.focus(); } else modal.close();
    };
    bindCommon(() => mutate('delete', 'Quote', null, row.id), `${row.cognome} ${row.nome}`);
    openModal();
    if (isNew) form.elements.cognome.focus();
  }

  // Elenco incollato: una persona per riga. "Rossi Mario", "Rossi, Mario", "1. Rossi Mario 30"…
  // Un numero in fondo alla riga è l'importo pagato da quella persona.
  function parseElenco(text, ordine, importoBase) {
    return String(text || '').split(/\r?\n/).map((l) => l
      .replace(/^\s*(?:\d+\s*[.)\-:]?|[-•*·–—>])\s+/, '').replace(/^\s*[-•*·–—>]/, '')
      .replace(/\s+/g, ' ').trim()).filter(Boolean).map((l) => {
      let importo = importoBase;
      const m = l.match(/^(.*?)[\s,;:-]+€?\s*(\d+(?:[.,]\d{1,2})?)\s*€?$/);
      if (m && m[1].trim()) { importo = Number(m[2].replace(',', '.')); l = m[1].trim(); }
      let cognome, nome;
      if (/[,;]/.test(l)) { const p = l.split(/\s*[,;]\s*/); cognome = p[0]; nome = p.slice(1).join(' '); }
      else {
        const p = l.split(' ');
        if (p.length === 1) { cognome = p[0]; nome = ''; }
        else if (ordine === 'nc') { nome = p[0]; cognome = p.slice(1).join(' '); }
        else {
          // cognomi composti: "Lo Presti", "De Luca", "Di Mauro", "La Rosa"…
          let k = 1;
          while (k < p.length - 1 && /^(de|di|da|del|della|dello|dei|degli|dal|dalla|la|lo|li|le|san|santa|van|von|mc)$/i.test(p[k - 1])) k++;
          cognome = p.slice(0, k).join(' '); nome = p.slice(k).join(' ');
        }
      }
      const cap = (x) => String(x || '').trim().toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());
      return { cognome: cap(cognome), nome: cap(nome), importo };
    });
  }

  function formElenco(pre) {
    const last = JSON.parse(localStorage.getItem(LS_LAST) || '{}');
    const fa = fasciaAttuale();
    pre = pre || {};
    const fascia0 = pre.fascia || (fa && fa.id) || last.fascia || (S.data.fasce[0] || {}).id;
    const imp0 = pre.importo !== undefined && pre.importo !== '' ? pre.importo : num((fasciaById(fascia0) || {}).prezzo) || '';
    form.innerHTML = `<h2>Aggiungi un elenco</h2>
      <div class="row2">
        <label>Fascia<select name="fascia">${S.data.fasce.map((f) => opt(f.id, f.nome + (f.prezzo !== '' ? ` · ${eur(num(f.prezzo))}` : ''), fascia0)).join('')}</select></label>
        <label>Pagato € (a testa)<input name="importo" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(imp0)}"></label>
      </div>
      <label>Chi prende le quote<select name="incassatoDa" required>${orgOpts(pre.incassatoDa || meOrg(), '— scegli —')}</select></label>
      <p class="hint" id="gruppoHint"></p>
      <label>Nomi (uno per riga)<textarea name="elenco" rows="9" required placeholder="Rossi Mario&#10;Bianchi Giulia&#10;Verdi Luca 30"></textarea></label>
      <div class="seg" id="ordine"><label><input type="radio" name="ordine" value="cn" ${last.ordine !== 'nc' ? 'checked' : ''}>Cognome Nome</label><label><input type="radio" name="ordine" value="nc" ${last.ordine === 'nc' ? 'checked' : ''}>Nome Cognome</label></div>
      <p class="hint">Puoi incollare direttamente da WhatsApp. Numeri e trattini a inizio riga vengono ignorati; un numero in fondo alla riga (es. "Verdi Luca 30") è quanto ha pagato quella persona.</p>
      <label>Note (per tutti)<input name="note" value="${esc(pre.note)}" placeholder="es. pagato con Revolut"></label>
      <div id="anteprima"></div>
      <div class="actions">
        <button type="button" class="btn ghost" data-act="close">Annulla</button>
        <button type="submit" class="btn primary" id="salvaElenco">Salva</button>
      </div>`;

    const el = form.elements;
    const updGruppo = () => { const g = gruppoDi(el.incassatoDa.value); $('#gruppoHint').textContent = g ? `Vanno nel gruppo: ${g.nome}` : (el.incassatoDa.value ? 'Questa persona non è in nessun gruppo (foglio Gruppi)' : ''); };
    const righe = () => parseElenco(el.elenco.value, el.ordine.value, el.importo.value === '' ? 0 : Number(el.importo.value));
    const key = (c, n) => `${String(c).trim().toLowerCase()}|${String(n).trim().toLowerCase()}`;
    const preview = () => {
      const rs = righe();
      const giaIn = new Set(S.data.quote.map((q) => key(q.cognome, q.nome)));
      const visti = new Set();
      const html = rs.map((r, i) => {
        const k = key(r.cognome, r.nome);
        const warn = giaIn.has(k) ? '⚠ già in lista' : visti.has(k) ? '⚠ ripetuto' : '';
        visti.add(k);
        return `<tr><td class="muted">${i + 1}</td><td><b>${esc(r.cognome)}</b></td><td>${esc(r.nome) || '<span class="muted">—</span>'}</td><td class="num">${eur(r.importo)}</td><td class="gold small">${warn}</td></tr>`;
      }).join('');
      $('#anteprima').innerHTML = rs.length ? `<div class="card scroll" style="padding:6px 8px;max-height:240px">
          <table><thead><tr><th>#</th><th>Cognome</th><th>Nome</th><th class="num">€</th><th></th></tr></thead><tbody>${html}</tbody>
          <tfoot><tr><td></td><td colspan="2">${rs.length} ${rs.length === 1 ? 'persona' : 'persone'}</td><td class="num">${eur(sum(rs, (r) => r.importo))}</td><td></td></tr></tfoot></table></div>` : '';
      $('#salvaElenco').textContent = rs.length ? `Salva ${rs.length} ${rs.length === 1 ? 'persona' : 'persone'}` : 'Salva';
    };
    el.incassatoDa.onchange = updGruppo; updGruppo();
    el.fascia.onchange = () => { const f = fasciaById(el.fascia.value); el.importo.value = f && f.prezzo !== '' ? num(f.prezzo) : ''; preview(); };
    el.importo.oninput = preview;
    el.elenco.oninput = preview;
    $('#ordine').onchange = preview;
    preview();

    form.onsubmit = (e) => {
      e.preventDefault();
      const rs = righe();
      if (!rs.length) return toast('Scrivi almeno un nome', true);
      if (rs.length > 300) return toast('Massimo 300 nomi alla volta', true);
      const base = { fascia: el.fascia.value, incassatoDa: el.incassatoDa.value, note: el.note.value.trim(), gruppo: (gruppoDi(el.incassatoDa.value) || {}).id || '' };
      localStorage.setItem(LS_LAST, JSON.stringify({ fascia: base.fascia, ordine: el.ordine.value }));
      mutateMany('Quote', rs.map((r) => Object.assign({}, base, r)));
      modal.close();
    };
    bindCommon(null, '');
    openModal();
    el.elenco.focus();
  }

  function formSpesa(row) {
    const isNew = !row;
    row = row || { qta: 1, tipo: 'Spesa', stato: 'DA PAGARE' };
    form.innerHTML = `<h2>${isNew ? 'Nuova spesa' : 'Modifica spesa'}</h2>
      <label>Voce<input name="voce" value="${esc(row.voce)}" required></label>
      <div class="row2">
        <label>Quantità<input name="qta" type="number" step="1" min="0" value="${esc(row.qta)}"></label>
        <label>Prezzo €<input name="prezzo" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(row.prezzo)}" required></label>
      </div>
      <p class="hint" id="totSpesa"></p>
      ${seg('tipo', ['Spesa', 'Cauzione'], isCauzione(row) ? 'Cauzione' : 'Spesa')}
      ${seg('stato', ['DA PAGARE', 'SALDATO'], isSaldato(row) ? 'SALDATO' : 'DA PAGARE')}
      <label>Pagata da (chi ha tirato fuori i soldi)<select name="pagatoDa">${orgOpts(row.pagatoDa, '—')}</select></label>
      <label>Note<input name="note" value="${esc(row.note)}"></label>
      ${stamp(isNew ? null : row)}
      ${footer(isNew)}`;
    const au = isNew ? null : autoDi(row);
    if (au) { form.elements.qta.readOnly = true; form.elements.prezzo.readOnly = true; }
    const upd = () => { $('#totSpesa').textContent = 'Totale: ' + eur(rigaSpesa({ qta: form.elements.qta.value, prezzo: form.elements.prezzo.value })) + (au ? ` · calcolato in automatico dalla sezione ${au.da}` : ''); };
    form.elements.qta.oninput = upd; form.elements.prezzo.oninput = upd; upd();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      data.voce = data.voce.trim();
      data.qta = data.qta === '' ? '' : Number(data.qta);
      data.prezzo = Number(data.prezzo || 0);
      if (data.stato === 'SALDATO' && !data.pagatoDa) data.pagatoDa = meOrg();
      lockForm(true);
      const ok = await mutate(isNew ? 'add' : 'update', 'Spese', data, row.id);
      lockForm(false);
      if (ok) { toast('Spesa salvata ✓'); modal.close(); }
    };
    bindCommon(() => mutate('delete', 'Spese', null, row.id), row.voce);
    openModal();
    if (isNew) form.elements.voce.focus();
  }

  function formMovimento(row) {
    const isNew = !row;
    row = row || { da: meOrg() };
    form.innerHTML = `<h2>${isNew ? 'Passaggio di soldi' : 'Modifica passaggio'}</h2>
      <p class="hint" style="margin:0">Es. un organizzatore consegna 500 € a chi tiene la cassa.</p>
      <div class="row2">
        <label>Chi dà<select name="da" required>${orgOpts(row.da, '— scegli —')}</select></label>
        <label>A chi<select name="a" required>${orgOpts(row.a, '— scegli —')}</select></label>
      </div>
      <label>Importo €<input name="importo" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(row.importo)}" required></label>
      <label>Note<input name="note" value="${esc(row.note)}"></label>
      <p id="movErr" class="err"></p>
      ${stamp(isNew ? null : row)}
      ${footer(isNew)}`;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if (same(data.da, data.a)) { $('#movErr').textContent = 'Chi dà e chi riceve devono essere diversi.'; return; }
      data.importo = Number(data.importo || 0);
      lockForm(true);
      const ok = await mutate(isNew ? 'add' : 'update', 'Movimenti', data, row.id);
      lockForm(false);
      if (ok) { toast('Passaggio registrato ✓'); modal.close(); }
    };
    bindCommon(() => mutate('delete', 'Movimenti', null, row.id), `${row.da} → ${row.a}`);
    openModal();
  }

  function bindCommon(onDelete, label) {
    form.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.act === 'close') return modal.close();
        if (b.dataset.act === 'delete' && confirm(`Eliminare "${label}"?\n(Resta comunque una copia nel foglio "Eliminati")`)) {
          lockForm(true);
          const ok = await onDelete();
          lockForm(false);
          if (ok) { toast('Eliminato'); modal.close(); }
        }
      };
    });
  }
  function lockForm(on) { form.querySelectorAll('button').forEach((b) => (b.disabled = on)); }
  function openModal() { if (!modal.open) modal.showModal(); }

  async function toggleStato(id) {
    const s = S.data.spese.find((x) => x.id === id);
    if (!s) return;
    const nuovo = isSaldato(s) ? 'DA PAGARE' : 'SALDATO';
    if (nuovo === 'SALDATO' && !String(s.pagatoDa || '').trim()) return formSpesa(Object.assign({}, s, { stato: 'SALDATO', pagatoDa: meOrg() }));
    if (await mutate('update', 'Spese', Object.assign({}, s, { stato: nuovo }), id)) toast(`${s.voce}: ${nuovo}`);
  }

  // -------------------------------------------------------------- export
  function exportExcel() {
    if (!window.XLSX) return toast('Libreria Excel non caricata (sei offline?)', true);
    const st = stats();
    const wb = XLSX.utils.book_new();
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      if (widths) ws['!cols'] = widths.map((w) => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    };
    add('RIEPILOGO', [
      [`${(CFG.EVENTO || 'Capodanno').toUpperCase()} — esportato il ${new Date().toLocaleString('it-IT')}`], [],
      ['Totale incassi', st.incassi], ['Totale spese (senza cauzioni)', st.spese], ['UTILE', st.utile],
      ['Cauzioni da recuperare', st.cauzioni], ['Spese saldate', st.saldate], ['Spese da pagare', st.daPagare], [],
      ['FASCIA', 'PREZZO €', 'PERSONE', 'TOTALE €'], ...st.perFascia.map((x) => [x.f.nome, x.f.prezzo, x.n, x.tot]), [],
      ['GRUPPO', 'PERSONE', 'OMAGGI', 'TOTALE €'], ...st.perGruppo.map((x) => [x.nome, x.n, x.omaggi, x.tot]),
    ], [34, 12, 10, 12]);
    add('CASSA', [['ORGANIZZATORE', 'INCASSATO €', 'SPESE PAGATE €', 'DATO AD ALTRI €', 'RICEVUTO €', 'DEVE AVERE €'],
      ...st.cassa.rows.map((c) => [c.nome, c.incassato, c.pagato, c.dato, c.ricevuto, c.saldo]), [],
      ['TOTALE', sum(st.cassa.rows, (c) => c.incassato), sum(st.cassa.rows, (c) => c.pagato), '', '', st.cassa.totale], [],
      ['PASSAGGI DI SOLDI'], ['DA', 'A', 'IMPORTO €', 'NOTE', 'QUANDO'],
      ...S.data.movimenti.map((m) => [m.da, m.a, num(m.importo), m.note, when(m.creatoIl)])], [18, 14, 15, 15, 12, 14]);
    const spese = S.data.spese.map((s) => [s.qta, s.voce, num(s.prezzo), rigaSpesa(s), isCauzione(s) ? 'Cauzione' : 'Spesa', isSaldato(s) ? 'SALDATO' : 'DA PAGARE', s.pagatoDa, s.note]);
    add('SPESE', [['Q.TÀ', 'VOCE', 'PREZZO €', 'TOTALE €', 'TIPO', 'STATO', 'PAGATO DA', 'NOTE'], ...spese, [],
      ['', 'TOTALE SPESE (senza cauzioni)', '', st.spese], ['', 'CAUZIONI', '', st.cauzioni], ['', 'LORDO (spese + cauzioni)', '', st.spese + st.cauzioni],
      ['', 'di cui SALDATE', '', st.saldate], ['', 'di cui DA PAGARE', '', st.daPagare]], [6, 26, 10, 10, 10, 11, 14, 30]);
    S.data.fasce.forEach((f) => {
      const qs = S.data.quote.filter((q) => String(q.fascia) === f.id);
      const aoa = [[`${f.nome}  ·  ${CFG.EVENTO || ''}`], ['#', 'COGNOME', 'NOME', 'PAGATO €', 'INCASSATO DA', 'NOTE']];
      const ids = S.data.gruppi.map((g) => g.id);
      ids.concat(['']).forEach((gid) => {
        const rows = qs.filter((q) => gruppoQuota(q) === gid)
          .sort((a, b) => `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it'));
        if (!rows.length && gid === '') return;
        aoa.push([`${(gid === '' ? 'Senza gruppo' : gruppoNome(gid)).toUpperCase()}  ·  ${rows.length} ${rows.length === 1 ? 'persona' : 'persone'}  ·  € ${sum(rows, (r) => num(r.importo))}`]);
        rows.forEach((r, i) => aoa.push([i + 1, r.cognome, r.nome, num(r.importo), r.incassatoDa, r.note]));
        aoa.push([]);
      });
      aoa.push(['', 'TOTALE', '', sum(qs, (r) => num(r.importo))], ['', 'PERSONE', '', qs.length]);
      add(f.nome, aoa, [5, 20, 18, 10, 14, 30]);
    });
    XLSX.writeFile(wb, `CAPO-DANNO_2027_${todayISO()}.xlsx`);
  }

  // ---------------------------------------------------------------- UI
  let toastT;
  function toast(msg, bad) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toastT);
    toastT = setTimeout(() => (el.className = 'toast'), bad ? 8000 : 2200);
  }

  function showApp() {
    $('#loading').classList.add('hidden');
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    $('#userName').textContent = S.me;
    $('#demoBanner').classList.toggle('hidden', !DEMO);
    render();
  }

  function showWho() {
    $('#loading').classList.add('hidden');
    $('#app').classList.add('hidden');
    $('#login').classList.remove('hidden');
    $('#loginErr').textContent = '';
    $('#loginForm').classList.remove('hidden');
    $('#whoList').innerHTML = organizzatori().map((n) => `<button type="button" class="chip ${same(n, S.me) ? 'active' : ''}" data-who="${esc(n)}">${esc(n)}</button>`).join('');
    $('#loginForm').elements.nome.value = S.me && !organizzatori().some((n) => same(n, S.me)) ? S.me : '';
  }

  function showBlocked(msg) {
    $('#loading').classList.add('hidden');
    $('#app').classList.add('hidden');
    $('#login').classList.remove('hidden');
    $('#whoList').innerHTML = '';
    $('#loginForm').querySelectorAll('label,button,p.muted').forEach((el) => el.classList.add('hidden'));
    $('#loginErr').textContent = msg || 'Link non valido.';
  }

  function enter(nome) {
    nome = String(nome || '').trim();
    if (!nome) { $('#loginErr').textContent = 'Scegli o scrivi il tuo nome'; return; }
    S.me = nome;
    localStorage.setItem(LS_ME, nome);
    showApp();
  }

  // events
  $('#loginForm').onsubmit = (e) => { e.preventDefault(); enter(e.target.elements.nome.value); };
  $('#whoList').onclick = (e) => { const b = e.target.closest('[data-who]'); if (b) enter(b.dataset.who); };
  $('#btnLogout').onclick = showWho;
  $('#btnExport').onclick = exportExcel;
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.view = b.dataset.view; render(); window.scrollTo(0, 0); } };
  $('#fab').onclick = () => (S.view === 'spese' ? formSpesa() : S.view === 'cassa' ? formMovimento() : S.view === 'bar' ? formBar() : S.view === 'lineup' ? formDj() : formQuota());

  $('#main').addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle-stato],[data-edit-spesa],[data-edit-quota],[data-edit-mov],[data-fascia],[data-goto-fascia],[data-goto-gruppo],[data-edit-bar],[data-edit-dj],[data-goto-view],#fmine,#felenco,#felencoBar');
    if (!t) return;
    const rid = t.dataset.toggleStato || t.dataset.editSpesa || t.dataset.editQuota || t.dataset.editMov || t.dataset.editBar || t.dataset.editDj;
    if (isTmp(rid)) { e.stopPropagation(); return toast('Un attimo, sto ancora salvando questa riga…'); }
    if (t.dataset.toggleStato) { e.stopPropagation(); return toggleStato(t.dataset.toggleStato); }
    if (t.dataset.editSpesa) return formSpesa(S.data.spese.find((s) => s.id === t.dataset.editSpesa));
    if (t.dataset.editQuota) return formQuota(S.data.quote.find((s) => s.id === t.dataset.editQuota));
    if (t.dataset.editMov) return formMovimento(S.data.movimenti.find((s) => s.id === t.dataset.editMov));
    if (t.dataset.fascia) { S.f.fascia = t.dataset.fascia; return render(); }
    if (t.dataset.gotoFascia) { S.f = { fascia: t.dataset.gotoFascia, gruppo: 'all', q: '', mine: false }; S.view = 'ingressi'; return render(); }
    if (t.dataset.gotoGruppo !== undefined) { S.f = { fascia: 'all', gruppo: t.dataset.gotoGruppo || 'all', q: '', mine: false }; S.view = 'ingressi'; return render(); }
    if (t.dataset.gotoView) { e.stopPropagation(); S.view = t.dataset.gotoView; render(); return window.scrollTo(0, 0); }
    if (t.dataset.editBar) return formBar(S.data.bar.find((s) => s.id === t.dataset.editBar));
    if (t.dataset.editDj) return formDj(S.data.lineup.find((s) => s.id === t.dataset.editDj));
    if (t.id === 'felenco') return formElenco();
    if (t.id === 'felencoBar') return formElencoBar();
    if (t.id === 'fmine') { S.f.mine = !S.f.mine; return render(); }
  });
  $('#main').addEventListener('input', (e) => {
    if (e.target.id === 'fq') {
      S.f.q = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = $('#fq'); el.focus(); el.setSelectionRange(pos, pos);
    }
  });
  $('#main').addEventListener('change', (e) => { if (e.target.id === 'fg') { S.f.gruppo = e.target.value; render(); } });

  // aggiornamento automatico: si vedono le modifiche degli altri senza ricaricare
  const appVisible = () => !$('#app').classList.contains('hidden');
  setInterval(async () => {
    if (!appVisible() || modal.open || document.hidden || pending) return;
    if (document.activeElement && document.activeElement.id === 'fq') return;
    if (await load(true)) render();
  }, Math.max(10, CFG.AGGIORNA_OGNI_SECONDI || 30) * 1000);
  // quando si riapre l'app (anche dalla Home): se è uscita una versione nuova si ricarica, altrimenti aggiorna i dati
  const MIA_VERSIONE = ((document.querySelector('script[src*="app.js"]') || {}).src || '').split('v=')[1] || '';
  let ultimoControllo = 0;
  async function versioneNuova() {
    if (!MIA_VERSIONE || Date.now() - ultimoControllo < 60000) return false;
    ultimoControllo = Date.now();
    try {
      const html = await (await fetch(location.pathname + '?c=' + Date.now(), { cache: 'no-store' })).text();
      const v = (html.match(/app\.js\?v=([\w.]+)/) || [])[1];
      return !!v && v !== MIA_VERSIONE;
    } catch (e) { return false; }
  }
  async function riapri() {
    if (document.hidden) return;
    if (!modal.open && !pending && (await versioneNuova())) { location.reload(); return; }
    if (appVisible() && !modal.open && !pending && (await load(true))) render();
  }
  document.addEventListener('visibilitychange', riapri);
  window.addEventListener('pageshow', (e) => { if (e.persisted) riapri(); });

  // se cambia la chiave nel link (es. link completo aperto dopo quello sbagliato) ricarica
  window.addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });

  // avvio
  document.title = `${CFG.EVENTO || 'Capodanno'} · Gestionale`;
  $('#title').textContent = CFG.EVENTO || 'Capodanno';
  $('#loginTitle').textContent = CFG.EVENTO || 'Capodanno';
  (async () => {
    if (!(await load())) { if (!S.loaded && $('#login').classList.contains('hidden')) showBlocked('Impossibile caricare i dati. Controlla la connessione e ricarica la pagina.'); return; }
    if (S.me) showApp(); else showWho();
  })();
})();
