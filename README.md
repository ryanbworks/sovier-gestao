# Sovier Gestão

[![Conferir](https://github.com/ryanbworks/sovier-gestao/actions/workflows/conferir.yml/badge.svg)](https://github.com/ryanbworks/sovier-gestao/actions/workflows/conferir.yml)

Sistema de estoque, vendas e caixa que fiz para a loja de roupas de uma amiga. Funciona no computador do balcão e no celular.

![Venda com duas peças e pagamento em Pix](docs/telas/venda.jpg)

> As telas usam dados de exemplo. Clientes, preços e vendas são inventados.

## O problema

A loja não tinha controle de estoque. Para responder "tem no tamanho dela?", era preciso ir até a arara. O sistema dá essa resposta na hora e registra quem vendeu, quando e por quanto.

## O que ele faz

- **Produtos:** foto, cor, tamanho, custo, preço e busca por tamanho disponível.
- **Estoque:** entrada, saída e ajuste com motivo, alerta de mínimo e etiqueta com código de barras.
- **Venda:** leitor de código ou câmera do celular, pagamento dividido, troco e comprovante.
- **Caixa:** abertura, sangria, suprimento e fechamento com a diferença registrada.
- **Pedidos:** da separação até a entrega, com mensagem pronta para o WhatsApp.
- **Troca e devolução:** pelo valor que a cliente pagou, já com o desconto.
- **Relatórios:** resumo por período e limite anual do MEI.

![Pedidos com a etapa de cada um e a mensagem para a cliente](docs/telas/pedidos.jpg)

<p align="center">
  <img src="docs/telas/celular-produtos.jpg" width="30%" alt="Produtos com o estoque de cada tamanho no celular">
  <img src="docs/telas/celular-venda.jpg" width="30%" alt="Nova venda no celular">
  <img src="docs/telas/celular-pedidos.jpg" width="30%" alt="Pedidos no celular">
</p>

## Decisões que valem a leitura

| Situação | Como o sistema resolve | Onde |
|---|---|---|
| Duas pessoas vendem a mesma última peça | A venda é uma transação só, e o banco recusa saldo negativo. A segunda recebe um aviso | [vendas.ts](src/dominio/vendas.ts) |
| A internet cai depois de "Concluir" | Cada envio leva um número próprio. Repetir devolve a mesma venda | [vendas.ts](src/dominio/vendas.ts) |
| O preço muda com a venda aberta | O servidor refaz a conta e para se o total for outro | [vendas.ts](src/dominio/vendas.ts) |
| O backup existe, mas não funciona | Todo dia o servidor restaura a cópia e compara com o sistema | [sovier-conferir](infra/servidor/sovier-conferir) |
| A versão nova não abre | A anterior volta sozinha | [trocar-versao.sh](infra/servidor/trocar-versao.sh) |
| Quem lança não está na loja | A máquina busca a versão nova, confere a assinatura e troca quando ninguém está usando | [sovier-atualizar](infra/servidor/sovier-atualizar) |

As outras, com o motivo de cada uma, estão em [docs/DECISOES.md](docs/DECISOES.md).

## Como funciona

```mermaid
flowchart LR
  loja([Balcão e celular]) -->|HTTPS| cf[Cloudflare]
  subgraph casa["Servidor Proxmox"]
    tunel[cloudflared] --> app["Next.js<br/>container LXC"]
    app --> banco[(SQLite)]
    banco -->|Litestream, em segundos| copia[(Outro disco)]
    copia -->|restaura e confere todo dia| app
  end
  tunel -->|conexão de saída| cf
```

**Tecnologias:** Next.js 16, React 19, TypeScript, Tailwind 4, SQLite com Drizzle, Better Auth, Vitest e Playwright.

SQLite basta porque no máximo três pessoas usam o sistema ao mesmo tempo. É um arquivo só, fácil de copiar e de restaurar.

## Rodar no PC

Precisa do Node 24 ou mais novo.

```bash
npm install
npm run preparar     # cria o .env com uma chave aleatória
npm run db:exemplo   # cria o banco com peças e pessoas de exemplo
npm run dev          # http://localhost:3000
```

Os acessos de exemplo estão em [exemplos/pessoas.ts](exemplos/pessoas.ts). Eles só servem para desenvolvimento.

Para começar com o banco vazio, no lugar de `db:exemplo`:

```bash
npm run db:migrar
npm run pessoa       # mostra o link para a pessoa criar a senha e o PIN
```

| Comando | O que faz |
|---|---|
| `npm run checar` | Confere tipos, padrões e testes |
| `npm run build` e `npm run e2e` | Monta o sistema e testa as telas em um navegador |
| `npm run db:gerar` | Gera a migração depois de mudar `src/db/schema.ts` |

A cada envio, o GitHub Actions roda os testes das regras, os percursos no navegador (computador e celular) e a montagem.

## Pastas

- `src/app`: telas
- `src/componentes`: partes visuais
- `src/dominio`: regras de negócio, sem depender de tela
- `src/db` e `migracoes`: tabelas e histórico do banco
- `src/servidor`: acesso, sessão e fotos
- `testes`: regras e percursos no navegador
- `infra`: instalação, publicação e backup ([guia](infra/README.md))

## Limites e próximos passos

- A loja já usa o sistema no dia a dia.
- Não emite nota fiscal.
- O backup fica em outro disco do mesmo servidor. Falta a cópia fora de casa.
- Falta testar com a impressora de etiquetas e o leitor que a loja escolher.

## Uso

O código está aqui para leitura e estudo. O nome Sovier, o logotipo e as fotos são da loja.

<details>
<summary>🇺🇸 English</summary>

<br>

Inventory, point-of-sale and cash register system I built for a friend's clothing store. It runs on the counter computer and on phones. Two people can't sell the same last item, a retry after a dropped connection doesn't create a second sale, and the server restores and checks its own backup every day. Built with Next.js, TypeScript and SQLite, tested with Vitest and Playwright, and hosted on my Proxmox server.

</details>
