// Sistema vazio: mostra o link da primeira pessoa. Depois, cadastra outra ou reseta o acesso dela e mostra o link para ela criar a senha e o PIN.
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { eq } from "drizzle-orm";
import { banco, migrar } from "@/db/conexao";
import { user } from "@/db/schema";
import { ErroDaLoja } from "@/dominio/erro";
import { desligarCodigo } from "@/servidor/codigo";
import { cadastrarPessoa, DIAS_DO_CONVITE, linkDaPrimeira, resetarAcesso, semNinguem } from "@/servidor/pessoas";

const chave = process.env.BETTER_AUTH_SECRET;
if (!chave || !process.env.BETTER_AUTH_URL) throw new Error("Faltam as chaves do .env. Rode npm run preparar.");
migrar(banco());
if (semNinguem(banco())) {
  console.log(`\nO sistema ainda não tem ninguém. Mande este link só para quem vai ser a primeira pessoa:\n\n${linkDaPrimeira(chave)}\n\nEle para de funcionar assim que ela se cadastrar.\n`);
  process.exit();
}
const terminal = createInterface({ input: stdin, output: stdout });

const pessoas = banco().select().from(user).all();
console.log(`\nJá cadastradas:\n${pessoas.map((p, i) => `  ${i + 1}. ${p.name}${p.ativo ? "" : " (sem acesso)"}`).join("\n")}\n`);
const escolha = (await terminal.question("Número de quem vai resetar, ou Enter para cadastrar outra: ")).trim();

try {
  let link: string;
  if (escolha) {
    const pessoa = pessoas[Number(escolha) - 1];
    if (!pessoa) throw new ErroDaLoja("Esse número não está na lista. Nada mudou.");
    const sim = (await terminal.question(`A senha e o PIN de ${pessoa.name} param de valer agora. Continuar? (s/n) `)).trim().toLowerCase();
    if (!sim.startsWith("s")) throw new ErroDaLoja("Nada mudou.");
    banco().update(user).set({ ativo: true }).where(eq(user.id, pessoa.id)).run();
    // Quem cuida do servidor usa isto também quando ela perde o celular.
    desligarCodigo(banco(), pessoa.id);
    link = resetarAcesso(banco(), pessoa.id);
  } else {
    const nome = await terminal.question("Nome: ");
    link = cadastrarPessoa(banco(), { nome, email: await terminal.question("E-mail: ") });
  }
  console.log(`\nMande este link só para ela. Vale por ${DIAS_DO_CONVITE} dias e funciona uma vez:\n\n${link}\n`);
} catch (erro) {
  if (!(erro instanceof ErroDaLoja)) throw erro;
  console.log(erro.message);
  process.exitCode = 1;
}
terminal.close();
