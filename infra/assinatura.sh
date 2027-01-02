#!/bin/bash
# Empacota e assina uma versão. Carregado por lancar.sh, e também serve para testar sem lançar.
# shellcheck disable=SC2034  # usada por lancar.sh
CHAVE_DE_LANCAMENTO="${CHAVE_DE_LANCAMENTO:-$HOME/.sovier/lancamento.pem}"

nome_da_versao() { echo "$(TZ=UTC git show -s --format=%cd --date=format-local:%Y%m%d%H%M%S HEAD)-$(git rev-parse --short HEAD)"; }

# empacotar PASTA NUMERO CHAVE NOVIDADE...
empacotar() {
  local pasta="$1" numero="$2" chave="$3"
  shift 3
  git archive --format=tar.gz -o "$pasta/sovier-$numero.tar.gz" HEAD
  node -e '
    const [saida, versao, nome, sha256, ...novidades] = process.argv.slice(1);
    require("fs").writeFileSync(saida, JSON.stringify({ versao, nome, sha256, novidades }, null, 2) + "\n");
  ' "$pasta/versao.json" "$numero" "$(nome_da_versao)" "$(sha256sum "$pasta/sovier-$numero.tar.gz" | cut -d' ' -f1)" "$@"
  openssl pkeyutl -sign -inkey "$chave" -rawin -in "$pasta/versao.json" -out "$pasta/versao.json.sig"
}
