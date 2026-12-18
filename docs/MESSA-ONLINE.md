# Messa online su IONOS — guida passo passo

Obiettivo: l'app raggiungibile da tutti i telefoni all'indirizzo **https://lavagna.eacosrl.com**.
Il sito aziendale su `eacosrl.com` e le email **non vengono toccati**.

| Cosa | Dove | Costo indicativo |
|---|---|---|
| Server virtuale (VPS) Linux | IONOS, stesso account del dominio | pochi €/mese (verifica il prezzo attuale) |
| Sottodominio `lavagna.eacosrl.com` | Incluso nel dominio che hai già | 0 € |
| Certificato HTTPS | Automatico e gratuito (Let's Encrypt) | 0 € |

Tempo totale: circa 30 minuti, più l'attesa del DNS (da pochi minuti a qualche ora).

> **Importante:** fai subito i passi 1–4. Il passo 5 (installazione) va fatto **solo quando login e permessi
> sono pronti**: senza login chiunque abbia l'indirizzo potrebbe modificare la lavagna.

---

## 1. Acquista il VPS

1. Vai su **ionos.it** e accedi con l'account del dominio.
2. Menu **Server & Cloud** → **VPS** → **VPS Linux**.
3. Scegli il taglio **VPS Linux S** (2 GB di RAM). Il taglio XS (1 GB) funziona, ma con 2 GB hai margine
   per gli aggiornamenti e per la crescita, a una differenza di pochi euro.
4. Opzioni in fase d'ordine:
   - **Sistema operativo / Immagine:** `Ubuntu 24.04`
   - **Data center:** **Germania** (Unione Europea, dati aziendali sotto GDPR)
   - Nessun pannello (niente Plesk/cPanel): non serve e costa.
5. Completa l'ordine. Il server è pronto in pochi minuti.

## 2. Annota i dati di accesso

Nel pannello IONOS: **Server & Cloud** → clicca sul tuo server. Annota:
- **IP pubblico** (es. `85.215.xxx.xxx`)
- **Utente:** `root`
- **Password iniziale** (sezione "Dati di accesso" / "Accesso")

Non inviare la password per email né in chat: tienila in un gestore di password.

## 3. Verifica il firewall IONOS

Nel pannello del server: **Rete** → **Criteri firewall**.
Devono essere consentite in entrata le porte **TCP 22** (SSH), **80** (HTTP) e **443** (HTTPS).
Se manca la 80 o la 443, aggiungile. (La porta 80 serve per ottenere il certificato HTTPS.)

## 4. Crea il sottodominio `lavagna.eacosrl.com`

1. Pannello IONOS → **Domini & SSL** → clicca su **eacosrl.com** → scheda **DNS**.
2. **Aggiungi record** → tipo **A**.
3. Compila:
   - **Nome host:** `lavagna`
   - **Punta a:** l'IP pubblico del VPS (passo 2)
   - **TTL:** 1 ora (va bene il predefinito)
4. Salva.

⚠️ **Non modificare** i record già presenti (`@`, `www`, `MX`, ecc.): reggono il sito e le email.

Per verificare che il DNS sia attivo, apri **dnschecker.org**, cerca `lavagna.eacosrl.com` tipo `A`:
deve comparire l'IP del VPS.

## 5. Installa l'app (quando login e permessi sono pronti)

### Collegati al server
- **Mac:** apri l'app *Terminale*.
- **Windows:** apri *PowerShell* (tasto Start → scrivi "PowerShell").

Scrivi (sostituendo l'IP):
```
ssh root@IP-DEL-VPS
```
Alla prima connessione rispondi `yes`, poi inserisci la password (mentre scrivi non si vede nulla: è normale).

In alternativa, nel pannello IONOS c'è la **Console remota** del server, che si apre nel browser.

### Lancia l'installazione
Copia e incolla queste due righe:
```
curl -fsSL https://raw.githubusercontent.com/gb4v57zby8-dot/EACO/main/deploy/installa.sh -o installa.sh
bash installa.sh lavagna.eacosrl.com
```
Lo script, in circa 5 minuti:
- aggiorna il sistema e attiva gli **aggiornamenti di sicurezza automatici**;
- installa Node.js e **Caddy** (che ottiene e rinnova da solo il certificato HTTPS);
- scarica l'app in `/opt/lavagna` e la avvia come servizio (riparte da sola dopo un riavvio o un errore);
- attiva il **firewall** del server (solo SSH, HTTP, HTTPS);
- programma il **backup del database ogni notte** alle 02:30 in `/var/backups/lavagna` (ultimi 30 giorni).

Alla fine compare **"FATTO. Apri https://lavagna.eacosrl.com"**.

### Cambia la password di root
Sempre sul server:
```
passwd
```

## 6. Installa l'app sui telefoni

- **iPhone (Safari):** apri `https://lavagna.eacosrl.com` → tasto **Condividi** → **Aggiungi alla schermata Home**.
- **Android (Chrome):** apri l'indirizzo → menu **⋮** → **Installa app** (o *Aggiungi a schermata Home*).

## 7. Aggiornamenti futuri

Quando c'è una nuova versione dell'app, collegati al server (passo 5) e lancia:
```
bash /opt/lavagna/deploy/aggiorna.sh
```
Prima di aggiornare viene fatta automaticamente una copia del database.

---

## Backup: cosa sapere

Il backup notturno è salvato **sullo stesso server**: protegge da errori (cancellazioni, dati sbagliati),
non dalla perdita del server. Per una copia esterna, una delle due:
- attiva il **Backup** a pagamento di IONOS sul VPS (pannello del server), oppure
- una volta alla settimana scarica l'ultima copia sul PC dell'ufficio:
  ```
  scp root@IP-DEL-VPS:/var/backups/lavagna/lavagna-AAAA-MM-GG.db .
  ```

## Se qualcosa non va

| Problema | Controllo |
|---|---|
| Il sito non si apre | DNS attivo? (passo 4, dnschecker.org). Porte 80/443 aperte? (passo 3) |
| Errore di certificato | Attendi 2 minuti dopo l'installazione; poi `systemctl status caddy` |
| L'app non risponde | `systemctl status lavagna` e `journalctl -u lavagna -n 50` |
