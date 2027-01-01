#!/bin/bash
# Instala programas, serviços e comandos no container. Pode rodar de novo sem medo.
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

no_container rm -rf /root/infra
no_container mkdir -p /root/infra
tar -C "$AQUI/servidor" -cf - . | no_container tar -C /root/infra --no-same-owner -xf -
no_container bash /root/infra/instalar.sh "$ENDERECO" "$TUNEL"
