import { unstable_isUnrecognizedActionError } from "next/navigation";

/** O que dizer quando a ação não voltou. Tela aberta antes de uma atualização pode pedir algo que não existe mais. */
export const semResposta = (erro: unknown, semConexao = "Sem conexão com o sistema. Tente de novo.") =>
  unstable_isUnrecognizedActionError(erro) ? "O sistema foi atualizado. Recarregue a página e tente de novo." : semConexao;
