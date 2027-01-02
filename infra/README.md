# Servidor do Sovier Gestão

O sistema roda em uma máquina Linux só dele: hoje, um container no Proxmox. Os endereços da rede ficam em `infra/config.env`, que não vai
para o GitHub. O modelo é [config.example.env](config.example.env).

Os comandos `infra/*.sh` rodam no PC (Git Bash). Os outros rodam no shell do Proxmox. Nos exemplos, o container é o 117.

## Dia a dia

| Quero | Comando |
|---|---|
| Lançar uma versão | `./infra/lancar.sh 1.1.0 "O que mudou"` (a loja baixa e instala sozinha) |
| Instalar já a versão lançada | Configurações, Atualizações, ou `pct exec 117 -- /usr/local/bin/sovier-atualizar agora` |
| Ver o que a atualização fez | `pct exec 117 -- journalctl -u sovier-atualizar -n 50` |
| Publicar o último commit sem lançar | `./infra/publicar.sh` (uns 4 minutos; o sistema segue no ar e para só alguns segundos na troca) |
| Pegar o link da primeira pessoa (sistema vazio), ou resetar o acesso se ninguém conseguir entrar. Mostra um link para ela criar a senha e o PIN (no dia a dia, use Configurações) | `pct exec 117 -- /usr/local/bin/sovier-pessoa` |
| Ver se o backup está bom | `pct exec 117 -- cat /backup/conferencia.txt` |
| Conferir o backup agora | `pct exec 117 -- systemctl start sovier-conferir` |
| Ver o que o sistema registrou | `pct exec 117 -- journalctl -u sovier -n 50` |
| Ver quem tentou entrar e não conseguiu | `pct exec 117 -- journalctl -u sovier -g 'Entrada recusada' -n 50` |
| Atualizar os programas do container | `./infra/configurar.sh` (pode rodar de novo sem medo) |

Se a versão nova não abrir, a anterior volta sozinha. As três últimas ficam guardadas.

Quem está com a tela aberta pode continuar: a página recarrega sozinha quando precisa, sem perder a venda. Isso depende de
`/etc/sovier/chave-das-telas`, que nasce na primeira publicação e é a mesma em todas as versões.

## Atualização automática

1. `lancar.sh` marca a versão, envia para o GitHub e espera a conferência passar. Só então assina o pacote e lança.
2. A cada 10 minutos a máquina da loja procura versão nova, confere a assinatura e monta, com o sistema no ar.
3. Depois de 15 minutos sem ninguém usar, ela troca. O sistema para por alguns segundos.
4. Se a nova não abrir, volta a anterior, com o banco de antes da troca, e espera a próxima versão. Quem usa vê isso em Configurações, Atualizações.

O texto das novidades aparece para quem usa a loja. Mudança em `infra/servidor` também entra sozinha.

**A chave de lançamento** fica em `~/.sovier/lancamento.pem`, fora do projeto. Guarde uma cópia em lugar seguro: quem tem a
chave pode instalar qualquer coisa na loja. Se ela se perder, crie outra e rode `./infra/configurar.sh` uma vez.

```bash
mkdir -p ~/.sovier && openssl genpkey -algorithm ed25519 -out ~/.sovier/lancamento.pem
openssl pkey -in ~/.sovier/lancamento.pem -pubout -out infra/servidor/lancamento.pub
```

A simulação de versões boas, com defeito e adulteradas roda com `bash testes/infra/atualizador.sh`.

## Segurança

- O container só aceita conexão de `TUNEL`, o endereço com que o cloudflared chega até ele. Abrir pelo IP da rede não funciona, de propósito.
- O container não tem SSH nem envio de e-mail. Quem cuida dele entra pelo Proxmox.
- As correções de segurança do Debian entram sozinhas todo dia. `configurar.sh` atualiza o resto.
- Depois de 10 senhas erradas para o mesmo e-mail em 15 minutos, aparelho desconhecido espera. Quem já usa o sistema não é afetado.
- Cada página só roda o que veio do próprio sistema (`src/proxy.ts`).

## Backup

| O que | Quando | Onde |
|---|---|---|
| Banco (Litestream) | A cada mudança, em segundos. Guarda 30 dias | Outro disco |
| Fotos | A cada 10 minutos | Outro disco |
| Container inteiro (Proxmox) | Todo dia às 22:30 | Outro disco |

Todo dia às 5h, `sovier-conferir` restaura a cópia em uma pasta temporária, compara com o sistema e escreve o resultado
em `/backup/conferencia.txt`.

**Falta a cópia fora da casa.** Os discos estão no mesmo servidor: roubo, incêndio ou raio levam os dois.

## Restaurar

```bash
pct exec 117 -- /usr/local/bin/sovier-restaurar                      # o mais recente
pct exec 117 -- /usr/local/bin/sovier-restaurar "2027-01-15 14:30"   # como estava nessa hora
```

O que estava no ar não é apagado: fica em `/var/lib/sovier.antes-*` e `/backup/banco.antes-*`.

**Perdi o container.** Restaure a última cópia pelo Proxmox com o mesmo número e rode `sovier-restaurar` para trazer o que
aconteceu depois dela. Até lá o sistema não abre, de propósito: ligar com o banco antigo gravaria o passado por cima do
backup.

```bash
pct restore 117 /mnt/pve/hdd-500gb/dump/vzdump-lxc-117-DATA.tar.zst --storage hdd-1tb
pct start 117
pct exec 117 -- /usr/local/bin/sovier-restaurar
```

**O disco de backup morreu.** O container não liga sem a pasta `/backup`. Tire a ligação, ligue e ponha um disco novo:

```bash
pct set 117 --delete mp0
pct start 117
```

## Começar em outro servidor

```bash
cp infra/config.example.env infra/config.env   # ajuste os endereços
./infra/criar-container.sh
./infra/publicar.sh
```

Depois, no painel da Cloudflare, aponte o endereço para `http://IP-DO-CONTAINER:3000` no túnel.

## Testado em 31/12/2026

- Desligar o container na força com vendas entrando: nenhuma venda confirmada se perdeu, e tudo voltou sozinho.
- Perder todos os dados: vendas e fotos voltaram iguais.
- Voltar para uma hora específica: números iguais aos daquele momento.
- Restaurar a cópia do Proxmox em outro container: abriu com os mesmos dados.
- Ligar com um banco antigo: o sistema se recusou a abrir, e a restauração trouxe as vendas do dia inteiro.
- Publicar uma versão com defeito: voltou para a anterior.
