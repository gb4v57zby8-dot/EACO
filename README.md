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

Requisiti, decisioni e fasi: vedi [docs/PROGETTO.md](docs/PROGETTO.md).
