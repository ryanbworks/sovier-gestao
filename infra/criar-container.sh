#!/bin/bash
# Cria o container do sistema no Proxmox e configura tudo dentro dele.
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

if no_proxmox "pct status $CTID" >/dev/null 2>&1; then
  echo "O container $CTID já existe" >&2
  exit 1
fi

# O usuário 1500 do container aparece como 101500 no Proxmox.
no_proxmox "install -d -o 101500 -g 101500 -m 700 $PASTA_DE_BACKUP"
no_proxmox "pct create $CTID $MODELO --hostname $NOME --unprivileged 1 --features nesting=1 \
  --cores 2 --memory 2048 --swap 512 --rootfs $ARMAZENAMENTO:10 --onboot 1 --tags web --timezone America/Recife \
  --net0 name=eth0,bridge=$PONTE,tag=$VLAN,firewall=1,ip=$IP,gw=$GATEWAY --nameserver $DNS \
  --mp0 $PASTA_DE_BACKUP,mp=/backup --start 1"

for _ in $(seq 30); do
  no_container getent hosts deb.debian.org >/dev/null 2>&1 && break
  sleep 1
done
"$AQUI/configurar.sh"
echo "Container $CTID pronto. Agora rode infra/publicar.sh"
