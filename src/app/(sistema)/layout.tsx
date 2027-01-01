import { Avisos } from "@/componentes/Avisos";
import { BarraDoCelular, Menu } from "@/componentes/Menu";
import { Topo } from "@/componentes/Topo";
import { exigirPessoa } from "@/servidor/sessao";

export default async function LayoutDoSistema({ children }: LayoutProps<"/">) {
  const pessoa = await exigirPessoa();
  return (
    <Avisos>
      <div className="md:grid md:min-h-dvh md:grid-cols-[224px_minmax(0,1fr)]">
        <Menu nome={pessoa.nome} />
        <div className="min-w-0 max-md:pb-[calc(84px+env(safe-area-inset-bottom))]">
          <Topo />
          {children}
        </div>
        <BarraDoCelular />
      </div>
    </Avisos>
  );
}
