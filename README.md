# Lavagna Cantieri

Web app interna (installabile sul telefono) per pianificare ogni settimana chi va in quale cantiere e cosa fa.

- **App:** statica, cartella `public/` (JavaScript senza framework). Pubblicata con GitHub Pages.
- **Dati, login e permessi:** Supabase — schema in `supabase/schema.sql`.
- **Messa online passo passo:** [docs/MESSA-ONLINE.md](docs/MESSA-ONLINE.md)
- **Requisiti, decisioni e fasi:** [docs/PROGETTO.md](docs/PROGETTO.md)

## Prova in locale

```
npm start          # http://localhost:8080
```
Serve un progetto Supabase configurato in `public/config.js`.
