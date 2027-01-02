import { quando } from "@/dominio/data";
import type { Situacao, verAtualizacao } from "@/servidor/atualizacao";
import { Atualizar } from "./Atualizar";

const TEXTOS: Record<Situacao, (versao: string, em: string) => { titulo: string; texto: string; botao?: string }> = {
  "em-dia": (_, em) => ({ titulo: "O sistema está em dia", texto: `Última conferida ${em}. Se tiver versão nova, ela fica pronta em uns 5 minutos.`, botao: "Procurar agora" }),
  procurando: () => ({ titulo: "Procurando versão nova", texto: "Pode continuar usando o sistema." }),
  baixando: (v) => ({ titulo: `Preparando a versão ${v}`, texto: "Leva uns 5 minutos. Pode continuar usando o sistema." }),
  pronta: (v) => ({ titulo: `A versão ${v} está pronta`, texto: "Ela entra sozinha depois de 15 minutos sem ninguém usar. Se atualizar agora, o sistema para por alguns segundos e a venda pela metade continua na tela.", botao: "Atualizar agora" }),
  trocando: (v) => ({ titulo: `Entrando na versão ${v}`, texto: "O sistema volta em menos de um minuto. Não precisa fechar a tela." }),
  falhou: (v) => ({ titulo: `A versão ${v} não funcionou`, texto: "O sistema continua na versão de antes e nada se perdeu. Avise quem cuida do sistema.", botao: "Tentar de novo" }),
  recusada: () => ({ titulo: "Uma versão foi recusada", texto: "Ela chegou sem a assinatura de quem cuida do sistema, então não entrou. Avise essa pessoa.", botao: "Procurar de novo" }),
  "sem-resposta": () => ({ titulo: "Não deu para procurar versão nova", texto: "O sistema funciona normalmente e tenta de novo sozinho em 10 minutos.", botao: "Procurar agora" }),
};

function Novidades({ titulo, lista }: { titulo: string; lista: string[] }) {
  return (
    <div>
      <h3 className="font-bold">{titulo}</h3>
      <ul className="mt-1.5 grid max-w-[65ch] list-disc gap-1 pl-5 marker:text-cinza">
        {lista.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

export function Atualizacoes({ dados }: { dados: ReturnType<typeof verAtualizacao> }) {
  const { atual } = dados;
  const s = dados.situacao && TEXTOS[dados.situacao](dados.versao, quando(dados.em));
  return (
    <section className="grid gap-5">
      <div>
        <h2 className="text-[17px] font-bold">Atualizações</h2>
        {s && <p className="mt-0.75 text-cinza">As versões novas chegam e entram sozinhas.</p>}
      </div>
      <div className="grid gap-4 border-y border-linha py-5">
        <div role="status">
          <b className="block">{s ? s.titulo : "Atualização automática desligada"}</b>
          <p className="mt-0.5 max-w-[65ch] text-cinza">{s ? s.texto : "Este computador não recebe versões novas sozinho."}</p>
        </div>
        {dados.situacao && dados.novidades.length > 0 && <Novidades titulo="O que vai mudar" lista={dados.novidades} />}
        {s && <Atualizar andando={!s.botao} nome={s.botao ?? ""} />}
      </div>
      <div className="grid gap-3">
        <p>
          <b>Versão em uso:</b> {atual.versao}
        </p>
        {atual.novidades.length > 0 && <Novidades titulo="O que mudou nesta versão" lista={atual.novidades} />}
      </div>
    </section>
  );
}
