#!/usr/bin/env bash
# Installazione di Lavagna Cantieri su un VPS Ubuntu 24.04 (da lanciare come root).
# Uso:  bash installa.sh lavagna.eacosrl.com
# Si può rilanciare senza problemi: aggiorna quello che c'è già.
set -euo pipefail

DOMINIO="${1:?Uso: bash installa.sh lavagna.eacosrl.com}"
REPO="${REPO:-https://github.com/gb4v57zby8-dot/EACO.git}"
RAMO="${RAMO:-main}"
DIR=/opt/lavagna            # codice
DATI=/var/lib/lavagna       # database
BACKUP=/var/backups/lavagna # copie notturne

[ "$(id -u)" = 0 ] || { echo "Lancia lo script come root."; exit 1; }
echo "==> Aggiornamento del sistema"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q && apt-get -y -q upgrade
apt-get install -y -q ca-certificates curl gnupg git sqlite3 ufw unattended-upgrades \
  debian-keyring debian-archive-keyring apt-transport-https

echo "==> Node.js 22"
if ! node -v 2>/dev/null | grep -q '^v2[2-9]'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi

echo "==> Caddy (HTTPS automatico)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -y -q caddy
fi

echo "==> Utente di servizio e cartelle"
id lavagna >/dev/null 2>&1 || useradd --system --home-dir "$DIR" --shell /usr/sbin/nologin lavagna
mkdir -p "$DATI" "$BACKUP"

echo "==> Codice dell'app ($RAMO)"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch -q origin "$RAMO" && git -C "$DIR" checkout -q "$RAMO" && git -C "$DIR" reset -q --hard "origin/$RAMO"
else
  git clone -q -b "$RAMO" "$REPO" "$DIR"
fi
(cd "$DIR" && npm ci --omit=dev --silent)
chown -R lavagna:lavagna "$DIR" "$DATI"
chmod 700 "$DATI" "$BACKUP"

echo "==> Servizio di sistema"
cat > /etc/systemd/system/lavagna.service <<UNIT
[Unit]
Description=Lavagna Cantieri
After=network.target

[Service]
User=lavagna
WorkingDirectory=$DIR
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=3000
Environment=DB_PATH=$DATI/lavagna.db
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATI

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable -q lavagna
systemctl restart lavagna

echo "==> Indirizzo web $DOMINIO"
cat > /etc/caddy/Caddyfile <<CADDY
$DOMINIO {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
CADDY
systemctl reload caddy || systemctl restart caddy

echo "==> Firewall (solo SSH, HTTP e HTTPS)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

echo "==> Backup ogni notte alle 02:30 (ultimi 30 giorni)"
cat > /etc/cron.d/lavagna-backup <<CRON
30 2 * * * root [ -f $DATI/lavagna.db ] && sqlite3 $DATI/lavagna.db ".backup '$BACKUP/lavagna-\$(date +\%F).db'" && find $BACKUP -name 'lavagna-*.db' -mtime +30 -delete
CRON

echo "==> Aggiornamenti di sicurezza automatici"
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null

sleep 2
if systemctl is-active -q lavagna; then
  echo
  echo "FATTO. Apri https://$DOMINIO"
  echo "(Il certificato HTTPS può richiedere 1-2 minuti al primo avvio.)"
else
  echo "Il servizio non è partito. Dettagli:"; journalctl -u lavagna -n 30 --no-pager; exit 1
fi
