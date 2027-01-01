/** Liga e desliga. */
export function Chave({ ligada, nome, mudar, parada }: { ligada: boolean; nome: string; mudar: () => void; parada?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} aria-label={nome} disabled={parada} onClick={mudar} className="grid h-11 w-13 flex-none items-center disabled:opacity-60">
      <span aria-hidden="true" className={`flex h-7 w-12 rounded-full border p-0.75 ${ligada ? "justify-end border-tinta bg-tinta" : "border-[#7d7a72] bg-white"}`}>
        <span className={`size-5 rounded-full ${ligada ? "bg-white" : "bg-[#7d7a72]"}`} />
      </span>
    </button>
  );
}
