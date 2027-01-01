/** O desenho da chave, para botões que já têm o próprio texto. */
export function Pino({ ligado }: { ligado: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-7 w-12 flex-none rounded-full border p-0.75 transition-colors duration-150 ${ligado ? "border-tinta bg-tinta" : "border-[#7d7a72] bg-white"}`}>
      <span className={`size-5 rounded-full transition duration-200 ease-sai motion-reduce:transition-colors ${ligado ? "translate-x-5 bg-white" : "bg-[#7d7a72]"}`} />
    </span>
  );
}

/** Liga e desliga. */
export function Chave({ ligada, nome, mudar, parada }: { ligada: boolean; nome: string; mudar: () => void; parada?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} aria-label={nome} disabled={parada} onClick={mudar} className="grid h-11 w-13 flex-none items-center disabled:opacity-60">
      <Pino ligado={ligada} />
    </button>
  );
}
