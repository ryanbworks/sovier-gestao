"use client";

import { useRouter } from "next/navigation";

export function OutroMes({ meses, atual }: { meses: { mes: string; nome: string }[]; atual: string }) {
  const router = useRouter();
  const ligado = meses.some((m) => m.mes === atual);
  return (
    <select
      aria-label="Outro mês"
      value={ligado ? atual : ""}
      onChange={(e) => e.target.value && router.push(`/relatorios?periodo=${e.target.value}`, { scroll: false })}
      className={`campo w-auto pl-4 text-sm font-semibold ${ligado ? "border-tinta" : ""}`}
    >
      <option value="">Outro mês</option>
      {meses.map((m) => (
        <option key={m.mes} value={m.mes}>
          {m.nome}
        </option>
      ))}
    </select>
  );
}
