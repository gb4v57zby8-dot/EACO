# EACO — Lavagna Cantieri

Leggi **docs/PROGETTO.md** prima di lavorare: contiene i requisiti completi, le decisioni prese e le fasi.

Regole del progetto:
- Tutto in **italiano** (interfaccia, messaggi, commenti nel codice). Date GG/MM, settimana da lunedì.
- **Semplicità prima di tutto**: non aggiungere funzioni oltre quelle in docs/PROGETTO.md (vedi "Fuori perimetro").
- Pensata **prima per il telefono** (PWA installabile), poi PC e TV.
- Colori: principale #5C4F45, accento #8C7B6B, sfondo chiaro.
- Stack: app statica in `public/` (JavaScript senza framework, nessuna compilazione) + **Supabase** (Postgres, login, permessi).
  Schema e permessi in `supabase/schema.sql` (rieseguibile). I permessi vanno sempre applicati **nel database** (RLS), non solo nell'interfaccia.
- Pubblicazione: GitHub Pages da `main` (`.github/workflows/pubblica.yml`), indirizzo lavagna.eacosrl.com. Prova locale: `npm start`.
- Nessun dato precaricato: cantieri e persone li inserisce l'utente.
- Aggiorna la tabella "Decisioni prese" e le fasi in docs/PROGETTO.md quando si decide qualcosa di nuovo.
