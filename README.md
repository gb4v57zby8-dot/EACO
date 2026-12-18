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

Al primo avvio l'app è vuota: inserisci cantieri e persone da **Gestione**.

## Installazione sul telefono

L'app si installa come una normale app (senza App Store / Play Store):
- **iPhone (Safari)**: apri l'indirizzo → tasto Condividi → *Aggiungi alla schermata Home*.
- **Android (Chrome)**: apri l'indirizzo → menu ⋮ → *Installa app* / *Aggiungi a schermata Home*.

Per l'installazione il server deve essere raggiungibile in **HTTPS** (es. dietro un dominio con certificato);
in locale (`localhost`) funziona anche senza.

Requisiti, decisioni e fasi: vedi [docs/PROGETTO.md](docs/PROGETTO.md).
