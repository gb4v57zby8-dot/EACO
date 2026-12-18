// Lavagna Cantieri - interfaccia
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
};

// ---------- API ----------
async function api(metodo, url, corpo) {
  let r;
  try { r = await fetch(url, { method: metodo, headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined }); }
  catch { throw new Error(metodo === 'GET' ? 'Nessuna connessione e nessuna copia salvata di questa settimana.' : 'Nessuna connessione: modifica non salvata. Riprova quando c\'è segnale.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.errore || 'Errore di comunicazione');
  return j;
}

// ---------- stato ----------
// giorno: filtro su un singolo giorno (null = tutta la settimana); scheda: cantiere visibile su telefono
const stato = { settimana: lunedi(oggi()), giorno: null, scheda: 0, dati: null, anagrafiche: null };
const $app = document.getElementById('app');
const TELEFONO = matchMedia('(max-width: 899px)').matches;
if (TELEFONO) stato.giorno = oggi(); // dal telefono si parte da "oggi"

// pulsante "+" fisso in basso (telefono)
const $scelta = document.getElementById('scelta');
document.getElementById('fab').onclick = () => $scelta.showModal();
$scelta.addEventListener('close', () => {
  const v = $scelta.returnValue; $scelta.returnValue = '';
  const cantiere = stato.dati?.cantieri[stato.scheda]?.id;
  const fn = { blocco: moduloBlocco, evento: moduloEvento, materiale: moduloMateriale }[v];
  if (fn) fn({ cantiere_id: cantiere }).catch(e => alert(e.message));
});

// ---------- routing ----------
function vistaCorrente() { return (location.hash.replace('#', '') || 'lavagna'); }
window.addEventListener('hashchange', mostra);
function mostra() {
  const v = vistaCorrente();
  document.getElementById('fab').hidden = v !== 'lavagna';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('attivo', a.dataset.vista === v));
  if (v === 'anagrafiche') return vistaAnagrafiche();
  return vistaLavagna();
}

// =====================================================================
// LAVAGNA
// =====================================================================
async function vistaLavagna() {
  try { stato.dati = await api('GET', `/api/lavagna?settimana=${stato.settimana}`); }
  catch (e) { $app.innerHTML = `<p class="errore">${esc(e.message)}</p>`; return; }
  const D = stato.dati;
  const giorni = [0, 1, 2, 3, 4, 5].map(i => piu(D.lunedi, i));
  const chiuso = g => D.chiusure.some(c => c.data_inizio <= g && c.data_fine >= g);
  const persona = Object.fromEntries(D.persone.map(p => [p.id, p]));
  const t = oggi();
  const G = giorni.includes(stato.giorno) ? stato.giorno : null; // filtro giorno (null = tutta la settimana)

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
        <button class="piu" title="Nuovo blocco" aria-label="Nuovo blocco ${esc(c.nome)}" data-azione="nuovo-blocco" data-cantiere="${c.id}">+</button>
      </header>
      ${c.indirizzo ? `<a class="indirizzo" href="https://maps.google.com/?q=${encodeURIComponent(c.indirizzo)}" target="_blank" rel="noopener">📍 ${esc(c.indirizzo)}</a>` : ''}
      ${blocchi.length ? '' : `<p class="vuoto">Nessun blocco ${G ? 'in questo giorno' : 'questa settimana'}</p>`}
      ${blocchi.map(b => `
        <article class="blocco" data-azione="blocco" data-id="${b.id}">
          <div class="date">Dal ${gm(b.data_inizio)} al ${gm(b.data_fine)}</div>
          <div class="giorni">${giorni.map(g => `<span class="${b.data_inizio <= g && b.data_fine >= g ? 'pieno' : ''} ${chiuso(g) ? 'chiuso' : ''} ${g === G ? 'scelto' : ''}" title="${giorno(g)} ${gm(g)}">${giorno(g)[0]}</span>`).join('')}</div>
          ${b.persone.length ? `<ul class="persone">${b.persone.map(pid => persona[pid]).filter(Boolean).map(p => `<li class="${p.tipo}">${esc(p.nome)}</li>`).join('')}</ul>` : '<p class="nessuno">Nessuna persona assegnata</p>'}
          ${b.lavorazioni.length ? `<ul class="lavorazioni">${b.lavorazioni.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
          ${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}
        </article>`).join('')}
      ${eventi.length ? `<h3>Eventi</h3><ul class="eventi">${eventi.map(e => `
        <li data-azione="evento" data-id="${e.id}"><span class="quando">${giorno(e.data)} ${gm(e.data)}</span>
          <span class="etichetta ${e.tipo}">${ETICHETTE.tipoEvento[e.tipo]}</span>
          ${esc(e.descrizione)}${e.ditta ? ` <i>— ${esc(e.ditta)}</i>` : ''}</li>`).join('')}</ul>` : ''}
      ${materiali.length ? `<h3>Materiali</h3><ul class="materiali">${materiali.map(m => {
        const ritardo = m.entro && m.entro < t && m.stato !== 'in_cantiere';
        return `<li class="${ritardo ? 'ritardo' : ''}" data-azione="materiale" data-id="${m.id}">
          <span class="testo"><span class="quando">${m.entro ? 'entro ' + gm(m.entro) : 'senza data'}</span>
          ${esc(m.descrizione)}${m.fornitore ? ` <i>(${esc(m.fornitore)})</i>` : ''}</span>
          <button class="stato ${m.stato}" data-azione="cambia-stato" data-id="${m.id}" title="Tocca per cambiare stato">${ETICHETTE.stato[m.stato]}</button>
        </li>`; }).join('')}</ul>` : ''}
    </section>`;
  }).join('');

  $app.innerHTML = `
    <div class="comandi">
      <div class="settimana">
        <button class="freccia" data-azione="sett" data-n="-7" aria-label="Settimana precedente">‹</button>
        <strong>${gm(D.lunedi)} – ${gm(D.sabato)}</strong>
        <button class="freccia" data-azione="sett" data-n="7" aria-label="Settimana successiva">›</button>
        <button data-azione="oggi">Oggi</button>
      </div>
      <div class="nuovi solo-desktop">
        <button class="primario" data-azione="nuovo-blocco">+ Blocco</button>
        <button data-azione="nuovo-evento">+ Evento</button>
        <button data-azione="nuovo-materiale">+ Materiale</button>
      </div>
    </div>
    ${banner}
    <div class="striscia" role="tablist" aria-label="Giorno">
      <button class="${G ? '' : 'scelto'}" data-azione="giorno" data-g="">Settimana</button>
      ${giorni.map(g => `<button class="${chiuso(g) ? 'chiuso' : ''} ${g === t ? 'oggi' : ''} ${g === G ? 'scelto' : ''}" data-azione="giorno" data-g="${g}"><small>${giorno(g)}</small> ${gm(g)}</button>`).join('')}
    </div>
    ${D.cantieri.length ? `
      <nav class="schede" aria-label="Cantieri">${D.cantieri.map((c, i) => `<button style="--c:${esc(c.colore)}" data-azione="scheda" data-i="${i}">${esc(c.nome)}</button>`).join('')}</nav>
      <div class="lavagna">${colonne}</div>`
      : `<p class="vuoto grande">Nessun cantiere attivo. <a href="#anagrafiche">Inserisci i cantieri</a> per iniziare.</p>`}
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
      case 'giorno': stato.giorno = el.dataset.g || null; return vistaLavagna();
      case 'scheda': { const lav = $app.querySelector('.lavagna'); lav.scrollTo({ left: Number(el.dataset.i) * lav.clientWidth, behavior: 'smooth' }); return; }
      case 'nuovo-blocco': return moduloBlocco({ cantiere_id: Number(el.dataset.cantiere) || undefined });
      case 'blocco': return moduloBlocco(D.blocchi.find(b => b.id === idn));
      case 'nuovo-evento': return moduloEvento({});
      case 'evento': return moduloEvento(D.eventi.find(e => e.id === idn));
      case 'nuovo-materiale': return moduloMateriale({});
      case 'materiale': return moduloMateriale(D.materiali.find(m => m.id === idn));
      case 'cambia-stato': {
        ev.stopPropagation();
        const m = D.materiali.find(x => x.id === idn);
        const ordine = ['da_ordinare', 'ordinato', 'in_cantiere'];
        await api('PUT', `/api/materiali/${m.id}`, { ...m, stato: ordine[(ordine.indexOf(m.stato) + 1) % 3] });
        return vistaLavagna();
      }
      // anagrafiche
      case 'nuovo-cantiere': return moduloCantiere({});
      case 'cantiere': return moduloCantiere(stato.anagrafiche.cantieri.find(x => x.id === idn));
      case 'nuova-persona': return moduloPersona({});
      case 'persona': return moduloPersona(stato.anagrafiche.persone.find(x => x.id === idn));
      case 'nuova-chiusura': return moduloChiusura({});
      case 'chiusura': return moduloChiusura(stato.anagrafiche.chiusure.find(x => x.id === idn));
    }
  } catch (e) { alert(e.message); }
});

// =====================================================================
// ANAGRAFICHE: cantieri, persone, chiusure
// =====================================================================
async function vistaAnagrafiche() {
  const [cantieri, persone, chiusure] = await Promise.all(['cantieri', 'persone', 'chiusure'].map(t => api('GET', '/api/' + t)));
  stato.anagrafiche = { cantieri, persone, chiusure };
  const riga = (azione, r, celle, inattivo) => `<tr data-azione="${azione}" data-id="${r.id}" class="${inattivo ? 'inattivo' : ''}">${celle}</tr>`;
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
        ${chiusure.map(c => riga('chiusura', c, `<td>${esc(c.descrizione)}</td><td>${gm(c.data_inizio)}/${c.data_inizio.slice(0, 4)}</td><td>${gm(c.data_fine)}/${c.data_fine.slice(0, 4)}</td>`)).join('')}
      </tbody></table>` : '<p class="vuoto">Nessuna chiusura inserita.</p>'}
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
  try { await corrente.salva(new FormData($form)); $dlg.close(); mostra(); } catch (e) { errore(e.message); }
});
function errore(m) { document.getElementById('modulo-errore').textContent = m; }

function apri(titolo, html, salva, elimina) {
  corrente = { salva, elimina };
  document.getElementById('modulo-titolo').textContent = titolo;
  document.getElementById('modulo-campi').innerHTML = html;
  document.getElementById('modulo-elimina').hidden = !elimina;
  errore('');
  $dlg.showModal();
  const primo = $form.querySelector('input:not([type=hidden]):not([type=checkbox]), select, textarea');
  if (primo && !matchMedia('(pointer: coarse)').matches) primo.focus();
}

// campi
const campo = (etichetta, input) => `<label class="campo"><span>${etichetta}</span>${input}</label>`;
const inp = (nome, valore, tipo = 'text', extra = '') => `<input type="${tipo}" name="${nome}" value="${esc(valore ?? '')}" ${extra}>`;
const sel = (nome, opzioni, valore) => `<select name="${nome}" required>${opzioni.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(valore) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const area = (nome, valore, righe = 3, extra = '') => `<textarea name="${nome}" rows="${righe}" ${extra}>${esc(valore ?? '')}</textarea>`;
const spunta = (nome, etichetta, attivo) => `<label class="spunta"><input type="checkbox" name="${nome}" ${attivo ? 'checked' : ''}> ${etichetta}</label>`;

async function cantieriPerSelect(attuale) {
  const tutti = stato.dati?.cantieri && !attuale ? stato.dati.cantieri : await api('GET', '/api/cantieri');
  const lista = tutti.filter(c => c.attivo || c.id === attuale);
  if (!lista.length) throw new Error('Inserisci prima almeno un cantiere attivo (Gestione).');
  return lista.map(c => [c.id, c.nome]);
}
const salvaOAggiorna = (tab, rec, corpo) => rec.id ? api('PUT', `/api/${tab}/${rec.id}`, corpo) : api('POST', `/api/${tab}`, corpo);
const eliminaSe = (tab, rec) => rec.id ? () => api('DELETE', `/api/${tab}/${rec.id}`) : null;

// --- Blocco di lavoro ---
async function moduloBlocco(b = {}) {
  const cantieri = await cantieriPerSelect(b.cantiere_id);
  const persone = await api('GET', '/api/persone');
  const assegnate = new Set(b.persone || []);
  const gruppi = ['interno', 'esterno', 'terzista'].map(tipo => {
    const ps = persone.filter(p => p.tipo === tipo && (p.attiva || assegnate.has(p.id)));
    if (!ps.length) return '';
    return `<fieldset class="gruppo"><legend>${ETICHETTE.tipoPersona[tipo]}</legend>
      ${ps.map(p => `<label class="chip"><input type="checkbox" name="persone" value="${p.id}" ${assegnate.has(p.id) ? 'checked' : ''}><span>${esc(p.nome)}</span></label>`).join('')}
    </fieldset>`;
  }).join('') || '<p class="vuoto">Nessuna persona inserita.</p>';
  const inizio = b.data_inizio || stato.giorno || (stato.settimana > oggi() ? stato.settimana : oggi());
  apri(b.id ? 'Modifica blocco di lavoro' : 'Nuovo blocco di lavoro', `
    ${campo('Cantiere', sel('cantiere_id', cantieri, b.cantiere_id))}
    <div class="due">
      ${campo('Dal', inp('data_inizio', inizio, 'date', 'required'))}
      ${campo('Al', inp('data_fine', b.data_fine || inizio, 'date', 'required'))}
    </div>
    <div class="campo"><span>Persone assegnate</span>${gruppi}</div>
    ${campo('Lavorazioni <small>(una per riga)</small>', area('lavorazioni', (b.lavorazioni || []).join('\n'), 5, 'placeholder="Tracce per elettricista\nMassetto locale caldaia"'))}
    ${campo('Note', area('note', b.note, 2))}
  `, f => salvaOAggiorna('blocchi', b, {
    cantiere_id: f.get('cantiere_id'),
    data_inizio: f.get('data_inizio'), data_fine: f.get('data_fine'),
    persone: f.getAll('persone').map(Number),
    lavorazioni: f.get('lavorazioni').split('\n').map(s => s.replace(/^[\s\-•·*]+/, '').trim()).filter(Boolean),
    note: f.get('note'),
  }), eliminaSe('blocchi', b));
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
  `, f => salvaOAggiorna('eventi', e, Object.fromEntries(f)), eliminaSe('eventi', e));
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
  `, f => salvaOAggiorna('materiali', m, Object.fromEntries(f)), eliminaSe('materiali', m));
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
    nome: f.get('nome'), indirizzo: f.get('indirizzo'),
    colore: f.get('colore') === 'altro' ? f.get('colore_libero') : f.get('colore'),
    attivo: f.has('attivo'),
  }), eliminaSe('cantieri', c));
}

// --- Persona ---
function moduloPersona(p = {}) {
  apri(p.id ? 'Modifica persona' : 'Nuova persona', `
    ${campo('Nome e cognome', inp('nome', p.nome, 'text', 'required'))}
    ${campo('Tipo', sel('tipo', Object.entries(ETICHETTE.tipoPersona), p.tipo || 'interno'))}
    ${spunta('attiva', 'Persona attiva (assegnabile ai cantieri)', p.id ? p.attiva : true)}
  `, f => salvaOAggiorna('persone', p, { nome: f.get('nome'), tipo: f.get('tipo'), attiva: f.has('attiva') }), eliminaSe('persone', p));
}

// --- Chiusura ---
function moduloChiusura(c = {}) {
  apri(c.id ? 'Modifica chiusura' : 'Nuova chiusura aziendale', `
    ${campo('Descrizione', inp('descrizione', c.descrizione, 'text', 'placeholder="Ferie natalizie"'))}
    <div class="due">
      ${campo('Dal', inp('data_inizio', c.data_inizio, 'date', 'required'))}
      ${campo('Al', inp('data_fine', c.data_fine, 'date', 'required'))}
    </div>
  `, f => salvaOAggiorna('chiusure', c, Object.fromEntries(f)), eliminaSe('chiusure', c));
}

mostra();
