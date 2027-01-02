#!/bin/bash
# Lança uma versão no GitHub. Cada loja baixa e instala sozinha.
#   ./infra/lancar.sh 1.1.0 "Etiqueta nova da Sovier" "Outra novidade"
# As novidades aparecem em Configurações, Atualizações: escreva para quem usa a loja.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=assinatura.sh
source "$AQUI/assinatura.sh"
cd "$AQUI/.."
parar() { echo "$*" >&2; exit 1; }

NUMERO="${1:-}"
[[ "$NUMERO" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || parar "Diga o número da versão, como 1.1.0"
shift
[ $# -gt 0 ] || parar "Diga pelo menos uma novidade."
[ "$(git branch --show-current)" = main ] || parar "Lance a partir da main."
[ -z "$(git status --porcelain)" ] || parar "Há mudanças sem commit."
[ -f "$CHAVE_DE_LANCAMENTO" ] || parar "Falta a chave em $CHAVE_DE_LANCAMENTO. Veja infra/README.md."
# No Windows, o openssl termina as linhas com \r.
diff -q <(openssl pkey -in "$CHAVE_DE_LANCAMENTO" -pubout | tr -d '\r') <(tr -d '\r' <infra/servidor/lancamento.pub) >/dev/null || parar "A chave deste computador não é a que as lojas conhecem."
! gh release view "v$NUMERO" >/dev/null 2>&1 || parar "A versão $NUMERO já foi lançada."

# A hora vem do GitHub. As lojas só aceitam versão com data maior, então um relógio errado aqui travaria as próximas.
AGORA="$(date -u -d "$(gh api -i zen | tr -d '\r' | sed -n 's/^[Dd]ate: //p')" +%s)"
if [ "$(node -p 'require("./package.json").version')" != "$NUMERO" ]; then
  npm version "$NUMERO" --no-git-tag-version >/dev/null
  GIT_AUTHOR_DATE="$AGORA -0300" GIT_COMMITTER_DATE="$AGORA -0300" git commit -qam "chore: versão $NUMERO"
fi
[ "$(git show -s --format=%ct HEAD)" -le "$((AGORA + 60))" ] || parar "O último commit está com data no futuro. Confira o relógio do computador."
ULTIMA="$(gh release list --exclude-drafts --limit 1 --json tagName --jq '.[0].tagName // empty')"
if [ -n "$ULTIMA" ]; then
  ANTES="$(gh release download "$ULTIMA" --pattern versao.json --output - | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).nome')"
  [[ "$(nome_da_versao)" > "$ANTES" ]] || parar "Este commit não é mais novo que o da versão $ULTIMA. As lojas não aceitariam."
fi
git push -q origin main
COMMIT="$(git rev-parse HEAD)"

echo "Esperando o GitHub conferir a versão..."
RODADA=""
for _ in $(seq 30); do
  RODADA="$(gh run list --workflow conferir.yml --commit "$COMMIT" --limit 1 --json databaseId --jq '.[0].databaseId // empty')"
  [ -z "$RODADA" ] || break
  sleep 2
done
[ -n "$RODADA" ] || parar "O GitHub não começou a conferência. Nada foi lançado."
gh run watch "$RODADA" --exit-status >/dev/null || parar "A conferência do GitHub falhou. Nada foi lançado."

PASTA="$(mktemp -d)"
trap 'rm -rf "$PASTA"' EXIT
empacotar "$PASTA" "$NUMERO" "$CHAVE_DE_LANCAMENTO" "$@"
# Nasce como rascunho e só aparece para as lojas com todos os arquivos dentro.
gh release create "v$NUMERO" "$PASTA"/* --draft --target "$COMMIT" --title "Versão $NUMERO" --notes "$(printf -- '- %s\n' "$@")" >/dev/null
gh release edit "v$NUMERO" --draft=false --latest >/dev/null
echo "Versão $NUMERO lançada. As lojas procuram a cada 10 minutos e trocam quando ninguém estiver usando."
