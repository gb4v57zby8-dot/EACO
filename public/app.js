// Lavagna Cantieri - interfaccia (dati e login su Supabase)
'use strict';

// ---------- utilità date (sempre AAAA-MM-GG, mezzogiorno UTC per evitare sorprese di fuso) ----------
const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const d2 = iso => new Date(iso + 'T12:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const piu = (s, n) => { const d = d2(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lunedi = s => piu(s, -((d2(s).getUTCDay() + 6) % 7));
const gm = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '';               // GG/MM
const giorno = s => GIORNI[(d2(s).getUTCDay() + 6) % 7];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ETICHETTE = {
  tipoPersona: { interno: 'Interno', esterno: 'Esterno', terzista: 'Terzista' },
  tipoEvento: { arrivo_terzista: 'Arrivo terzista', consegna_materiale: 'Consegna materiale', sopralluogo: 'Sopralluogo', altro: 'Altro' },
  stato: { da_ordinare: 'Da ordinare', ordinato: 'Ordinato', in_cantiere: 'In cantiere' },
  ruolo: { admin: 'Amministratore', ufficio: 'Ufficio tecnico', lettura: 'Sola lettura', attesa: 'In attesa (nessun accesso)' },
};

// =====================================================================
// SUPABASE: collegamento, traduzione errori, accesso ai dati
// =====================================================================
const CONF = window.LAVAGNA_CONFIG || {};
const CONFIGURATO = /^https?:\/\//.test(CONF.supabaseUrl || '') && (CONF.supabaseKey || '').length > 20;
// link dalle email di Supabase (invito o recupero password): va letto prima che il client lo consumi
const DA_EMAIL = /type=(invite|recovery)/.exec(location.hash)?.[1] || null;
const sb = CONFIGURATO ? supabase.createClient(CONF.supabaseUrl, CONF.supabaseKey) : null;

function traduci(err) {
  const m = String(err?.message || err || '');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Nessuna connessione: riprova quando c\'è segnale.';
  if (err?.code === '42501' || /row-level security|permission denied/i.test(m)) return 'Non hai i permessi per questa operazione.';
  if (err?.code === '23514') return 'Dati non validi: controlla date e campi obbligatori.';
  if (err?.code === '23503') return 'Elemento collegato ad altri dati.';
  if (/Invalid login credentials/i.test(m)) return 'Email o password non corretti.';
  if (/Email not confirmed/i.test(m)) return 'Email non ancora confermata: controlla la posta.';
  if (/Password should be at least/i.test(m)) return 'La password deve avere almeno 6 caratteri.';
  if (/rate limit|too many/i.test(m)) return 'Troppi tentativi: riprova tra qualche minuto.';
  return m || 'Errore imprevisto';
}
const ok = ({ data, error }) => { if (error) throw new Error(traduci(error)); return data; };

const db = {
  async lavagna(settimana) {
    const chiave = 'lavagna:' + settimana;
    try {
      const dati = ok(await sb.rpc('lavagna', { giorno: settimana }));
      try { localStorage.setItem(chiave, JSON.stringify({ quando: Date.now(), dati })); } catch { /* spazio pieno: pazienza */ }
      return dati;
    } catch (e) {
      // senza segnale: ultima copia scaricata di questa settimana, in sola consultazione
      const copia = JSON.parse(localStorage.getItem(chiave) || 'null');
      if (copia && /connessione/.test(e.message)) return { ...copia.dati, nonAggiornato: copia.quando };
      throw e;
    }
  },
  lista: async (tab, ordine = 'nome') => ok(await sb.from(tab).select('*').order(ordine)),
  async salva(tab, rec, corpo) {
    const q = rec.id ? sb.from(tab).update(corpo).eq('id', rec.id) : sb.from(tab).insert(corpo);
    const righe = ok(await q.select());
    if (!righe.length) throw new Error('Non hai i permessi per questa operazione.');
    return righe[0];
  },
  async elimina(tab, id) {
    const righe = ok(await sb.from(tab).delete().eq('id', id).select('id'));
    if (!righe.length) throw new Error('Non hai i permessi per questa operazione.');
  },
  salvaBlocco: async dati => ok(await sb.rpc('salva_blocco', { dati })),
};

// =====================================================================
// STATO, RUOLI, NAVIGAZIONE
// =====================================================================
// giorno: filtro su un singolo giorno (null = tutta la settimana); scheda: cantiere visibile su telefono
const stato = { settimana: lunedi(oggi()), giorno: null, scheda: 0, dati: null, anagrafiche: null, utente: null };
const $app = document.getElementById('app');
const TELEFONO = matchMedia('(max-width: 899px)').matches;
if (TELEFONO) stato.giorno = oggi(); // dal telefono si parte da "oggi"

const ruolo = () => stato.utente?.ruolo;
const puo = {
  blocchi: () => ruolo() === 'admin',                              // creare, spostare, assegnare persone
  lavorazioni: () => ['admin', 'ufficio'].includes(ruolo()),       // lavorazioni e note dei blocchi
  eventiMateriali: () => ['admin', 'ufficio'].includes(ruolo()),
  gestione: () => ruolo() === 'admin',                             // cantieri, persone, chiusure, utenti
};

// pulsante "+" fisso in basso (telefono)
const $scelta = document.getElementById('scelta');
document.getElementById('fab').onclick = () => {
  $scelta.querySelector('[value=blocco]').hidden = !puo.blocchi();
  $scelta.showModal();
};
$scelta.addEventListener('close', () => {
  const v = $scelta.returnValue; $scelta.returnValue = '';
  const cantiere = stato.dati?.cantieri[stato.scheda]?.id;
  const fn = { blocco: moduloBlocco, evento: moduloEvento, materiale: moduloMateriale }[v];
  if (fn) fn({ cantiere_id: cantiere }).catch(e => alert(e.message));
});

function vistaCorrente() { const h = location.hash.slice(1); return /^[a-z]+$/.test(h) ? h : 'lavagna'; }
window.addEventListener('hashchange', mostra);
function mostra() {
  if (!stato.utente) return;
  let v = vistaCorrente();
  if (v === 'anagrafiche' && !puo.gestione()) v = 'lavagna';
  document.getElementById('fab').hidden = v !== 'lavagna' || !puo.eventiMateriali();
  document.body.classList.toggle('tv', v === 'tv');
  if (v === 'tv') return vistaTV();
  esciDaTV();
  document.querySelectorAll('.menu a').forEach(a => a.classList.toggle('attivo', a.dataset.vista === v));
  if (v === 'anagrafiche') return vistaAnagrafiche().catch(e => { $app.innerHTML = `<p class="errore">${esc(e.message)}</p>`; });
  return vistaLavagna();
}

// =====================================================================
// ACCESSO: login, password dimenticata, nuova password, uscita
// =====================================================================
function schermataAccesso(messaggio = '') {
  document.body.classList.add('fuori');
  $app.innerHTML = `
    <form class="accesso" id="accesso">
      <img src="icone/icona.svg" alt="" width="72" height="72">
      <h2>Lavagna Cantieri</h2>
      <label class="campo"><span>Email</span><input type="email" name="email" autocomplete="username" required></label>
      <label class="campo"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
      <p class="errore" id="accesso-errore">${esc(messaggio)}</p>
      <button class="primario" type="submit">Accedi</button>
      <button type="button" class="collegamento" id="dimenticata">Password dimenticata?</button>
    </form>`;
  const f = document.getElementById('accesso'), err = document.getElementById('accesso-errore');
  f.onsubmit = async ev => {
    ev.preventDefault(); err.textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) err.textContent = traduci(error);
  };
  document.getElementById('dimenticata').onclick = async () => {
    const email = f.email.value.trim();
    if (!email) { err.textContent = 'Scrivi prima la tua email.'; f.email.focus(); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    err.textContent = error ? traduci(error) : 'Se l\'email è registrata, riceverai un link per scegliere una nuova password.';
  };
}

function schermataNuovaPassword(invito, annullabile = false) {
  document.body.classList.add('fuori');
  $app.innerHTML = `
    <form class="accesso" id="nuova">
      <h2>${invito ? 'Benvenuto! Scegli la tua password' : 'Scegli una nuova password'}</h2>
      <label class="campo"><span>Nuova password</span><input type="password" name="p1" autocomplete="new-password" minlength="8" required></label>
      <label class="campo"><span>Ripeti la password</span><input type="password" name="p2" autocomplete="new-password" minlength="8" required></label>
      <p class="errore" id="nuova-errore"></p>
      <button class="primario" type="submit">Salva password</button>
      ${annullabile ? '<button type="button" class="collegamento" id="annulla-password">Annulla</button>' : ''}
    </form>`;
  document.getElementById('annulla-password')?.addEventListener('click', () => { document.body.classList.remove('fuori'); mostra(); });
  const f = document.getElementById('nuova'), err = document.getElementById('nuova-errore');
  f.onsubmit = async ev => {
    ev.preventDefault();
    if (f.p1.value !== f.p2.value) { err.textContent = 'Le due password non coincidono.'; return; }
    const { error } = await sb.auth.updateUser({ password: f.p1.value });
    if (error) { err.textContent = traduci(error); return; }
    history.replaceState(null, '', location.pathname + '#lavagna');
    entra();
  };
}

let inEntrata = false;
async function entra() {
  if (inEntrata) return; inEntrata = true;
  try { await entraDavvero(); } finally { inEntrata = false; }
}
async function entraDavvero() {
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return schermataAccesso();
    const p = ok(await sb.from('profili').select('*').eq('id', user.id).maybeSingle());
    if (!p) { await sb.auth.signOut(); return schermataAccesso('Utente senza profilo: contatta l\'amministratore.'); }
    if (p.ruolo === 'attesa') {
      document.body.classList.add('fuori');
      $app.innerHTML = `<div class="accesso"><h2>Accesso in attesa</h2>
        <p>L'account <b>${esc(p.email)}</b> non è ancora abilitato. Chiedi all'amministratore di assegnarti un ruolo, poi riapri l'app.</p>
        <button id="esci-attesa">Esci</button></div>`;
      document.getElementById('esci-attesa').onclick = async () => { await sb.auth.signOut(); location.reload(); };
      return;
    }
    stato.utente = p;
  } catch (e) {
    // senza segnale ma con sessione salvata: si consulta l'ultima copia
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return schermataAccesso(e.message);
    stato.utente = JSON.parse(localStorage.getItem('lavagna:utente') || 'null') || { ruolo: 'lettura', email: session.user.email };
  }
  localStorage.setItem('lavagna:utente', JSON.stringify(stato.utente));
  document.body.classList.remove('fuori');
  document.body.dataset.ruolo = stato.utente.ruolo;
  document.querySelector('.menu a[data-vista=anagrafiche]').hidden = !puo.gestione();
  document.getElementById('utente').innerHTML = `<span>${esc(stato.utente.nome || stato.utente.email)}</span><button id="password" title="Cambia password">Password</button><button id="esci">Esci</button>`;
  document.getElementById('password').onclick = () => schermataNuovaPassword(false, true);
  document.getElementById('esci').onclick = async () => {
    if (!confirm('Uscire dall\'app?')) return;
    await sb.auth.signOut();
    localStorage.clear();
    location.reload();
  };
  mostra();
}

// =====================================================================
// LAVAGNA
// =====================================================================
async function vistaLavagna() {
  try { stato.dati = await db.lavagna(stato.settimana); }
  catch (e) { $app.innerHTML = `<p class="errore">${esc(e.message)}</p>`; return; }
  const D = stato.dati;
  const giorni = [0, 1, 2, 3, 4, 5].map(i => piu(D.lunedi, i));
  const chiuso = g => D.chiusure.some(c => c.data_inizio <= g && c.data_fine >= g);
  const persona = Object.fromEntries(D.persone.map(p => [p.id, p]));
  const t = oggi();
  const G = giorni.includes(stato.giorno) ? stato.giorno : null; // filtro giorno (null = tutta la settimana)
  const modifica = puo.eventiMateriali();

  const avviso = D.nonAggiornato
    ? `<div class="offline">Senza connessione — dati aggiornati al ${new Date(D.nonAggiornato).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>` : '';
  const banner = D.chiusure.map(c => {
    let ripresa = piu(c.data_fine, 1); if (d2(ripresa).getUTCDay() === 0) ripresa = piu(ripresa, 1);
    return `<div class="chiusura">⛔ <b>${esc(c.descrizione)}</b>: dal ${gm(c.data_inizio)} al ${gm(c.data_fine)} — ripresa lavori ${giorno(ripresa).toLowerCase()} ${gm(ripresa)}</div>`;
  }).join('');

  const colonne = D.cantieri.map(c => {
    const blocchi = D.blocchi.filter(b => b.cantiere_id === c.id && (!G || (b.data_inizio <= G && b.data_fine >= G)));
    const eventi = D.eventi.filter(e => e.cantiere_id === c.id && (!G || e.data === G));
    const materiali = D.materiali.filter(m => m.cantiere_id === c.id);
    return `
    <section class="colonna" style="--c:${esc(c.colore)}" data-cantiere="${c.id}">
      <header>
        <h2>${esc(c.nome)}</h2>
        ${puo.blocchi() ? `<button class="piu" title="Nuovo blocco" aria-label="Nuovo blocco ${esc(c.nome)}" data-azione="nuovo-blocco" data-cantiere="${c.id}">+</button>` : ''}
      </header>
      ${c.indirizzo ? `<a class="indirizzo" href="https://maps.google.com/?q=${encodeURIComponent(c.indirizzo)}" target="_blank" rel="noopener">📍 ${esc(c.indirizzo)}</a>` : ''}
      ${blocchi.length ? '' : `<p class="vuoto">Nessun blocco ${G ? 'in questo giorno' : 'questa settimana'}</p>`}
      ${blocchi.map(b => `
        <article class="blocco ${puo.lavorazioni() ? 'tocca' : ''}" data-azione="blocco" data-id="${b.id}">
          <div class="date">Dal ${gm(b.data_inizio)} al ${gm(b.data_fine)}</div>
          <div class="giorni">${giorni.map(g => `<span class="${b.data_inizio <= g && b.data_fine >= g ? 'pieno' : ''} ${chiuso(g) ? 'chiuso' : ''} ${g === G ? 'scelto' : ''}" title="${giorno(g)} ${gm(g)}">${giorno(g)[0]}</span>`).join('')}</div>
          ${b.persone.length ? `<ul class="persone">${b.persone.map(pid => persona[pid]).filter(Boolean).sort((x, y) => x.nome.localeCompare(y.nome)).map(p => `<li class="${p.tipo}">${esc(p.nome)}</li>`).join('')}</ul>` : '<p class="nessuno">Nessuna persona assegnata</p>'}
          ${b.lavorazioni.length ? `<ul class="lavorazioni">${b.lavorazioni.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
          ${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}
        </article>`).join('')}
      ${eventi.length ? `<h3>Eventi</h3><ul class="eventi">${eventi.map(e => `
        <li class="${modifica ? 'tocca' : ''}" data-azione="evento" data-id="${e.id}"><span class="quando">${giorno(e.data)} ${gm(e.data)}</span>
          <span class="etichetta ${e.tipo}">${ETICHETTE.tipoEvento[e.tipo]}</span>
          ${esc(e.descrizione)}${e.ditta ? ` <i>— ${esc(e.ditta)}</i>` : ''}</li>`).join('')}</ul>` : ''}
      ${materiali.length ? `<h3>Materiali</h3><ul class="materiali">${materiali.map(m => {
        const ritardo = m.entro && m.entro < t && m.stato !== 'in_cantiere';
        return `<li class="${ritardo ? 'ritardo' : ''} ${modifica ? 'tocca' : ''}" data-azione="materiale" data-id="${m.id}">
          <span class="testo"><span class="quando">${m.entro ? 'entro ' + gm(m.entro) : 'senza data'}</span>
          ${esc(m.descrizione)}${m.fornitore ? ` <i>(${esc(m.fornitore)})</i>` : ''}</span>
          ${modifica ? `<button class="stato ${m.stato}" data-azione="cambia-stato" data-id="${m.id}" title="Tocca per cambiare stato">${ETICHETTE.stato[m.stato]}</button>`
                     : `<span class="stato ${m.stato}">${ETICHETTE.stato[m.stato]}</span>`}
        </li>`; }).join('')}</ul>` : ''}
    </section>`;
  }).join('');

  $app.innerHTML = `
    ${avviso}
    <div class="comandi">
      <div class="settimana">
        <button class="freccia" data-azione="sett" data-n="-7" aria-label="Settimana precedente">‹</button>
        <strong>${gm(D.lunedi)} – ${gm(D.sabato)}</strong>
        <button class="freccia" data-azione="sett" data-n="7" aria-label="Settimana successiva">›</button>
        <button data-azione="oggi">Oggi</button>
        <a class="pulsante" href="#tv" title="Lavagna a tutto schermo, solo cantieri con attività">⛶ Vista grande</a>
      </div>
      ${modifica ? `<div class="nuovi solo-desktop">
        ${puo.blocchi() ? '<button class="primario" data-azione="nuovo-blocco">+ Blocco</button>' : ''}
        <button data-azione="nuovo-evento">+ Evento</button>
        <button data-azione="nuovo-materiale">+ Materiale</button>
      </div>` : ''}
    </div>
    ${banner}
    <div class="striscia" role="tablist" aria-label="Giorno">
      <button class="${G ? '' : 'scelto'}" data-azione="giorno" data-g="">Settimana</button>
      ${giorni.map(g => `<button class="${chiuso(g) ? 'chiuso' : ''} ${g === t ? 'oggi' : ''} ${g === G ? 'scelto' : ''}" data-azione="giorno" data-g="${g}"><small>${giorno(g)}</small> ${gm(g)}</button>`).join('')}
    </div>
    ${D.cantieri.length ? `
      <nav class="schede" aria-label="Cantieri">${D.cantieri.map((c, i) => `<button style="--c:${esc(c.colore)}" data-azione="scheda" data-i="${i}">${esc(c.nome)}</button>`).join('')}</nav>
      <div class="lavagna">${colonne}</div>`
      : `<p class="vuoto grande">Nessun cantiere attivo.${puo.gestione() ? ' <a href="#anagrafiche">Inserisci i cantieri</a> per iniziare.' : ''}</p>`}
  `;
  collegaSchede();
  $app.querySelector('.striscia .scelto')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// Su telefono la lavagna mostra un cantiere alla volta: si scorre col dito o si tocca la scheda.
function collegaSchede() {
  const lav = $app.querySelector('.lavagna'); if (!lav) return;
  const schede = [...$app.querySelectorAll('.schede button')];
  const evidenzia = () => {
    const w = lav.clientWidth || 1;
    const i = Math.min(schede.length - 1, Math.round(lav.scrollLeft / w));
    stato.scheda = i;
    schede.forEach((s, k) => s.classList.toggle('attiva', k === i));
    schede[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  if (stato.scheda) lav.scrollLeft = stato.scheda * lav.clientWidth;
  lav.addEventListener('scroll', () => { clearTimeout(lav._t); lav._t = setTimeout(evidenzia, 60); }, { passive: true });
  evidenzia();
}

$app.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-azione]');
  if (!el) return;
  const a = el.dataset.azione, idn = Number(el.dataset.id);
  const D = stato.dati;
  try {
    switch (a) {
      case 'sett': stato.settimana = piu(stato.settimana, Number(el.dataset.n)); stato.giorno = null; return vistaLavagna();
      case 'oggi': stato.settimana = lunedi(oggi()); stato.giorno = oggi(); return vistaLavagna();
      case 'tv-sett': stato.settimana = piu(stato.settimana, Number(el.dataset.n)); return vistaTV();
      case 'tv-oggi': stato.settimana = lunedi(oggi()); return vistaTV();
      case 'tv-schermo': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      case 'giorno': stato.giorno = el.dataset.g || null; return vistaLavagna();
      case 'scheda': { const lav = $app.querySelector('.lavagna'); lav.scrollTo({ left: Number(el.dataset.i) * lav.clientWidth, behavior: 'smooth' }); return; }
      case 'nuovo-blocco': return puo.blocchi() && moduloBlocco({ cantiere_id: Number(el.dataset.cantiere) || undefined });
      case 'blocco': return puo.lavorazioni() && moduloBlocco(D.blocchi.find(b => b.id === idn));
      case 'nuovo-evento': return puo.eventiMateriali() && moduloEvento({});
      case 'evento': return puo.eventiMateriali() && moduloEvento(D.eventi.find(e => e.id === idn));
      case 'nuovo-materiale': return puo.eventiMateriali() && moduloMateriale({});
      case 'materiale': return puo.eventiMateriali() && moduloMateriale(D.materiali.find(m => m.id === idn));
      case 'cambia-stato': {
        ev.stopPropagation();
        if (D.nonAggiornato) throw new Error('Senza connessione non si possono fare modifiche.');
        const m = D.materiali.find(x => x.id === idn);
        const ordine = ['da_ordinare', 'ordinato', 'in_cantiere'];
        await db.salva('materiali', m, { stato: ordine[(ordine.indexOf(m.stato) + 1) % 3] });
        return vistaLavagna();
      }
      // gestione
      case 'nuovo-cantiere': return moduloCantiere({});
      case 'cantiere': return moduloCantiere(stato.anagrafiche.cantieri.find(x => x.id === idn));
      case 'nuova-persona': return moduloPersona({});
      case 'persona': return moduloPersona(stato.anagrafiche.persone.find(x => x.id === idn));
      case 'nuova-chiusura': return moduloChiusura({});
      case 'chiusura': return moduloChiusura(stato.anagrafiche.chiusure.find(x => x.id === idn));
      case 'profilo': return moduloProfilo(stato.anagrafiche.profili.find(x => x.id === el.dataset.id));
    }
  } catch (e) { alert(e.message); }
});

// =====================================================================
// VISTA GRANDE / MODALITÀ TV
// Tutto schermo, testo grande, nessun pulsante di modifica, solo i cantieri con attività nella settimana.
// Si aggiorna da sola ogni 5 minuti; dopo 30 minuti senza tocchi torna alla settimana corrente.
// =====================================================================
const TV = { timer: null, ultimoTocco: Date.now(), wakeLock: null };
function esciDaTV() {
  clearInterval(TV.timer); TV.timer = null;
  TV.wakeLock?.release().catch(() => {}); TV.wakeLock = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
async function vistaTV() {
  if (!TV.timer) {
    TV.timer = setInterval(() => {
      if (vistaCorrente() !== 'tv') return;
      if (Date.now() - TV.ultimoTocco > 30 * 60e3) stato.settimana = lunedi(oggi());
      vistaTV();
    }, 5 * 60e3);
    // tiene acceso lo schermo dove il browser lo permette
    navigator.wakeLock?.request('screen').then(w => { TV.wakeLock = w; }).catch(() => {});
  }
  let D;
  try { D = await db.lavagna(stato.settimana); }
  catch (e) { $app.innerHTML = `<div class="tv-testa"><a class="pulsante" href="#lavagna">✕</a></div><p class="errore">${esc(e.message)}</p>`; return; }
  const giorni = [0, 1, 2, 3, 4, 5].map(i => piu(D.lunedi, i));
  const t = oggi();
  const chiuso = g => D.chiusure.some(c => c.data_inizio <= g && c.data_fine >= g);
  const persona = Object.fromEntries(D.persone.map(p => [p.id, p]));
  const attivi = D.cantieri.map(c => ({
    c,
    blocchi: D.blocchi.filter(b => b.cantiere_id === c.id),
    eventi: D.eventi.filter(e => e.cantiere_id === c.id),
    materiali: D.materiali.filter(m => m.cantiere_id === c.id),
  })).filter(x => x.blocchi.length || x.eventi.length || x.materiali.length);
  const aggiornato = new Date(D.nonAggiornato || Date.now()).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  $app.innerHTML = `
    <div class="tv-testa">
      <button class="freccia" data-azione="tv-sett" data-n="-7" aria-label="Settimana precedente">‹</button>
      <h1>Settimana ${gm(D.lunedi)} – ${gm(D.sabato)}</h1>
      <button class="freccia" data-azione="tv-sett" data-n="7" aria-label="Settimana successiva">›</button>
      <button data-azione="tv-oggi">Oggi</button>
      <span class="spazio"></span>
      <small class="${D.nonAggiornato ? 'tv-offline' : ''}">${D.nonAggiornato ? 'Senza connessione · dati delle ' : 'Aggiornato alle '}${aggiornato}</small>
      <button data-azione="tv-schermo" title="Schermo intero">⛶</button>
      <a class="pulsante" href="#lavagna" title="Esci dalla vista grande">✕</a>
    </div>
    ${D.chiusure.map(c => {
      let r = piu(c.data_fine, 1); if (d2(r).getUTCDay() === 0) r = piu(r, 1);
      return `<div class="chiusura">⛔ <b>${esc(c.descrizione)}</b>: dal ${gm(c.data_inizio)} al ${gm(c.data_fine)} — ripresa lavori ${giorno(r).toLowerCase()} ${gm(r)}</div>`;
    }).join('')}
    <div class="tv-giorni">${giorni.map(g => `<span class="${g === t ? 'oggi' : ''} ${chiuso(g) ? 'chiuso' : ''}">${giorno(g)} ${gm(g)}</span>`).join('')}</div>
    ${attivi.length ? `<div class="tv-lavagna" style="--n:${attivi.length}">
      ${attivi.map(({ c, blocchi, eventi, materiali }) => `
        <section class="colonna" style="--c:${esc(c.colore)}">
          <header><h2>${esc(c.nome)}</h2></header>
          ${blocchi.map(b => `
            <article class="blocco">
              <div class="date">Dal ${gm(b.data_inizio)} al ${gm(b.data_fine)}</div>
              <div class="giorni">${giorni.map(g => `<span class="${b.data_inizio <= g && b.data_fine >= g ? 'pieno' : ''} ${chiuso(g) ? 'chiuso' : ''} ${g === t ? 'scelto' : ''}">${giorno(g)[0]}</span>`).join('')}</div>
              ${b.persone.length ? `<ul class="persone">${b.persone.map(pid => persona[pid]).filter(Boolean).sort((x, y) => x.nome.localeCompare(y.nome)).map(p => `<li class="${p.tipo}">${esc(p.nome)}</li>`).join('')}</ul>` : '<p class="nessuno">Nessuna persona assegnata</p>'}
              ${b.lavorazioni.length ? `<ul class="lavorazioni">${b.lavorazioni.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
              ${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}
            </article>`).join('')}
          ${eventi.length ? `<ul class="eventi">${eventi.map(e => `<li><span class="quando">${giorno(e.data)} ${gm(e.data)}</span> ${esc(e.descrizione)}${e.ditta ? ` <i>— ${esc(e.ditta)}</i>` : ''}</li>`).join('')}</ul>` : ''}
          ${materiali.length ? `<ul class="materiali">${materiali.map(m => {
            const ritardo = m.entro && m.entro < t && m.stato !== 'in_cantiere';
            return `<li class="${ritardo ? 'ritardo' : ''}"><span class="testo">📦 <span class="quando">${m.entro ? 'entro ' + gm(m.entro) : ''}</span> ${esc(m.descrizione)}</span><span class="stato ${m.stato}">${ETICHETTE.stato[m.stato]}</span></li>`;
          }).join('')}</ul>` : ''}
        </section>`).join('')}
    </div>` : '<p class="vuoto grande">Nessuna attività in programma questa settimana.</p>'}`;
}
document.addEventListener('pointerdown', () => { TV.ultimoTocco = Date.now(); }, { passive: true });
document.addEventListener('keydown', ev => {
  if (vistaCorrente() !== 'tv') return;
  TV.ultimoTocco = Date.now();
  if (ev.key === 'ArrowLeft') { stato.settimana = piu(stato.settimana, -7); vistaTV(); }
  if (ev.key === 'ArrowRight') { stato.settimana = piu(stato.settimana, 7); vistaTV(); }
});

// =====================================================================
// GESTIONE (solo admin): cantieri, persone, chiusure, utenti
// =====================================================================
async function vistaAnagrafiche() {
  const [cantieri, persone, chiusure, profili] = await Promise.all([
    db.lista('cantieri'), db.lista('persone'), db.lista('chiusure', 'data_inizio'), db.lista('profili', 'email')]);
  stato.anagrafiche = { cantieri, persone, chiusure, profili };
  const riga = (azione, r, celle, inattivo) => `<tr data-azione="${azione}" data-id="${r.id}" class="${inattivo ? 'inattivo' : ''}">${celle}</tr>`;
  const anno = s => `${gm(s)}/${s.slice(0, 4)}`;
  $app.innerHTML = `
  <div class="anagrafiche">
    <section>
      <header><h2>Cantieri</h2><button class="primario" data-azione="nuovo-cantiere">+ Cantiere</button></header>
      ${cantieri.length ? `<table><thead><tr><th></th><th>Nome</th><th>Indirizzo</th><th>Stato</th></tr></thead><tbody>
        ${cantieri.map(c => riga('cantiere', c, `<td><span class="campione" style="background:${esc(c.colore)}"></span></td><td>${esc(c.nome)}</td><td>${esc(c.indirizzo)}</td><td>${c.attivo ? 'Attivo' : 'Non attivo'}</td>`, !c.attivo)).join('')}
      </tbody></table>` : '<p class="vuoto">Nessun cantiere inserito.</p>'}
    </section>
    <section>
      <header><h2>Persone</h2><button class="primario" data-azione="nuova-persona">+ Persona</button></header>
      ${persone.length ? `<table><thead><tr><th>Nome e cognome</th><th>Tipo</th><th>Stato</th></tr></thead><tbody>
        ${persone.map(p => riga('persona', p, `<td>${esc(p.nome)}</td><td>${ETICHETTE.tipoPersona[p.tipo]}</td><td>${p.attiva ? 'Attiva' : 'Non attiva'}</td>`, !p.attiva)).join('')}
      </tbody></table>` : '<p class="vuoto">Nessuna persona inserita.</p>'}
    </section>
    <section>
      <header><h2>Chiusure aziendali</h2><button class="primario" data-azione="nuova-chiusura">+ Chiusura</button></header>
      ${chiusure.length ? `<table><thead><tr><th>Descrizione</th><th>Dal</th><th>Al</th></tr></thead><tbody>
        ${chiusure.map(c => riga('chiusura', c, `<td>${esc(c.descrizione)}</td><td>${anno(c.data_inizio)}</td><td>${anno(c.data_fine)}</td>`)).join('')}
      </tbody></table>` : '<p class="vuoto">Nessuna chiusura inserita.</p>'}
    </section>
    <section>
      <header><h2>Utenti dell'app</h2></header>
      <table><thead><tr><th>Email</th><th>Nome</th><th>Ruolo</th></tr></thead><tbody>
        ${profili.map(p => riga('profilo', p, `<td>${esc(p.email)}</td><td>${esc(p.nome)}</td><td>${ETICHETTE.ruolo[p.ruolo]}</td>`)).join('')}
      </tbody></table>
      <p class="aiuto">Per aggiungere un utente: <b>Supabase → Authentication → Users → Add user → Create new user</b>
      (email, password provvisoria, spunta <i>Auto Confirm User</i>). Compare qui <i>in attesa</i>: toccalo e assegna il ruolo.
      Al primo accesso la persona può cambiare password con il pulsante <i>Password</i> in alto.</p>
    </section>
  </div>`;
}

// =====================================================================
// MODULI (un'unica finestra riutilizzata)
// =====================================================================
const $dlg = document.getElementById('modulo');
const $form = document.getElementById('modulo-form');
let corrente = null; // { salva, elimina }

document.getElementById('modulo-annulla').onclick = () => $dlg.close();
document.getElementById('modulo-elimina').onclick = async () => {
  if (!confirm('Eliminare definitivamente?')) return;
  try { await corrente.elimina(); $dlg.close(); mostra(); } catch (e) { errore(e.message); }
};
$form.addEventListener('submit', async ev => {
  ev.preventDefault();
  const btn = $form.querySelector('[type=submit]'); btn.disabled = true;
  try { await corrente.salva(new FormData($form)); $dlg.close(); mostra(); } catch (e) { errore(e.message); }
  finally { btn.disabled = false; }
});
function errore(m) { document.getElementById('modulo-errore').textContent = m; }

function apri(titolo, html, salva, elimina) {
  if (stato.dati?.nonAggiornato) throw new Error('Senza connessione non si possono fare modifiche.');
  corrente = { salva, elimina };
  document.getElementById('modulo-titolo').textContent = titolo;
  document.getElementById('modulo-campi').innerHTML = html;
  document.getElementById('modulo-elimina').hidden = !elimina;
  errore('');
  $dlg.showModal();
  const primo = $form.querySelector('input:not([type=hidden]):not([type=checkbox]):not(:disabled), select:not(:disabled), textarea');
  if (primo && !matchMedia('(pointer: coarse)').matches) primo.focus();
}

// campi
const campo = (etichetta, input) => `<label class="campo"><span>${etichetta}</span>${input}</label>`;
const inp = (nome, valore, tipo = 'text', extra = '') => `<input type="${tipo}" name="${nome}" value="${esc(valore ?? '')}" ${extra}>`;
const sel = (nome, opzioni, valore, extra = '') => `<select name="${nome}" required ${extra}>${opzioni.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(valore) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const area = (nome, valore, righe = 3, extra = '') => `<textarea name="${nome}" rows="${righe}" ${extra}>${esc(valore ?? '')}</textarea>`;
const spunta = (nome, etichetta, attivo) => `<label class="spunta"><input type="checkbox" name="${nome}" ${attivo ? 'checked' : ''}> ${etichetta}</label>`;
const controllaDate = (dal, al) => { if (al < dal) throw new Error('La data di fine è precedente alla data di inizio.'); };

async function cantieriPerSelect(attuale) {
  const attivi = stato.dati?.cantieri || [];
  const tutti = !attuale || attivi.some(c => c.id === attuale) ? attivi : await db.lista('cantieri');
  const lista = tutti.filter(c => c.attivo || c.id === attuale);
  if (!lista.length) throw new Error('Non ci sono cantieri attivi.' + (puo.gestione() ? ' Inseriscili da Gestione.' : ''));
  return lista.map(c => [c.id, c.nome]);
}
const salvaOAggiorna = (tab, rec, corpo) => db.salva(tab, rec, corpo);
const eliminaSe = (tab, rec) => rec.id ? () => db.elimina(tab, rec.id) : null;

// --- Blocco di lavoro (admin: tutto; ufficio tecnico: solo lavorazioni e note) ---
async function moduloBlocco(b = {}) {
  const completo = puo.blocchi();
  const blocca = completo ? '' : 'disabled';
  const cantieri = await cantieriPerSelect(b.cantiere_id);
  const persone = stato.dati.persone;
  const assegnate = new Set(b.persone || []);
  const gruppi = ['interno', 'esterno', 'terzista'].map(tipo => {
    const ps = persone.filter(p => p.tipo === tipo && (completo ? (p.attiva || assegnate.has(p.id)) : assegnate.has(p.id)));
    if (!ps.length) return '';
    return `<fieldset class="gruppo" ${blocca}><legend>${ETICHETTE.tipoPersona[tipo]}</legend>
      ${ps.map(p => `<label class="chip"><input type="checkbox" name="persone" value="${p.id}" ${assegnate.has(p.id) ? 'checked' : ''}><span>${esc(p.nome)}</span></label>`).join('')}
    </fieldset>`;
  }).join('') || '<p class="vuoto">Nessuna persona.</p>';
  const inizio = b.data_inizio || stato.giorno || (stato.settimana > oggi() ? stato.settimana : oggi());
  apri(b.id ? 'Modifica blocco di lavoro' : 'Nuovo blocco di lavoro', `
    ${completo ? '' : '<p class="aiuto">Puoi modificare lavorazioni e note. Date e persone le cambia l\'amministratore.</p>'}
    ${campo('Cantiere', sel('cantiere_id', cantieri, b.cantiere_id, blocca))}
    <div class="due">
      ${campo('Dal', inp('data_inizio', inizio, 'date', 'required ' + blocca))}
      ${campo('Al', inp('data_fine', b.data_fine || inizio, 'date', 'required ' + blocca))}
    </div>
    <div class="campo"><span>Persone assegnate</span>${gruppi}</div>
    ${campo('Lavorazioni <small>(una per riga)</small>', area('lavorazioni', (b.lavorazioni || []).join('\n'), 5, 'placeholder="Tracce per elettricista\nMassetto locale caldaia"'))}
    ${campo('Note', area('note', b.note, 2))}
  `, f => {
    const lavorazioni = f.get('lavorazioni').split('\n').map(s => s.replace(/^[\s\-•·*]+/, '').trim()).filter(Boolean);
    if (!completo) return db.salvaBlocco({ id: b.id, lavorazioni, note: f.get('note') });
    controllaDate(f.get('data_inizio'), f.get('data_fine'));
    return db.salvaBlocco({
      id: b.id, cantiere_id: Number(f.get('cantiere_id')),
      data_inizio: f.get('data_inizio'), data_fine: f.get('data_fine'),
      persone: f.getAll('persone').map(Number), lavorazioni, note: f.get('note'),
    });
  }, completo ? eliminaSe('blocchi', b) : null);
}

// --- Evento ---
async function moduloEvento(e = {}) {
  const cantieri = await cantieriPerSelect(e.cantiere_id);
  apri(e.id ? 'Modifica evento' : 'Nuovo evento', `
    <div class="due">
      ${campo('Data', inp('data', e.data || stato.giorno || (stato.settimana > oggi() ? stato.settimana : oggi()), 'date', 'required'))}
      ${campo('Cantiere', sel('cantiere_id', cantieri, e.cantiere_id))}
    </div>
    ${campo('Tipo', sel('tipo', Object.entries(ETICHETTE.tipoEvento), e.tipo || 'arrivo_terzista'))}
    ${campo('Descrizione', inp('descrizione', e.descrizione, 'text', 'required placeholder="Arriva idraulico"'))}
    ${campo('Ditta / fornitore', inp('ditta', e.ditta, 'text', 'placeholder="Montatore infissi"'))}
  `, f => salvaOAggiorna('eventi', e, {
    data: f.get('data'), cantiere_id: Number(f.get('cantiere_id')), tipo: f.get('tipo'),
    descrizione: f.get('descrizione').trim(), ditta: f.get('ditta').trim(),
  }), eliminaSe('eventi', e));
}

// --- Materiale ---
async function moduloMateriale(m = {}) {
  const cantieri = await cantieriPerSelect(m.cantiere_id);
  apri(m.id ? 'Modifica materiale' : 'Nuovo materiale', `
    ${campo('Cantiere', sel('cantiere_id', cantieri, m.cantiere_id))}
    ${campo('Descrizione', inp('descrizione', m.descrizione, 'text', 'required placeholder="Materiale idraulico"'))}
    <div class="due">
      ${campo('Fornitore', inp('fornitore', m.fornitore, 'text', 'placeholder="Emmeti"'))}
      ${campo('Da portare entro', inp('entro', m.entro, 'date'))}
    </div>
    ${campo('Stato', sel('stato', Object.entries(ETICHETTE.stato), m.stato || 'da_ordinare'))}
  `, f => salvaOAggiorna('materiali', m, {
    cantiere_id: Number(f.get('cantiere_id')), descrizione: f.get('descrizione').trim(),
    fornitore: f.get('fornitore').trim(), entro: f.get('entro') || null, stato: f.get('stato'),
  }), eliminaSe('materiali', m));
}

// --- Cantiere ---
const COLORI = ['#C0392B', '#2E86C1', '#27AE60', '#D68910', '#8E44AD', '#16A085', '#D35400', '#7F8C8D'];
function moduloCantiere(c = {}) {
  const usati = new Set((stato.anagrafiche?.cantieri || []).map(x => x.colore.toUpperCase()));
  const colore = c.colore || COLORI.find(x => !usati.has(x)) || COLORI[0];
  apri(c.id ? 'Modifica cantiere' : 'Nuovo cantiere', `
    ${campo('Nome', inp('nome', c.nome, 'text', 'required placeholder="Piazza Traiana"'))}
    ${campo('Indirizzo', inp('indirizzo', c.indirizzo))}
    <div class="campo"><span>Colore</span><div class="colori">
      ${COLORI.map(x => `<label><input type="radio" name="colore" value="${x}" ${x === colore.toUpperCase() ? 'checked' : ''}><i style="background:${x}"></i></label>`).join('')}
      <label title="Altro colore"><input type="radio" name="colore" value="altro" ${COLORI.includes(colore.toUpperCase()) ? '' : 'checked'}><input type="color" name="colore_libero" value="${esc(colore)}"></label>
    </div></div>
    ${spunta('attivo', 'Cantiere attivo (compare sulla lavagna)', c.id ? c.attivo : true)}
  `, f => salvaOAggiorna('cantieri', c, {
    nome: f.get('nome').trim(), indirizzo: f.get('indirizzo').trim(),
    colore: (f.get('colore') === 'altro' ? f.get('colore_libero') : f.get('colore')).toUpperCase(),
    attivo: f.has('attivo'),
  }), eliminaSe('cantieri', c));
}

// --- Persona ---
function moduloPersona(p = {}) {
  apri(p.id ? 'Modifica persona' : 'Nuova persona', `
    ${campo('Nome e cognome', inp('nome', p.nome, 'text', 'required'))}
    ${campo('Tipo', sel('tipo', Object.entries(ETICHETTE.tipoPersona), p.tipo || 'interno'))}
    ${spunta('attiva', 'Persona attiva (assegnabile ai cantieri)', p.id ? p.attiva : true)}
  `, f => salvaOAggiorna('persone', p, { nome: f.get('nome').trim(), tipo: f.get('tipo'), attiva: f.has('attiva') }), eliminaSe('persone', p));
}

// --- Chiusura ---
function moduloChiusura(c = {}) {
  apri(c.id ? 'Modifica chiusura' : 'Nuova chiusura aziendale', `
    ${campo('Descrizione', inp('descrizione', c.descrizione, 'text', 'placeholder="Ferie natalizie"'))}
    <div class="due">
      ${campo('Dal', inp('data_inizio', c.data_inizio, 'date', 'required'))}
      ${campo('Al', inp('data_fine', c.data_fine, 'date', 'required'))}
    </div>
  `, f => {
    controllaDate(f.get('data_inizio'), f.get('data_fine'));
    return salvaOAggiorna('chiusure', c, { descrizione: f.get('descrizione').trim() || 'Chiusura aziendale', data_inizio: f.get('data_inizio'), data_fine: f.get('data_fine') });
  }, eliminaSe('chiusure', c));
}

// --- Utente dell'app (nome e ruolo) ---
function moduloProfilo(p) {
  apri('Utente', `
    <p class="aiuto">${esc(p.email)}</p>
    ${campo('Nome', inp('nome', p.nome, 'text', 'placeholder="Nome e cognome"'))}
    ${campo('Ruolo', sel('ruolo', Object.entries(ETICHETTE.ruolo), p.ruolo))}
    <p class="aiuto"><b>Amministratore</b>: tutto. <b>Ufficio tecnico</b>: eventi, materiali, lavorazioni e note; non assegna né sposta persone. <b>Sola lettura</b>: consultazione (team leader, schermo TV).</p>
  `, async f => {
    await salvaOAggiorna('profili', p, { nome: f.get('nome').trim(), ruolo: f.get('ruolo') });
    if (p.id === stato.utente.id) location.reload(); // ho cambiato il mio ruolo
  }, null);
}

// =====================================================================
// AVVIO
// =====================================================================
if (!CONFIGURATO) {
  document.body.classList.add('fuori');
  $app.innerHTML = `<div class="accesso"><h2>Configurazione mancante</h2>
    <p>Inserisci l'indirizzo e la chiave del progetto Supabase nel file <code>config.js</code> (vedi <code>docs/MESSA-ONLINE.md</code>).</p></div>`;
} else {
  sb.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') setTimeout(() => schermataNuovaPassword(false));
    if (evento === 'SIGNED_IN' && !stato.utente && !DA_EMAIL) setTimeout(entra);
  });
  if (DA_EMAIL) {
    // la sessione arriva dal link nell'email: si sceglie subito la password
    sb.auth.getSession().then(({ data: { session } }) => session ? schermataNuovaPassword(DA_EMAIL === 'invite') : schermataAccesso('Link scaduto o già usato: chiedi un nuovo invito o usa "Password dimenticata".'));
  } else {
    entra();
  }
}
