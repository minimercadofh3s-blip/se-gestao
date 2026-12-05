"use client";
// Escolha do mês (Compras › Notas fiscais › Por mês): ao trocar, abre as notas daquele mês.
import { useRouter } from "next/navigation";

export function SeletorMes({ meses, atual, base }: { meses: { valor: string; rotulo: string }[]; atual: string; base: string }) {
  const router = useRouter();
  return (
    <select value={atual} onChange={(e) => router.push(`${base}${e.target.value}`, { scroll: false })} aria-label="Mês"
      style={{ minHeight: 40, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px", fontSize: 15, fontWeight: 600, background: "#fff", maxWidth: "100%" }}>
      {meses.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
    </select>
  );
}
