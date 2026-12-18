# Lavagna Cantieri — documento di progetto

Web app interna per un'impresa edile (circa 15 operai, 4-6 cantieri attivi contemporaneamente).
Sostituisce la lavagna bianca in ufficio dove ogni settimana si pianifica **chi va in quale cantiere e cosa fa**.

**Priorità assoluta: semplicità e leggibilità. Niente funzioni oltre quelle elencate.**

---

## 1. Requisiti (richiesta originale)

### Dati
1. **CANTIERE**: nome, colore (per distinguerlo a colpo d'occhio), indirizzo, attivo sì/no.
2. **PERSONA**: nome e cognome, tipo (interno / esterno / terzista), attiva sì/no.
3. **BLOCCO DI LAVORO** (il cuore dell'app, equivale a una colonna della lavagna):
   cantiere, data inizio e fine, persone assegnate (selezione multipla),
   lavorazioni (elenco di righe libere, es. "Tracce per elettricista", "Massetto locale caldaia"), note libere.
4. **EVENTO**: data, cantiere, tipo (arrivo terzista / consegna materiale / sopralluogo / altro),
   descrizione, ditta o fornitore (es. "Arriva idraulico", "Montatore infissi").
5. **MATERIALE**: cantiere, descrizione, fornitore, da portare entro (data), stato (da ordinare / ordinato / in cantiere).
   Se la data è superata e lo stato non è "in cantiere" → evidenziato in rosso.
6. **CHIUSURA**: periodo di chiusura aziendale (es. ferie natalizie), visibile su tutte le viste.

### Viste
- **A) LAVAGNA** (principale): una colonna per ogni cantiere attivo, settimana selezionata (lunedì-sabato).
  In ogni colonna: blocchi di lavoro con date, persone e lavorazioni; sotto, eventi e materiali della settimana.
  Frecce settimana precedente/successiva e tasto "Oggi".
- **B) CALENDARIO PERSONE**: righe = persone, colonne = giorni delle prossime 2 settimane.
  Cella colorata con il colore del cantiere assegnato. Celle vuote ben visibili (persona libera).
  Avviso se una persona è assegnata a due cantieri lo stesso giorno.
- **C) MODALITÀ TV**: Lavagna a schermo intero, testo leggibile a 3 metri, senza pulsanti di modifica,
  aggiornamento automatico ogni 5 minuti. Su uno schermo in magazzino.

### Funzioni
- Creare e modificare blocchi, eventi e materiali con un modulo semplice; trascinare un blocco per cambiarne le date.
- **Copia settimana**: duplica i blocchi di una settimana sulla successiva.
- Stampa / esporta PDF della Lavagna settimanale in **A3 orizzontale**.
- Esportazione **CSV** di tutti i dati.
- Funziona bene da smartphone (team leader in cantiere che consultano).

### Utenti e permessi
- **ADMIN**: tutto, incluso assegnare le persone ai cantieri.
- **UFFICIO TECNICO**: crea/modifica eventi, materiali e lavorazioni dei blocchi; **non** assegna né sposta le persone.
- **LETTURA**: solo consultazione (team leader e modalità TV).
- Login semplice con email e password.

### Formati e grafica
Date GG/MM, settimana da lunedì, italiano ovunque.
Grafica pulita e sobria: sfondo chiaro, colore principale **#5C4F45**, accento **#8C7B6B**.

### Fuori perimetro (NON costruire)
Costi, ore lavorate, rapportini, notifiche, chat, integrazioni con altri gestionali.

---

## 2. Decisioni prese

| Data | Decisione | Motivo |
|---|---|---|
| 18/12/2026 | **Nessun dato precaricato**: cantieri e persone si inseriscono dai moduli. | I nomi della richiesta servivano solo a spiegare come è organizzata la lavagna. |
| 18/12/2026 | Frontend in JavaScript semplice senza framework (nessuna compilazione). ~~Backend Node + SQLite~~ sostituito da Supabase. | Minime dipendenze. |
| 18/12/2026 | L'app è **principalmente mobile**. | Uso prevalente da smartphone in cantiere. |
| 18/12/2026 | Forma: **web app installabile (PWA)**, non app nativa da store. | Funziona su iPhone e Android con "Aggiungi a Home", zero costi di store, aggiornamenti immediati, un solo codice per telefono, PC e TV. Eventuale app da store in futuro con Capacitor sulla stessa base. Emergent o simili non necessari. |
| 18/12/2026 | Progetto spostato da `Etruria-Hack` a **`EACO`**. | Richiesta del titolare. |
| 18/12/2026 | Materiali in ritardo e non ancora in cantiere restano visibili anche nelle settimane successive. | Non perderli di vista. |
| 18/12/2026 | Data di ripresa lavori calcolata in automatico dalla fine della chiusura (salta la domenica). | Come "Ripresa lavori 11 gennaio" sulla lavagna. |
| 18/12/2026 | Su telefono: **un cantiere per schermata**, si scorre col dito o si tocca la scheda colorata; menu in basso; pulsante "+" fisso; moduli a tutto schermo. | Lettura rapida in cantiere con una mano. |
| 18/12/2026 | Filtro **giorno** (Settimana / Lun…Sab). Dal telefono l'app si apre su **oggi**; da PC sulla settimana intera. | Il team leader vuole sapere subito chi c'è oggi. |
| 18/12/2026 | Senza segnale l'app mostra l'**ultima versione scaricata** di ogni settimana consultata (sola consultazione); le modifiche richiedono connessione. | Semplicità: niente sincronizzazione offline. |
| 18/12/2026 | Indirizzo del cantiere apribile in Google Maps. | Utile agli operai in trasferta tra cantieri. |
| 18/12/2026 | ~~Hosting su VPS IONOS~~ → sostituito dalla decisione successiva. | — |
| 18/12/2026 | **Costo zero: Supabase** (database, login, permessi; piano Free, regione Francoforte) + **GitHub Pages** per le pagine, indirizzo **lavagna.eacosrl.com** (CNAME su IONOS). Guida: `docs/MESSA-ONLINE.md`. | Nessun server da acquistare né da mantenere; login già pronto. Contro accettati: dipendenza dal piano gratuito, sospensione dopo inattività, nessun backup scaricabile nel Free. |
| 18/12/2026 | **Permessi applicati nel database** (Row Level Security + trigger), non solo nell'interfaccia. Ufficio tecnico: crea/modifica eventi e materiali, modifica **solo lavorazioni e note** dei blocchi; **non crea né elimina blocchi**. | Requisito "non può assegnare o spostare le persone": creare un blocco equivale a pianificare. |
| 18/12/2026 | Nuovi utenti **in attesa** (nessun accesso) finché l'admin non assegna il ruolo; il primo utente creato è admin; deve restare sempre almeno un admin. | Sicurezza anche se le registrazioni restassero aperte per errore. |
| 18/12/2026 | Utenti creati dall'admin nel pannello Supabase con password provvisoria; ognuno la cambia dall'app. | Il servizio email gratuito di Supabase ha limiti stretti. |
| 18/12/2026 | **Login e permessi anticipati** prima della messa online; la Fase 2 viene dopo. | Online senza login chiunque con il link potrebbe modificare. |
| 18/12/2026 | **Niente dominio IONOS per ora**: indirizzo gratuito `gb4v57zby8-dot.github.io/EACO/`. Utenti: **3** (2 amministratori + sola lettura). | Con 3 persone il passaggio futuro a `lavagna.eacosrl.com` (un record CNAME) costa pochi minuti di reinstallazione. |
| 18/12/2026 | **Vista grande / modalità TV** (`#tv`): mostra **solo i cantieri con attività nella settimana** (blocchi, eventi o materiali; un materiale in ritardo tiene visibile il cantiere), una settimana per volta con frecce/Oggi (anche frecce della tastiera). Nessun pulsante di modifica, aggiornamento ogni 5 minuti, dopo 30 minuti senza tocchi torna alla settimana corrente, schermo intero e schermo sempre acceso dove il browser lo consente. Accessibile a tutti i ruoli dal pulsante "Vista grande". | Richiesta del titolare: lavagna grande e leggibile da lontano, senza cantieri vuoti. |

### Da confermare
- **Trascinamento**: proposta = trascinare le caselle dei giorni (L-M-M-G-V-S) del blocco sulla Lavagna;
  trascinare blocchi interi nel Calendario persone (dove i giorni sono le colonne).
- **Avviso doppia assegnazione** anche al salvataggio del blocco (oltre che nel Calendario).
- **Copia settimana** con blocchi a cavallo di due settimane: proposta = copiare il blocco intero spostato di 7 giorni.

---

## 3. Fasi

- [x] **Fase 1** — modello dati, vista Lavagna, moduli (blocchi, eventi, materiali, cantieri, persone, chiusure).
- [x] **Fase 1b** — interfaccia pensata prima per il telefono + installazione come PWA.
- [x] **Fase 3a** — login e permessi (admin / ufficio tecnico / lettura) su Supabase. *Anticipata.*
- [x] **Messa online** — 18/12/2026 su **https://gb4v57zby8-dot.github.io/EACO/** (Supabase + GitHub Pages).
- [x] **Modalità TV / vista grande** (18/12/2026).
- [ ] **Fase 2** — Calendario persone, copia settimana, trascinamento.
- [ ] **Fase 3b** — stampa A3 orizzontale, esportazione CSV.
