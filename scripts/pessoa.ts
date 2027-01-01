// Cria uma pessoa ou troca a senha e o PIN dela. A senha e o PIN não aparecem na tela.
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { banco, migrar } from "@/db/conexao";
import { salvarPessoa } from "@/servidor/pessoas";
import { pinFraco } from "@/servidor/pin";

let mudo = false;
const saida = new Writable({
  write(pedaco, codificacao, pronto) {
    if (!mudo) stdout.write(pedaco, codificacao as BufferEncoding);
    pronto();
  },
});
const terminal = createInterface({ input: stdin, output: saida, terminal: true });

async function perguntar(pergunta: string, confere: (r: string) => string | false, escondido = false) {
  for (;;) {
    // A pergunta sai na hora. Só o que for digitado depois fica escondido.
    const espera = terminal.question(pergunta);
    mudo = escondido;
    const resposta = await espera;
    mudo = false;
    if (escondido) stdout.write("\n");
    const problema = confere(resposta.trim());
    if (!problema) return resposta.trim();
    console.log(problema);
  }
}

const chave = process.env.BETTER_AUTH_SECRET;
if (!chave) throw new Error("Falta o BETTER_AUTH_SECRET. Rode npm run preparar.");

const nome = await perguntar("Nome: ", (r) => !r && "Digite o nome.");
const email = await perguntar("E-mail: ", (r) => !/^\S+@\S+\.\S+$/.test(r) && "Digite um e-mail completo.");
const senha = await perguntar("Senha (10 letras ou mais): ", (r) => r.length < 10 && "Senha curta.", true);
await perguntar("Repita a senha: ", (r) => r !== senha && "Não bateu com a primeira.", true);
const pin = await perguntar(
  "PIN de 4 números: ",
  (r) => (!/^\d{4}$/.test(r) && "Use 4 números.") || (pinFraco(r) && "Muito fácil de adivinhar."),
  true,
);
terminal.close();

migrar(banco());
const { nova } = await salvarPessoa(banco(), { nome, email, senha, pin }, chave);
console.log(nova ? `${nome} já pode entrar.` : `Senha e PIN de ${nome} trocados.`);
