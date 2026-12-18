# Messa online — Supabase + GitHub Pages (costo zero)

**Stato attuale (18/12/2026): online su https://gb4v57zby8-dot.github.io/EACO/** — passi 1–7 completati,
dominio IONOS (passo 8) rimandato: con 3 utenti non serve.

Obiettivo finale possibile: l'app all'indirizzo **https://lavagna.eacosrl.com**, installabile sui telefoni.
Il sito aziendale su `eacosrl.com` e le email **non vengono toccati**.

| Pezzo | Servizio | Costo |
|---|---|---|
| Database, login e permessi | **Supabase** (piano Free, server in UE) | 0 € |
| Pagine dell'app (HTTPS incluso) | **GitHub Pages** (dal repository EACO) | 0 € |
| Indirizzo `lavagna.eacosrl.com` | Un record DNS su **IONOS** | 0 € |

Tempo: circa 30 minuti. Le parti segnate **(Claude)** le faccio io.

---

## 1. Crea il progetto Supabase (tu)

1. Vai su **supabase.com** → *Start your project* → registrati (va bene anche "Continue with GitHub").
2. **New project**:
   - *Name:* `lavagna-cantieri`
   - *Database password:* generane una robusta e salvala nel gestore di password (serve solo per emergenze).
   - *Region:* **Central EU (Frankfurt)** — dati nell'Unione Europea.
   - *Plan:* Free.
3. Attendi un paio di minuti che il progetto sia pronto.

## 2. Crea il database (tu, 1 minuto)

1. Menu a sinistra → **SQL Editor** → *New query*.
2. Apri il file [`supabase/schema.sql`](../supabase/schema.sql) del repository, copia **tutto** e incollalo.
3. Premi **Run**. Deve comparire *Success. No rows returned*.

## 3. Chiudi le registrazioni libere (tu — importante)

**Authentication** → **Sign In / Providers** (o *Providers* → *Email*):
- disattiva **Allow new users to sign up**;
- lascia attivo il login con email e password.

Così solo l'amministratore crea gli account. (Anche se restasse aperto, chi si registra da solo
rimane *in attesa* e non vede nulla: è una seconda protezione, non la prima.)

## 4. Crea il tuo utente amministratore (tu)

**Authentication** → **Users** → **Add user** → **Create new user**:
- la tua email aziendale e una password robusta;
- spunta **Auto Confirm User**.

Il **primo utente creato diventa automaticamente amministratore**.

## 5. Indirizzo del sito per i link (tu)

**Authentication** → **URL Configuration**:
- *Site URL:* `https://lavagna.eacosrl.com`
- *Redirect URLs:* aggiungi `https://lavagna.eacosrl.com/**`

## 6. Mandami i due dati di collegamento (tu → Claude)

**Project Settings** → **API** (o *Data API* / *API Keys*). Copia:
- **Project URL** (es. `https://abcdefghijklmno.supabase.co`)
- la chiave **anon / public** (o *publishable*).

Questi due dati sono **pubblici per natura** (finiscono comunque nel browser di chi usa l'app;
i dati sono protetti dai permessi del database): puoi incollarli in chat.

⚠️ **Non** inviare mai la chiave **service_role / secret** né la password del database.

## 7. Pubblicazione (Claude)

Con il tuo via libera:
- inserisco i due dati in `public/config.js`;
- unisco il lavoro sul ramo `main`;
- attivo **GitHub Pages** sul repository con il dominio `lavagna.eacosrl.com`.
Da quel momento ogni aggiornamento su `main` va online da solo in un paio di minuti.

## 8. Record DNS su IONOS (tu, 2 minuti)

Pannello IONOS → **Domini & SSL** → **eacosrl.com** → **DNS** → **Aggiungi record** → tipo **CNAME**:
- **Nome host:** `lavagna`
- **Punta a:** `gb4v57zby8-dot.github.io`
- **TTL:** predefinito

⚠️ **Non modificare** i record già presenti (`@`, `www`, `MX`…): reggono sito ed email.
Il certificato HTTPS viene emesso da GitHub automaticamente (da pochi minuti a qualche ora).

## 9. Primo accesso e utenti

1. Apri `https://lavagna.eacosrl.com`, accedi con l'utente del passo 4.
2. **Gestione**: inserisci cantieri, persone ed eventuali chiusure.
3. Per ogni collega: Supabase → **Authentication → Users → Add user → Create new user**
   (email, password provvisoria, *Auto Confirm User*). Poi nell'app → **Gestione → Utenti** →
   tocca la persona e assegna il ruolo:
   - **Amministratore** — tutto;
   - **Ufficio tecnico** — eventi, materiali, lavorazioni e note; non assegna né sposta persone;
   - **Sola lettura** — team leader e schermo TV.
4. Ognuno può cambiare la password dal pulsante **Password** in alto.

### Installazione sui telefoni
- **iPhone (Safari):** apri l'indirizzo → **Condividi** → **Aggiungi alla schermata Home**.
- **Android (Chrome):** apri l'indirizzo → menu **⋮** → **Installa app**.

---

## Da sapere sul piano gratuito

- **Sospensione per inattività:** Supabase mette in pausa i progetti gratuiti dopo circa una settimana
  senza utilizzo. Con l'uso quotidiano (e lo schermo TV che si aggiorna da solo) non succede;
  se capitasse, si riattiva con un clic dal pannello Supabase.
- **Email automatiche** (inviti, "password dimenticata"): il servizio email incluso in Supabase invia
  solo a pochi indirizzi e con limiti stretti. Per questo gli utenti si creano con password provvisoria.
  Se in futuro servono le email automatiche, si collega la casella IONOS (`smtp.ionos.it`) in
  *Authentication → Emails → SMTP Settings*.
- **Backup:** il piano gratuito non offre copie scaricabili. L'**esportazione CSV** (Fase 3b) servirà
  anche come copia di sicurezza periodica. Se l'app diventa critica, il piano Pro di Supabase include
  i backup giornalieri.
- **Limiti:** 500 MB di database e decine di migliaia di utenti: per 15 persone e una lavagna settimanale
  si resta molto lontani.
