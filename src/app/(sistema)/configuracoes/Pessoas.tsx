"use client";

import { useState, type ReactNode } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Copiar } from "@/componentes/Copiar";
import { useEnviar } from "@/componentes/enviar";
import { Icone } from "@/componentes/Icone";
import { desligarCodigoDe, ligarOuDesligar, mudarSenhaOuPin, novaPessoa, novoLink } from "./acoes";

type Pessoa = { id: string; nome: string; email: string; ativo: boolean; visto: string; codigo: boolean; semAcesso: boolean };
type Aberto = { id: string; o: "acesso" | "situacao" | "codigo" } | { id: "nova"; o: "nova" } | null;

export function Pessoas({ pessoas, eu, dias }: { pessoas: Pessoa[]; eu: string; dias: number }) {
  const [aberto, setAberto] = useState<Aberto>(null);
  /** O link só aparece agora: no banco ele não fica guardado. */
  const [pronto, setPronto] = useState<Pronto | null>(null);
  const fechar = () => setAberto(null);
  return (
    <>
      {pronto && <LinkPronto key={pronto.link} {...pronto} dias={dias} fechar={() => setPronto(null)} />}
      <ul className="border-b border-linha">
        {pessoas.map((p) => {
          const abrir = (o: "acesso" | "situacao" | "codigo") => setAberto(aberto?.id === p.id && aberto.o === o ? null : { id: p.id, o });
          return (
            <li key={p.id} className="border-t border-linha py-3.25">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
                <span aria-hidden="true" className={`grid size-10 flex-none place-items-center rounded-full font-bold ${p.ativo ? "bg-tinta text-white" : "bg-selo text-cinza"}`}>
                  {p.nome[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <b>{p.nome}</b>
                  <div className="text-cinza max-md:text-sm">{p.ativo ? p.visto : "Sem acesso"}</div>
                </div>
                <div className="flex flex-wrap gap-1.5 max-md:w-full">
                  {(p.id === eu || p.ativo) && (
                    <button type="button" aria-expanded={aberto?.id === p.id && aberto.o === "acesso"} onClick={() => abrir("acesso")} className="chip min-h-11">
                      {p.id === eu ? "Trocar PIN ou senha" : p.semAcesso ? "Novo link" : "Resetar senha e PIN"}
                    </button>
                  )}
                  {p.id !== eu && p.codigo && (
                    <button type="button" aria-expanded={aberto?.id === p.id && aberto.o === "codigo"} onClick={() => abrir("codigo")} className="chip min-h-11">
                      Desligar código
                    </button>
                  )}
                  {p.id !== eu && (
                    <button type="button" aria-expanded={aberto?.id === p.id && aberto.o === "situacao"} onClick={() => abrir("situacao")} className="chip min-h-11">
                      {p.ativo ? "Tirar acesso" : "Devolver acesso"}
                    </button>
                  )}
                </div>
              </div>
              {aberto?.id === p.id && aberto.o === "acesso" && p.id === eu && <TrocarAcesso fechar={fechar} />}
              {aberto?.id === p.id && aberto.o === "acesso" && p.id !== eu && (
                <Confirmar
                  texto={
                    p.semAcesso
                      ? `O link anterior para de valer, e você manda este para ${p.nome}.`
                      : `A senha e o PIN de ${p.nome} param de valer agora, em todos os aparelhos. Você manda um link, e ela cria outros.`
                  }
                  botao={p.semAcesso ? "Novo link" : "Resetar senha e PIN"}
                  acao={(meuPin) => novoLink(p.id, meuPin)}
                  aoFazer={({ link }) => setPronto({ nome: p.nome, link })}
                  fechar={fechar}
                />
              )}
              {aberto?.id === p.id && aberto.o === "situacao" && (
                <Confirmar
                  texto={p.ativo ? `${p.nome} sai de todos os aparelhos e não entra mais. O que ela já fez continua com o nome dela.` : `${p.nome} volta a entrar com a senha e o PIN que já tinha.`}
                  botao={p.ativo ? "Tirar acesso" : "Devolver acesso"}
                  acao={(meuPin) => ligarOuDesligar({ pessoaId: p.id, ativo: !p.ativo, meuPin })}
                  feito={p.ativo ? `${p.nome} está sem acesso` : `${p.nome} voltou a ter acesso`}
                  fechar={fechar}
                />
              )}
              {aberto?.id === p.id && aberto.o === "codigo" && (
                <Confirmar
                  texto={`Use se ${p.nome} perdeu o celular. Ela volta a entrar em aparelho novo só com a senha, até ligar o código de novo.`}
                  botao="Desligar código"
                  acao={(meuPin) => desligarCodigoDe(p.id, meuPin)}
                  feito={`Código de ${p.nome} desligado`}
                  fechar={fechar}
                />
              )}
            </li>
          );
        })}
      </ul>
      {aberto?.o === "nova" ? (
        <Nova fechar={fechar} aoFazer={setPronto} />
      ) : (
        <button type="button" onClick={() => setAberto({ id: "nova", o: "nova" })} className="botao botao-linha mt-2 justify-self-start">
          <Icone nome="mais" tamanho={18} />
          Nova pessoa
        </button>
      )}
    </>
  );
}

type Pronto = { nome: string; link: string };

function LinkPronto({ nome, link, dias, fechar }: Pronto & { dias: number; fechar: () => void }) {
  const mensagem = `Oi, ${nome}! Este é o seu acesso ao Sovier Gestão. Abra o link e crie a sua senha e o seu PIN. Ele vale por ${dias} dias e só funciona uma vez, então não passe para ninguém.\n\n${link}`;
  return (
    <section aria-labelledby="link-pronto" className="surge mb-3 grid gap-4 border border-linha bg-painel p-4.5">
      <div className="grid gap-1">
        <h3 id="link-pronto" className="font-bold">
          Link de {nome} pronto
        </h3>
        <p className="max-w-[60ch]">Mande só para ela. {nome} abre, cria a senha e o PIN e já entra. O link vale por {dias} dias, funciona uma vez e não aparece de novo depois que você fechar aqui.</p>
      </div>
      <input readOnly aria-label={`Link de ${nome}`} value={link} onFocus={(e) => e.target.select()} className="campo" />
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noreferrer" className="botao botao-cheio">
          <Icone nome="conversa" tamanho={18} />
          Mandar no WhatsApp
        </a>
        <Copiar texto={link} nome="Copiar link" feito="Link copiado" />
        <button type="button" onClick={fechar} className="botao botao-limpo">
          Fechar
        </button>
      </div>
    </section>
  );
}

const soNumeros = (texto: string) => texto.replace(/\D/g, "").slice(0, 4);

function Pin({ nome, valor, mudar, ajuda, autoFocus }: { nome: string; valor: string; mudar: (v: string) => void; ajuda?: string; autoFocus?: boolean }) {
  return (
    <label className="rotulo">
      {nome}
      <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus={autoFocus} value={valor} onChange={(e) => mudar(soNumeros(e.target.value))} className="campo" />
      {ajuda && <span className="font-normal text-cinza">{ajuda}</span>}
    </label>
  );
}

function Quadro({ rotulo, erro, enviando, botao, fechar, aoEnviar, children }: { rotulo: string; erro: string; enviando: boolean; botao: string; fechar: () => void; aoEnviar: () => void; children: ReactNode }) {
  return (
    <form
      aria-label={rotulo}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        aoEnviar();
      }}
      className="surge mt-3 grid gap-4 bg-painel p-4.5"
    >
      {children}
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={enviando} className="botao botao-cheio max-md:flex-1">
          {enviando ? "Salvando" : botao}
        </button>
        <button type="button" onClick={fechar} className="botao botao-limpo">
          Voltar
        </button>
      </div>
    </form>
  );
}

function TrocarAcesso({ fechar }: { fechar: () => void }) {
  const { erro, enviando, enviar } = useEnviar();
  const [pin, setPin] = useState("");
  const [senha, setSenha] = useState("");
  const [meuPin, setMeuPin] = useState("");
  return (
    <Quadro
      rotulo="Trocar o meu acesso"
      botao="Salvar"
      erro={erro}
      enviando={enviando}
      fechar={fechar}
      aoEnviar={() =>
        enviar(
          () => mudarSenhaOuPin({ senha, pin, meuPin }),
          // Quem troca o próprio acesso entra de novo com ele.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a recarga completa é de propósito
          () => window.location.assign("/entrar"),
        )
      }
    >
      <p>Preencha o que quer trocar. Depois você entra de novo com o acesso novo.</p>
      <div className="grid gap-4 md:grid-cols-3">
        <Pin nome="PIN novo" valor={pin} mudar={setPin} ajuda="4 números" />
        <label className="rotulo">
          Senha nova
          <input type="password" autoComplete="new-password" maxLength={128} value={senha} onChange={(e) => setSenha(e.target.value)} className="campo" />
          <span className="font-normal text-cinza">10 letras ou mais</span>
        </label>
        <Pin nome="Seu PIN atual" valor={meuPin} mudar={setMeuPin} ajuda="Para confirmar que é você" />
      </div>
    </Quadro>
  );
}

type Feito<T> = (T & { erro?: undefined }) | { erro: string };

function Confirmar<T extends object>({ texto, botao, acao, feito, aoFazer, fechar }: { texto: string; botao: string; acao: (meuPin: string) => Promise<Feito<T>>; feito?: string; aoFazer?: (r: T) => void; fechar: () => void }) {
  const avisar = useAviso();
  const { erro, enviando, enviar } = useEnviar();
  const [meuPin, setMeuPin] = useState("");
  return (
    <Quadro
      rotulo={botao}
      botao={botao}
      erro={erro}
      enviando={enviando}
      fechar={fechar}
      aoEnviar={() =>
        enviar(() => acao(meuPin), (r) => {
          if (feito) avisar({ texto: feito });
          aoFazer?.(r);
          fechar();
        })
      }
    >
      <p className="max-w-[60ch]">{texto}</p>
      <div className="md:w-60">
        <Pin nome="Seu PIN" valor={meuPin} mudar={setMeuPin} autoFocus />
      </div>
    </Quadro>
  );
}

function Nova({ fechar, aoFazer }: { fechar: () => void; aoFazer: (p: Pronto) => void }) {
  const { erro, enviando, enviar } = useEnviar();
  const [d, setD] = useState({ nome: "", email: "", meuPin: "" });
  const por = (mudanca: Partial<typeof d>) => setD({ ...d, ...mudanca });
  return (
    <Quadro
      rotulo="Nova pessoa"
      botao="Cadastrar pessoa"
      erro={erro}
      enviando={enviando}
      fechar={fechar}
      aoEnviar={() =>
        enviar(() => novaPessoa(d), ({ link }) => {
          aoFazer({ nome: d.nome.trim(), link });
          fechar();
        })
      }
    >
      <div className="grid gap-1">
        <h3 className="font-bold">Nova pessoa</h3>
        <p className="max-w-[60ch]">Você recebe um link para mandar. A própria pessoa cria a senha e o PIN.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="rotulo">
          Nome
          <input value={d.nome} maxLength={40} autoComplete="off" autoFocus onChange={(e) => por({ nome: e.target.value })} className="campo" />
        </label>
        <label className="rotulo">
          E-mail
          <input type="email" value={d.email} maxLength={120} autoComplete="off" onChange={(e) => por({ email: e.target.value })} className="campo" />
        </label>
        <Pin nome="Seu PIN" valor={d.meuPin} mudar={(meuPin) => por({ meuPin })} ajuda="Para confirmar que é você" />
      </div>
    </Quadro>
  );
}
