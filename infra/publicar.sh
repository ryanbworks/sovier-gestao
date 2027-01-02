#!/bin/bash
# Envia o último commit direto para o servidor, sem passar por um lançamento. Se a nova não abrir, volta para a anterior.
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
# shellcheck source=assinatura.sh
source "$AQUI/assinatura.sh"
cd "$RAIZ"

if [ -n "$(git status --porcelain)" ]; then
  echo "Há mudanças sem commit. Faça o commit antes de publicar." >&2
  exit 1
fi
VERSAO="$(nome_da_versao)"

no_container rm -rf /opt/sovier/chegando
no_container install -d -o sovier -g sovier /opt/sovier/chegando
git archive HEAD | no_container runuser -u sovier -- tar -C /opt/sovier/chegando -xf -
# O roteiro da troca vai junto, para ser sempre o desta versão.
no_container tee /root/infra/trocar-versao.sh <"$AQUI/servidor/trocar-versao.sh" >/dev/null
no_container flock /run/sovier-atualizar.lock bash /root/infra/trocar-versao.sh montar "$VERSAO" /opt/sovier/chegando
no_container flock /run/sovier-atualizar.lock bash /root/infra/trocar-versao.sh trocar "$VERSAO"
