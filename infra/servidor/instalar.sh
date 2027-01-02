#!/bin/bash
# Roda na máquina do sistema, chamado por infra/configurar.sh e pela atualização automática.
# SEM_PACOTES=sim mexe só nos serviços, sem baixar nada.
set -euo pipefail
ENDERECO="$1"
TUNEL="$2"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LITESTREAM=0.5.21
LITESTREAM_SHA256=af7f16bf7d5783e464c4d52375c46081ad0b91dd69430f2defeae30fb96c26fd
LANCAMENTOS="${LANCAMENTOS:-https://github.com/ryanbworks/sovier-gestao/releases}"
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8

if [ -z "${SEM_PACOTES:-}" ]; then
  apt-get update -qq
  apt-get upgrade -y -qq -o Dpkg::Options::=--force-confold >/dev/null
  apt-get install -y -qq --no-install-recommends build-essential ca-certificates curl gnupg nftables python3 rsync sqlite3 unattended-upgrades >/dev/null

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

# De onde vêm as versões novas, e a chave que prova quem lançou.
printf 'LANCAMENTOS=%q\nENDERECO=%q\nTUNEL=%q\n' "$LANCAMENTOS" "$ENDERECO" "$TUNEL" >/etc/sovier/atualizacao.env
chmod 644 /etc/sovier/atualizacao.env
install -m 644 "$AQUI/lancamento.pub" /etc/sovier/lancamento.pub

MUDOU_O_BACKUP=""
cmp -s "$AQUI/litestream.yml" /etc/litestream.yml || MUDOU_O_BACKUP=sim
install -m 644 "$AQUI/litestream.yml" /etc/litestream.yml
install -D -m 644 "$AQUI/litestream-sovier.conf" /etc/systemd/system/litestream.service.d/sovier.conf
install -m 644 "$AQUI"/*.service "$AQUI"/*.timer "$AQUI"/*.path /etc/systemd/system/
install -m 755 "$AQUI"/sovier-{fotos,conferir,restaurar,pessoa,trava,atualizar} /usr/local/bin/
install -D -m 644 /dev/stdin /etc/systemd/journald.conf.d/sovier.conf <<'FIM'
[Journal]
SystemMaxUse=200M
FIM
# Menos portas, menos risco: o container é cuidado pelo Proxmox (pct exec), sem SSH, e não manda e-mail.
systemctl disable -q --now ssh.service ssh.socket postfix.service 2>/dev/null || true
[[ "$TUNEL" =~ ^[0-9.]+$ ]] || { echo "TUNEL precisa ser um endereço IPv4" >&2; exit 1; }
sed "s/TUNEL tcp/$TUNEL tcp/" "$AQUI/nftables.conf" >/etc/nftables.conf
chmod 644 /etc/nftables.conf
nft -c -f /etc/nftables.conf
systemctl enable -q nftables
systemctl restart nftables

systemctl daemon-reload
systemctl restart systemd-journald
systemctl enable -q sovier litestream
[ -z "$MUDOU_O_BACKUP" ] || systemctl try-restart litestream
systemctl enable -q --now sovier-fotos.timer sovier-conferir.timer sovier-atualizar.timer sovier-atualizar.path
echo "Node $(node --version), Litestream $(litestream version)"
