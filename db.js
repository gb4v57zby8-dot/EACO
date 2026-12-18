// Modello dati di Lavagna Cantieri (SQLite integrato in Node).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'lavagna.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS cantieri (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  colore    TEXT NOT NULL DEFAULT '#8C7B6B',
  indirizzo TEXT NOT NULL DEFAULT '',
  attivo    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS persone (
  id     INTEGER PRIMARY KEY,
  nome   TEXT NOT NULL,
  tipo   TEXT NOT NULL DEFAULT 'interno' CHECK (tipo IN ('interno','esterno','terzista')),
  attiva INTEGER NOT NULL DEFAULT 1
);

-- Blocco di lavoro = una colonna della lavagna
CREATE TABLE IF NOT EXISTS blocchi (
  id          INTEGER PRIMARY KEY,
  cantiere_id INTEGER NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE,
  data_inizio TEXT NOT NULL,          -- AAAA-MM-GG
  data_fine   TEXT NOT NULL,
  lavorazioni TEXT NOT NULL DEFAULT '[]', -- elenco JSON di righe libere
  note        TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS blocco_persone (
  blocco_id  INTEGER NOT NULL REFERENCES blocchi(id) ON DELETE CASCADE,
  persona_id INTEGER NOT NULL REFERENCES persone(id) ON DELETE CASCADE,
  PRIMARY KEY (blocco_id, persona_id)
);

CREATE TABLE IF NOT EXISTS eventi (
  id          INTEGER PRIMARY KEY,
  data        TEXT NOT NULL,
  cantiere_id INTEGER NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE,
  tipo        TEXT NOT NULL DEFAULT 'altro'
              CHECK (tipo IN ('arrivo_terzista','consegna_materiale','sopralluogo','altro')),
  descrizione TEXT NOT NULL DEFAULT '',
  ditta       TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS materiali (
  id          INTEGER PRIMARY KEY,
  cantiere_id INTEGER NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE,
  descrizione TEXT NOT NULL,
  fornitore   TEXT NOT NULL DEFAULT '',
  entro       TEXT,                    -- da portare entro (AAAA-MM-GG)
  stato       TEXT NOT NULL DEFAULT 'da_ordinare'
              CHECK (stato IN ('da_ordinare','ordinato','in_cantiere'))
);

CREATE TABLE IF NOT EXISTS chiusure (
  id          INTEGER PRIMARY KEY,
  descrizione TEXT NOT NULL DEFAULT 'Chiusura aziendale',
  data_inizio TEXT NOT NULL,
  data_fine   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blocchi_date ON blocchi(data_inizio, data_fine);
CREATE INDEX IF NOT EXISTS idx_eventi_data ON eventi(data);
`);

module.exports = db;
