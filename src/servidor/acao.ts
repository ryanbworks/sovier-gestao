import "server-only";
import { revalidatePath } from "next/cache";
import { ErroDaLoja } from "@/dominio/erro";
import { exigirPessoa } from "./sessao";

type Feito<T> = (T & { erro?: undefined }) | { erro: string };

/** `atualizar: false` é para a ação que leva a outra tela: quem chamou atualiza ao chegar lá. */
type Opcoes = { atualizar?: boolean };

/** Toda ação das telas passa por aqui: exige a pessoa, faz, atualiza as telas e traduz o que deu errado. */
export async function tentar<T extends object>(fazer: (pessoa: { id: string; nome: string }) => T | Promise<T>, { atualizar = true }: Opcoes = {}): Promise<Feito<T>> {
  const pessoa = await exigirPessoa();
  try {
    const feito = await fazer(pessoa);
    if (atualizar) revalidatePath("/", "layout");
    return feito;
  } catch (erro) {
    if (erro instanceof ErroDaLoja) return { erro: erro.message };
    console.error(erro);
    return { erro: "Não deu para registrar agora. Tente de novo." };
  }
}
