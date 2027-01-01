export function Avatar({ nome }: { nome: string }) {
  return (
    <form action="/sair" method="post" className="md:hidden">
      <button aria-label={`${nome}. Trocar de pessoa`} className="grid size-11 place-items-center rounded-full bg-tinta font-bold text-white">
        {nome[0]}
      </button>
    </form>
  );
}
