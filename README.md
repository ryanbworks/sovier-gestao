# Sovier Gestão

Sistema interno de estoque e vendas da Loja Sovier, para usar no computador do balcão e no celular.

**Stack:** Next.js 16, TypeScript, Tailwind 4, SQLite (better-sqlite3) com Drizzle, Better Auth e sharp.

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

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o sistema em modo de desenvolvimento |
| `npm run checar` | Confere tipos, padrões e testes |
| `npm run build` e `npm run e2e` | Monta o sistema e testa as telas em um navegador |
| `npm run db:gerar` | Gera a migração depois de mudar `src/db/schema.ts` |
| `npm run db:migrar` | Aplica as migrações no banco |

## Servidor

Instalação no Proxmox, publicação, backup e restauração: [infra/README.md](infra/README.md).

## Pastas

- `src/app`: telas
- `src/componentes`: partes visuais
- `src/dominio`: regras de negócio, sem depender de tela
- `src/db`: tabelas e conexão
- `migracoes`: histórico do banco
- `infra`: instalação e backup no servidor
- `dados`: banco e fotos (fica só no computador)
