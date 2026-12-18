// Lavagna Cantieri - server
const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
app.set('trust proxy', 'loopback'); // dietro Caddy sul VPS
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), {
  // il service worker e la pagina vanno sempre riletti, così gli aggiornamenti arrivano subito
  setHeaders: (res, file) => { if (/(sw\.js|index\.html|\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

// ---------- utilità ----------
const ISO = /^\d{4}-\d{2}-\d{2}$/;
class Errore extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

function data(v, campo, obbligatoria = true) {
  if (v === undefined || v === null || v === '') {
    if (obbligatoria) throw new Errore(`Manca la data: ${campo}`);
    return null;
  }
  if (!ISO.test(v) || isNaN(Date.parse(v))) throw new Errore(`Data non valida: ${campo}`);
  return v;
}
function testo(v, campo, obbligatorio = false) {
  const s = (v ?? '').toString().trim();
  if (obbligatorio && !s) throw new Errore(`Campo obbligatorio: ${campo}`);
  return s;
}
function scelta(v, ammessi, campo) {
  if (!ammessi.includes(v)) throw new Errore(`Valore non valido: ${campo}`);
  return v;
}
function bool(v) { return v === false || v === 0 || v === '0' ? 0 : 1; }
function intervallo(inizio, fine) {
  if (fine < inizio) throw new Errore('La data di fine è precedente alla data di inizio');
}
function id(req) { const n = Number(req.params.id); if (!Number.isInteger(n)) throw new Errore('ID non valido'); return n; }

// Gestione errori anche per handler sincroni
const h = fn => (req, res) => {
  try { const r = fn(req, res); if (r !== undefined) res.json(r); }
  catch (e) {
    if (e.status) return res.status(e.status).json({ errore: e.message });
    if (String(e.message).includes('FOREIGN KEY')) return res.status(400).json({ errore: 'Riferimento non valido (cantiere o persona inesistente)' });
    console.error(e); res.status(500).json({ errore: 'Errore interno' });
  }
};

// CRUD generico per tabelle semplici
function crud(tabella, valida, ordine) {
  const r = express.Router();
  r.get('/', h(() => db.prepare(`SELECT * FROM ${tabella} ORDER BY ${ordine}`).all()));
  r.post('/', h(req => {
    const v = valida(req.body);
    const campi = Object.keys(v);
    const info = db.prepare(`INSERT INTO ${tabella} (${campi.join(',')}) VALUES (${campi.map(() => '?').join(',')})`)
      .run(...campi.map(c => v[c]));
    return db.prepare(`SELECT * FROM ${tabella} WHERE id = ?`).get(info.lastInsertRowid);
  }));
  r.put('/:id', h(req => {
    const v = valida(req.body);
    const campi = Object.keys(v);
    const info = db.prepare(`UPDATE ${tabella} SET ${campi.map(c => `${c} = ?`).join(',')} WHERE id = ?`)
      .run(...campi.map(c => v[c]), id(req));
    if (!info.changes) throw new Errore('Non trovato', 404);
    return db.prepare(`SELECT * FROM ${tabella} WHERE id = ?`).get(id(req));
  }));
  r.delete('/:id', h(req => { db.prepare(`DELETE FROM ${tabella} WHERE id = ?`).run(id(req)); return { ok: true }; }));
  return r;
}

const TIPI_PERSONA = ['interno', 'esterno', 'terzista'];
const TIPI_EVENTO = ['arrivo_terzista', 'consegna_materiale', 'sopralluogo', 'altro'];
const STATI_MATERIALE = ['da_ordinare', 'ordinato', 'in_cantiere'];

app.use('/api/cantieri', crud('cantieri', b => {
  const colore = testo(b.colore) || '#8C7B6B';
  if (!/^#[0-9a-fA-F]{6}$/.test(colore)) throw new Errore('Colore non valido');
  return { nome: testo(b.nome, 'nome', true), colore, indirizzo: testo(b.indirizzo), attivo: bool(b.attivo) };
}, 'attivo DESC, nome COLLATE NOCASE'));

app.use('/api/persone', crud('persone', b => ({
  nome: testo(b.nome, 'nome e cognome', true),
  tipo: scelta(b.tipo || 'interno', TIPI_PERSONA, 'tipo'),
  attiva: bool(b.attiva),
}), 'attiva DESC, nome COLLATE NOCASE'));

app.use('/api/eventi', crud('eventi', b => ({
  data: data(b.data, 'data'),
  cantiere_id: Number(b.cantiere_id),
  tipo: scelta(b.tipo || 'altro', TIPI_EVENTO, 'tipo'),
  descrizione: testo(b.descrizione, 'descrizione', true),
  ditta: testo(b.ditta),
}), 'data'));

app.use('/api/materiali', crud('materiali', b => ({
  cantiere_id: Number(b.cantiere_id),
  descrizione: testo(b.descrizione, 'descrizione', true),
  fornitore: testo(b.fornitore),
  entro: data(b.entro, 'da portare entro', false),
  stato: scelta(b.stato || 'da_ordinare', STATI_MATERIALE, 'stato'),
}), 'entro'));

app.use('/api/chiusure', crud('chiusure', b => {
  const v = { descrizione: testo(b.descrizione) || 'Chiusura aziendale', data_inizio: data(b.data_inizio, 'dal'), data_fine: data(b.data_fine, 'al') };
  intervallo(v.data_inizio, v.data_fine);
  return v;
}, 'data_inizio'));

// ---------- blocchi di lavoro ----------
function leggiBlocco(bid) {
  const b = db.prepare('SELECT * FROM blocchi WHERE id = ?').get(bid);
  if (!b) return null;
  b.lavorazioni = JSON.parse(b.lavorazioni);
  b.persone = db.prepare('SELECT persona_id FROM blocco_persone WHERE blocco_id = ?').all(bid).map(r => r.persona_id);
  return b;
}
function validaBlocco(b) {
  const v = {
    cantiere_id: Number(b.cantiere_id),
    data_inizio: data(b.data_inizio, 'dal'),
    data_fine: data(b.data_fine, 'al'),
    lavorazioni: JSON.stringify((Array.isArray(b.lavorazioni) ? b.lavorazioni : []).map(s => testo(s)).filter(Boolean)),
    note: testo(b.note),
  };
  intervallo(v.data_inizio, v.data_fine);
  const persone = [...new Set((Array.isArray(b.persone) ? b.persone : []).map(Number).filter(Number.isInteger))];
  return { v, persone };
}
function salvaPersone(bid, persone) {
  db.prepare('DELETE FROM blocco_persone WHERE blocco_id = ?').run(bid);
  const ins = db.prepare('INSERT INTO blocco_persone (blocco_id, persona_id) VALUES (?, ?)');
  for (const p of persone) ins.run(bid, p);
}
function transazione(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

app.post('/api/blocchi', h(req => {
  const { v, persone } = validaBlocco(req.body);
  return transazione(() => {
    const info = db.prepare('INSERT INTO blocchi (cantiere_id, data_inizio, data_fine, lavorazioni, note) VALUES (?,?,?,?,?)')
      .run(v.cantiere_id, v.data_inizio, v.data_fine, v.lavorazioni, v.note);
    salvaPersone(info.lastInsertRowid, persone);
    return leggiBlocco(info.lastInsertRowid);
  });
}));
app.put('/api/blocchi/:id', h(req => {
  const bid = id(req);
  const { v, persone } = validaBlocco(req.body);
  return transazione(() => {
    const info = db.prepare('UPDATE blocchi SET cantiere_id=?, data_inizio=?, data_fine=?, lavorazioni=?, note=? WHERE id=?')
      .run(v.cantiere_id, v.data_inizio, v.data_fine, v.lavorazioni, v.note, bid);
    if (!info.changes) throw new Errore('Non trovato', 404);
    salvaPersone(bid, persone);
    return leggiBlocco(bid);
  });
}));
app.delete('/api/blocchi/:id', h(req => { db.prepare('DELETE FROM blocchi WHERE id = ?').run(id(req)); return { ok: true }; }));

// ---------- vista Lavagna: tutto ciò che serve per una settimana ----------
function lunediDi(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  const g = (d.getUTCDay() + 6) % 7; // 0 = lunedì
  d.setUTCDate(d.getUTCDate() - g);
  return d.toISOString().slice(0, 10);
}
function piuGiorni(iso, n) {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}

app.get('/api/lavagna', h(req => {
  const lun = lunediDi(data(req.query.settimana, 'settimana'));
  const sab = piuGiorni(lun, 5);

  const cantieri = db.prepare('SELECT * FROM cantieri WHERE attivo = 1 ORDER BY nome COLLATE NOCASE').all();
  const persone = db.prepare('SELECT * FROM persone ORDER BY nome COLLATE NOCASE').all();
  const blocchi = db.prepare('SELECT id FROM blocchi WHERE data_inizio <= ? AND data_fine >= ? ORDER BY data_inizio, id')
    .all(sab, lun).map(r => leggiBlocco(r.id));
  const eventi = db.prepare('SELECT * FROM eventi WHERE data BETWEEN ? AND ? ORDER BY data, id').all(lun, sab);
  // materiali con scadenza nella settimana + quelli in ritardo non ancora in cantiere
  const materiali = db.prepare(`SELECT * FROM materiali
    WHERE (entro BETWEEN ? AND ?) OR (entro < ? AND stato <> 'in_cantiere') OR (entro IS NULL AND stato <> 'in_cantiere')
    ORDER BY entro IS NULL, entro, id`).all(lun, sab, lun);
  const chiusure = db.prepare('SELECT * FROM chiusure WHERE data_inizio <= ? AND data_fine >= ? ORDER BY data_inizio').all(sab, lun);

  return { lunedi: lun, sabato: sab, cantieri, persone, blocchi, eventi, materiali, chiusure };
}));

app.use('/api', (req, res) => res.status(404).json({ errore: 'Non trovato' }));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // sul VPS: 127.0.0.1, raggiungibile solo tramite Caddy (HTTPS)
app.listen(PORT, HOST, () => console.log(`Lavagna Cantieri su http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
