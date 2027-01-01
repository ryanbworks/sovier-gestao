import { Avisos } from "@/componentes/Avisos";
import { BarraDoCelular, Menu } from "@/componentes/Menu";
import { Topo } from "@/componentes/Topo";
import { banco } from "@/db/conexao";
import { caixaAberto, esperadoNaGaveta } from "@/dominio/caixa";
import { contarAlertas } from "@/dominio/produtos";
import { exigirPessoa } from "@/servidor/sessao";

export default async function LayoutDoSistema({ children }: LayoutProps<"/">) {
  const pessoa = await exigirPessoa();
  const aberto = caixaAberto(banco());
  return (
    <Avisos>
      <div className="md:grid md:min-h-dvh md:grid-cols-[224px_minmax(0,1fr)] print:block print:min-h-0">
        <Menu nome={pessoa.nome} alertas={contarAlertas(banco())} />
        <div className="min-w-0 max-md:pb-[calc(84px+env(safe-area-inset-bottom))] print:pb-0">
          <Topo caixa={aberto ? esperadoNaGaveta(banco(), aberto) : null} />
          {children}
        </div>
        <BarraDoCelular />
      </div>
    </Avisos>
  );
}
