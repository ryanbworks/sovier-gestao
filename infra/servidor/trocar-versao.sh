#!/bin/bash
# Monta uma versão e põe no ar. Chamado por sovier-atualizar (sozinho) e por infra/publicar.sh (do PC).
#   trocar-versao.sh montar VERSAO PASTA   a versão antiga continua atendendo
#   trocar-versao.sh trocar VERSAO         para por alguns segundos; se a nova não abrir, volta tudo como estava
set -euo pipefail
PASSO="$1"
VERSAO="$2"
DESTINO="/opt/sovier/versoes/$VERSAO"
CHAVE=/etc/sovier/chave-das-telas
DADOS=/var/lib/sovier
BANCO="$DADOS/sovier.db"
cd /opt/sovier

if [ "$PASSO" = montar ]; then
  [ "$(readlink -f atual 2>/dev/null)" != "$DESTINO" ] || { echo "Essa versão já está no ar."; exit; }
  [ -s "$CHAVE" ] || (umask 077 && openssl rand -base64 32 >"$CHAVE")
  rm -rf "$DESTINO"
  mv "$3" "$DESTINO"
  # Versão que não montou não fica ocupando lugar.
  trap 'rm -rf "$DESTINO"' EXIT
  como_sovier() { runuser -u sovier -- env HOME=/home/sovier NEXT_TELEMETRY_DISABLED=1 nice -n 10 "$@"; }
  cd "$DESTINO"
  como_sovier npm ci --no-audit --no-fund --loglevel=error
  # Com a mesma chave em todas as versões, a tela que estava aberta antes da troca continua sendo atendida.
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat "$CHAVE")"
  export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
  como_sovier npm run -s build
  como_sovier npm prune --omit=dev --no-audit --no-fund --loglevel=error
  touch .montada
  trap - EXIT
  exit
fi

[ -f "$DESTINO/.montada" ] || { echo "A versão $VERSAO não está montada." >&2; exit 1; }
abriu() {
  local quedas
  for _ in $(seq 60); do
    curl -fsS -o /dev/null http://127.0.0.1:3000/entrar 2>/dev/null && return
    # Ligou e caiu três vezes: não adianta esperar o minuto inteiro com a loja parada.
    quedas="$(systemctl show -p NRestarts --value sovier)"
    [ "${quedas:-0}" -lt 3 ] || return 1
    sleep 1
  done
  return 1
}
sql() { runuser -u sovier -- sqlite3 "$BANCO" "$@"; }
migracoes() { sql "select count(*) from __drizzle_migrations"; }

ANTERIOR="$(readlink -f atual 2>/dev/null || true)"
systemctl stop sovier
# Aconteça o que acontecer daqui para baixo, o sistema não fica parado.
trap 'systemctl start sovier || true' EXIT
# Cópia de um minuto atrás: só volta se a versão nova mudou o banco e não abriu.
ANTES=""
if [ -f "$BANCO" ]; then
  ANTES="$(migracoes)" || ANTES=""
  sql ".backup '$DADOS/antes-da-troca.db'"
fi
ln -sfn "$DESTINO" atual
systemctl start sovier || true
if ! abriu; then
  journalctl -u sovier -n 30 --no-pager >&2
  systemctl stop sovier || true
  trap - EXIT
  if [ -d "$ANTERIOR" ]; then
    if [ -n "$ANTES" ] && [ "$(migracoes)" != "$ANTES" ]; then
      sql ".backup '$DADOS/depois-da-troca.db'"
      # Escreve por dentro do banco, então o backup (Litestream) acompanha como uma mudança comum.
      sql ".restore '$DADOS/antes-da-troca.db'"
    fi
    ln -sfn "$ANTERIOR" atual
    systemctl start sovier || true
    echo "A versão nova não abriu. Voltei para $(basename "$ANTERIOR")." >&2
  fi
  rm -rf "$DESTINO"
  exit 1
fi
trap - EXIT
systemctl start litestream

# Guarda as três últimas.
find versoes -mindepth 1 -maxdepth 1 -printf '%f\n' | sort -r | tail -n +4 | while read -r velha; do
  [ "/opt/sovier/versoes/$velha" = "$DESTINO" ] || rm -rf "versoes/$velha"
done
echo "No ar: $VERSAO"
