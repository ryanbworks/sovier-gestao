#!/bin/bash
# Prova a atualização automática sem servidor: os roteiros são os de verdade, e a máquina (systemd, npm, rede) é de mentira.
#   bash testes/infra/atualizador.sh
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# No Windows, atalhos de pasta que o Git Bash entende sem precisar de administrador.
export MSYS=winsymlinks:sys
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
export T
M="$T/maquina"
mkdir -p "$M"/{opt/sovier/versoes,var/lib/sovier,etc/sovier,run,root,usr/local/bin} "$T"/{bin,loja,github/latest/download,github/download}

# --- A máquina de mentira -------------------------------------------------------------------------------------------
comando() { { echo '#!/bin/bash'; cat; } >"$T/bin/$1"; chmod +x "$T/bin/$1"; }
comando flock <<<'exit 0'
comando journalctl <<<'exit 0'
comando sleep <<<'exit 0'
comando runuser <<<'shift 3; exec "$@"'
comando install <<'FIM'
args=()
while [ $# -gt 0 ]; do case "$1" in -o | -g | -m) shift 2 ;; *) args+=("$1"); shift ;; esac; done
exec /usr/bin/install "${args[@]}"
FIM
# O "banco" é um arquivo de texto com uma migração por linha.
comando sqlite3 <<'FIM'
case "$2" in
  .backup*) cp "$1" "$(cut -d"'" -f2 <<<"$2")" ;;
  .restore*) cp "$(cut -d"'" -f2 <<<"$2")" "$1" ;;
  *) grep -c . "$1" ;;
esac
FIM
comando npm <<'FIM'
echo "npm $*" >>"$T/registro"
[ "${*: -1}" != build ] || [ ! -e nao-monta ]
FIM
comando systemctl <<'FIM'
echo "systemctl $*" >>"$T/registro"
M="$T/maquina"
case "$*" in
  "stop sovier") rm -f "$T/ligado" ;;
  "start sovier" | "restart sovier")
    [ ! -f "$M/opt/sovier/atual/migracao" ] || grep -qxFf "$M/opt/sovier/atual/migracao" "$M/var/lib/sovier/sovier.db" || cat "$M/opt/sovier/atual/migracao" >>"$M/var/lib/sovier/sovier.db"
    touch "$T/ligado" ;;
esac
FIM
comando curl <<'FIM'
saida=""
for a in "$@"; do [ "${antes:-}" != -o ] || saida="$a"; antes="$a"; done
case "$antes" in
  http://127.0.0.1:3000/entrar) [ -e "$T/ligado" ] && [ ! -e "$T/maquina/opt/sovier/atual/nao-abre" ] && [ ! -e "$T/maquina/servico-quebrado" ] ;;
  *) [ ! -e "$T/sem-internet" ] && cp "$antes" "$saida" ;;
esac
FIM
export PATH="$T/bin:$PATH"

# Os roteiros apontam para a pasta da máquina de mentira.
preparar() { sed -E "s#(^|[ \"'=(>])/(opt/sovier|var/lib/sovier|etc/sovier|run/sovier|root/infra)#\1$M/\2#g" "$1"; }
mkdir -p "$T/loja/infra/servidor"
preparar "$RAIZ/infra/servidor/trocar-versao.sh" >"$T/loja/infra/servidor/trocar-versao.sh"
preparar "$RAIZ/infra/servidor/sovier-atualizar" >"$M/usr/local/bin/sovier-atualizar"
cat >"$T/loja/infra/servidor/instalar.sh" <<'FIM'
echo "instalar $*" >>"$T/registro"
rm -f "$T/maquina/servico-quebrado"
FIM
! grep -qE "[ \"'=(>]/(opt|var/lib|root)/" "$T/loja/infra/servidor/trocar-versao.sh" "$M/usr/local/bin/sovier-atualizar" || { echo "Sobrou endereço da máquina de verdade nos roteiros." >&2; exit 1; }

openssl genpkey -algorithm ed25519 -out "$T/chave.pem" 2>/dev/null
openssl genpkey -algorithm ed25519 -out "$T/outra.pem" 2>/dev/null
openssl pkey -in "$T/chave.pem" -pubout -out "$M/etc/sovier/lancamento.pub"
echo segredo >"$M/etc/sovier/chave-das-telas"
printf 'LANCAMENTOS=%q\nENDERECO=https://exemplo.test\nTUNEL=10.0.0.1\n' "$T/github" >"$M/etc/sovier/atualizacao.env"

# shellcheck source=assinatura.sh
source "$RAIZ/infra/assinatura.sh"
HORA=1800000000
git() { command git -c core.autocrlf=false -c user.name=Teste -c user.email=teste@exemplo.test -c commit.gpgsign=false "$@"; }
cd "$T/loja"
git init -q -b main
# lancar NUMERO [CHAVE]: lança o que estiver na pasta da loja.
lancar() {
  HORA=$((HORA + 60))
  git add -A
  GIT_COMMITTER_DATE="$HORA +0000" GIT_AUTHOR_DATE="$HORA +0000" git commit -q --allow-empty -m "versão $1"
  rm -f "$T/github/latest/download"/*
  mkdir -p "$T/github/download/v$1"
  empacotar "$T/github/download/v$1" "$1" "${2:-$T/chave.pem}" "Novidade da $1"
  cp "$T/github/download/v$1"/versao.json* "$T/github/latest/download/"
}
atualizar() { : >"$T/registro"; bash "$M/usr/local/bin/sovier-atualizar" "$@" >"$T/saida" 2>&1; }

# --- As provas ------------------------------------------------------------------------------------------------------
CERTOS=0
erro() { echo "ERRO em \"$PROVA\": $*" >&2; cat "$T/saida" "$T/registro" "$M/var/lib/sovier-atualizacao/estado.json" >&2 || true; exit 1; }
no_ar() { node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).versao' <"$M/opt/sovier/atual/versao.json"; }
estado() { node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).situacao' <"$M/var/lib/sovier-atualizacao/estado.json"; }
espero() { # VERSAO SITUACAO
  [ "$(no_ar)" = "$1" ] || erro "no ar está $(no_ar), e não $1"
  [ "$(estado)" = "$2" ] || erro "a situação é $(estado), e não $2"
  [ -e "$T/ligado" ] || erro "o sistema ficou parado"
  CERTOS=$((CERTOS + 1))
  echo "certo: $PROVA"
}
trocou() { grep -q 'stop sovier' "$T/registro"; }

PROVA="máquina vazia recebe a primeira versão"
printf 'um\n' >"$M/var/lib/sovier/sovier.db"
lancar 1.0.0; atualizar || erro "falhou"; espero 1.0.0 em-dia

PROVA="sem versão nova, nada acontece"
atualizar || erro "falhou"; ! trocou || erro "trocou à toa"; espero 1.0.0 em-dia

PROVA="com gente usando, baixa e espera"
touch "$M/var/lib/sovier/em-uso"
lancar 1.1.0; atualizar || erro "falhou"; ! trocou || erro "parou o sistema com gente usando"; espero 1.0.0 pronta

PROVA="ainda com gente usando, não monta de novo"
atualizar || erro "falhou"; ! grep -q '^npm' "$T/registro" || erro "montou de novo"; espero 1.0.0 pronta

PROVA="quinze minutos parado, a versão entra"
touch -d '-20 minutes' "$M/var/lib/sovier/em-uso"
atualizar || erro "falhou"; espero 1.1.0 em-dia
! grep -q '^instalar' "$T/registro" || erro "mexeu na máquina sem precisar"

PROVA="quem pede em Configurações não espera"
touch "$M/var/lib/sovier/em-uso" "$M/var/lib/sovier/atualizar-agora"
lancar 1.2.0; atualizar || erro "falhou"; espero 1.2.0 em-dia
[ ! -e "$M/var/lib/sovier/atualizar-agora" ] || erro "o pedido não foi apagado"
rm "$M/var/lib/sovier/em-uso"

PROVA="versão que não abre volta para a anterior, com o banco como estava"
touch nao-abre; echo dois >migracao
lancar 1.3.0; ! atualizar || erro "deveria ter falhado"; espero 1.2.0 falhou
[ "$(cat "$M/var/lib/sovier/sovier.db")" = um ] || erro "o banco não voltou"

PROVA="versão que não abriu não é tentada de novo sozinha"
atualizar || erro "falhou"; ! trocou || erro "tentou de novo"; espero 1.2.0 falhou

PROVA="a correção entra, com a mudança no banco"
rm nao-abre
lancar 1.3.1; atualizar || erro "falhou"; espero 1.3.1 em-dia
[ "$(cat "$M/var/lib/sovier/sovier.db")" = $'um\ndois' ] || erro "a migração não ficou"

PROVA="versão que não monta é tentada três vezes, sem parar o sistema"
touch nao-monta
lancar 1.4.0
for _ in 1 2 3; do ! atualizar || erro "deveria ter falhado"; grep -q '^npm' "$T/registro" || erro "não tentou"; ! trocou || erro "parou o sistema"; done
atualizar || erro "falhou"; ! grep -q '^npm' "$T/registro" || erro "tentou a quarta vez"; espero 1.3.1 falhou
rm nao-monta

PROVA="mudança nos serviços da máquina entra junto"
echo '# nova' >>infra/servidor/instalar.sh
lancar 1.5.0; atualizar || erro "falhou"; grep -q '^instalar https://exemplo.test 10.0.0.1' "$T/registro" || erro "não preparou a máquina"; espero 1.5.0 em-dia

PROVA="serviço novo com defeito também volta"
cp infra/servidor/instalar.sh "$T/instalar-bom"
# shellcheck disable=SC2016  # quem lê o $T é o roteiro
echo 'touch "$T/maquina/servico-quebrado"' >>infra/servidor/instalar.sh
lancar 1.6.0; ! atualizar || erro "deveria ter falhado"
[ ! -e "$M/servico-quebrado" ] || erro "o serviço com defeito ficou"
espero 1.5.0 falhou
cp "$T/instalar-bom" infra/servidor/instalar.sh

PROVA="imprevisto no meio avisa na tela e não para o sistema"
mv infra/servidor "$T/guardado"
lancar 1.6.1; ! atualizar || erro "deveria ter falhado"; ! trocou || erro "parou o sistema"; espero 1.5.0 falhou
mv "$T/guardado" infra/servidor

PROVA="assinatura de outra chave é recusada"
lancar 1.7.0 "$T/outra.pem"; ! atualizar agora || erro "aceitou"; ! grep -q '^npm' "$T/registro" || erro "montou"; espero 1.5.0 recusada

PROVA="pacote trocado depois de assinado é recusado"
lancar 1.7.1; echo mexido >>"$T/github/download/v1.7.1/sovier-1.7.1.tar.gz"
! atualizar agora || erro "aceitou"; ! grep -q '^npm' "$T/registro" || erro "montou"; espero 1.5.0 falhou

PROVA="versão antiga, mesmo assinada, não entra no lugar da nova"
cp "$T/github/download/v1.1.0"/versao.json* "$T/github/latest/download/"
atualizar agora || erro "falhou"; ! trocou || erro "voltou no tempo"; espero 1.5.0 em-dia

PROVA="sem internet, tenta depois"
touch "$T/sem-internet"; atualizar || erro "falhou"; espero 1.5.0 sem-resposta; rm "$T/sem-internet"

PROVA="guarda só as três últimas versões"
lancar 1.8.0; atualizar || erro "falhou"; lancar 1.9.0; atualizar || erro "falhou"; espero 1.9.0 em-dia
[ "$(find "$M/opt/sovier/versoes" -mindepth 1 -maxdepth 1 | wc -l)" = 3 ] || erro "sobrou versão"
[ -z "$(find "$M/opt/sovier" -maxdepth 1 -name 'baixada-*')" ] || erro "sobrou pasta baixada"

echo "$CERTOS provas certas"
