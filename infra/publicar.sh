#!/bin/bash
# Envia o último commit, monta no servidor e troca de versão. Se a nova não abrir, volta para a anterior.
source "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
cd "$RAIZ"

if [ -n "$(git status --porcelain)" ]; then
  echo "Há mudanças sem commit. Faça o commit antes de publicar." >&2
  exit 1
fi
VERSAO="$(git show -s --format=%cd --date=format:%Y%m%d%H%M%S HEAD)-$(git rev-parse --short HEAD)"

no_container rm -rf /opt/sovier/chegando
no_container install -d -o sovier -g sovier /opt/sovier/chegando
git archive HEAD | no_container runuser -u sovier -- tar -C /opt/sovier/chegando -xf -
# O roteiro da troca vai junto, para ser sempre o desta versão.
no_container tee /root/infra/trocar-versao.sh <"$AQUI/servidor/trocar-versao.sh" >/dev/null
no_container bash /root/infra/trocar-versao.sh "$VERSAO"
