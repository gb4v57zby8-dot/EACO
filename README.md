# Lavagna Cantieri

Web app interna per pianificare ogni settimana chi va in quale cantiere e cosa fa.

## Avvio

Richiede Node.js 22.13 o successivo (usa il database SQLite integrato in Node).

```
npm install
npm start
```

Poi apri http://localhost:3000. I dati sono salvati in `data/lavagna.db`
(percorso modificabile con la variabile `DB_PATH`, porta con `PORT`).

Al primo avvio l'app è vuota: inserisci cantieri e persone da **Cantieri e persone**.

## Stato

- [x] Fase 1 — modello dati, vista Lavagna, moduli di inserimento (blocchi, eventi, materiali, cantieri, persone, chiusure)
- [ ] Fase 2 — Calendario persone, modalità TV, copia settimana, trascinamento blocchi
- [ ] Fase 3 — Login e permessi, stampa A3, esportazione CSV
