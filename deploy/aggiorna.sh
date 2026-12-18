#!/usr/bin/env bash
# Porta online l'ultima versione dell'app (da lanciare come root sul VPS).
# Uso:  bash /opt/lavagna/deploy/aggiorna.sh
set -euo pipefail
DIR=/opt/lavagna
RAMO="${RAMO:-$(git -C "$DIR" rev-parse --abbrev-ref HEAD)}"
# copia di sicurezza prima di aggiornare
sqlite3 /var/lib/lavagna/lavagna.db ".backup '/var/backups/lavagna/prima-aggiornamento-$(date +%F-%H%M).db'" 2>/dev/null || true
git -C "$DIR" fetch -q origin "$RAMO"
git -C "$DIR" reset -q --hard "origin/$RAMO"
(cd "$DIR" && npm ci --omit=dev --silent)
chown -R lavagna:lavagna "$DIR"
systemctl restart lavagna
sleep 2
systemctl is-active -q lavagna && echo "Aggiornato a: $(git -C "$DIR" log -1 --format='%h %s')" || journalctl -u lavagna -n 30 --no-pager
