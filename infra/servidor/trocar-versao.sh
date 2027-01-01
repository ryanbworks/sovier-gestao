#!/bin/bash
# Roda dentro do container, chamado por infra/publicar.sh. A versão antiga atende até a nova estar montada.
set -euo pipefail
VERSAO="$1"
DESTINO="/opt/sovier/versoes/$VERSAO"
CHAVE=/etc/sovier/chave-das-telas
cd /opt/sovier

if [ "$(readlink -f atual 2>/dev/null)" = "$DESTINO" ]; then
  rm -rf chegando
  echo "Essa versão já está no ar."
  exit
fi
[ -s "$CHAVE" ] || (umask 077 && openssl rand -base64 32 >"$CHAVE")
rm -rf "$DESTINO"
mv chegando "$DESTINO"
# Versão que não montou ou não abriu não fica ocupando lugar.
trap 'rm -rf "$DESTINO"' EXIT
como_sovier() { runuser -u sovier -- env HOME=/home/sovier NEXT_TELEMETRY_DISABLED=1 nice -n 10 "$@"; }
(
  cd "$DESTINO"
  como_sovier npm ci --no-audit --no-fund --loglevel=error
  # Com a mesma chave em todas as versões, a tela que estava aberta antes da troca continua sendo atendida.
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat "$CHAVE")"
  export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
  como_sovier npm run -s build
  como_sovier npm prune --omit=dev --no-audit --no-fund --loglevel=error
)

abriu() {
  for _ in $(seq 30); do
    curl -fsS -o /dev/null http://127.0.0.1:3000/entrar 2>/dev/null && return
    sleep 1
  done
  return 1
}

ANTERIOR="$(readlink -f atual 2>/dev/null || true)"
ln -sfn "$DESTINO" atual
systemctl restart sovier || true
if ! abriu; then
  journalctl -u sovier -n 30 --no-pager >&2
  if [ -d "$ANTERIOR" ]; then
    ln -sfn "$ANTERIOR" atual
    systemctl restart sovier
    abriu || true
    echo "A versão nova não abriu. Voltei para $(basename "$ANTERIOR")." >&2
  fi
  exit 1
fi
trap - EXIT
systemctl start litestream

# Guarda as três últimas.
find versoes -mindepth 1 -maxdepth 1 -printf '%f\n' | sort -r | tail -n +4 | while read -r velha; do
  [ "/opt/sovier/versoes/$velha" = "$DESTINO" ] || rm -rf "versoes/$velha"
done
echo "No ar: $VERSAO"
