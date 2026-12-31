#!/bin/bash
# Roda dentro do container, chamado por infra/configurar.sh.
set -euo pipefail
ENDERECO="$1"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LITESTREAM=0.5.21
LITESTREAM_SHA256=af7f16bf7d5783e464c4d52375c46081ad0b91dd69430f2defeae30fb96c26fd
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8

apt-get update -qq
apt-get install -y -qq --no-install-recommends build-essential ca-certificates curl gnupg python3 rsync sqlite3 unattended-upgrades >/dev/null

if ! command -v node >/dev/null; then
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource.gpg.key | gpg --dearmor -o /usr/share/keyrings/nodesource.gpg
  echo "deb [signed-by=/usr/share/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" >/etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y -qq nodejs >/dev/null
fi

if [ "$(dpkg-query -W -f '${Version}' litestream 2>/dev/null)" != "$LITESTREAM" ]; then
  curl -fsSL -o /tmp/litestream.deb "https://github.com/benbjohnson/litestream/releases/download/v$LITESTREAM/litestream-$LITESTREAM-linux-x86_64.deb"
  echo "$LITESTREAM_SHA256  /tmp/litestream.deb" | sha256sum -c --quiet
  dpkg -i /tmp/litestream.deb >/dev/null
  rm /tmp/litestream.deb
fi

id sovier >/dev/null 2>&1 || useradd --uid 1500 --user-group --create-home --home-dir /home/sovier --shell /usr/sbin/nologin sovier
install -d -o sovier -g sovier -m 700 /var/lib/sovier
install -d -o sovier -g sovier -m 755 /opt/sovier /opt/sovier/versoes
install -d -m 755 /etc/sovier

# A chave nasce aqui e nunca sai do servidor. Sem ela, os PINs deixam de valer.
if [ ! -f /etc/sovier/env ]; then
  umask 027
  cat >/etc/sovier/env <<FIM
BETTER_AUTH_SECRET=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')
BETTER_AUTH_URL=$ENDERECO
DADOS_DIR=/var/lib/sovier
FIM
fi
sed -i "s|^BETTER_AUTH_URL=.*|BETTER_AUTH_URL=$ENDERECO|" /etc/sovier/env
chown root:sovier /etc/sovier/env
chmod 640 /etc/sovier/env

install -m 644 "$AQUI/litestream.yml" /etc/litestream.yml
install -D -m 644 "$AQUI/litestream-sovier.conf" /etc/systemd/system/litestream.service.d/sovier.conf
install -m 644 "$AQUI"/*.service "$AQUI"/*.timer /etc/systemd/system/
install -m 755 "$AQUI"/sovier-{fotos,conferir,restaurar,pessoa,trava} /usr/local/bin/
install -D -m 644 /dev/stdin /etc/systemd/journald.conf.d/sovier.conf <<'FIM'
[Journal]
SystemMaxUse=200M
FIM
systemctl daemon-reload
systemctl restart systemd-journald
systemctl enable -q sovier litestream
systemctl enable -q --now sovier-fotos.timer sovier-conferir.timer
echo "Node $(node --version), Litestream $(litestream version)"
