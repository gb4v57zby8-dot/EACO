# EACO — Lavagna Cantieri

Leggi **docs/PROGETTO.md** prima di lavorare: contiene i requisiti completi, le decisioni prese e le fasi.

Regole del progetto:
- Tutto in **italiano** (interfaccia, messaggi, commenti nel codice). Date GG/MM, settimana da lunedì.
- **Semplicità prima di tutto**: non aggiungere funzioni oltre quelle in docs/PROGETTO.md (vedi "Fuori perimetro").
- Pensata **prima per il telefono** (PWA installabile), poi PC e TV.
- Colori: principale #5C4F45, accento #8C7B6B, sfondo chiaro.
- Stack: Node.js ≥ 22.13 con `node:sqlite`, Express, frontend JavaScript senza framework in `public/`.
- Nessun dato precaricato: cantieri e persone li inserisce l'utente.
- Aggiorna la tabella "Decisioni prese" e le fasi in docs/PROGETTO.md quando si decide qualcosa di nuovo.
