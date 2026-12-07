"use client";
// Categoria e conta para lançar um boleto (ex.: Serviços e sistemas › Sistema de ponto).
import { CATEGORIAS, MERCADORIA } from "@/lib/categorias";

export function EscolherCategoria({ categoria, conta, onChange }: { categoria: string; conta: string; onChange: (categoria: string, conta: string) => void }) {
  const contas = CATEGORIAS.find(([c]) => c === categoria)?.[1] ?? [];
  const lista = conta && !contas.includes(conta) ? [conta, ...contas] : contas;
  return (
    <>
      <select value={categoria} onChange={(e) => onChange(e.target.value, "")} aria-label="Categoria">
        {CATEGORIAS.map(([c]) => <option key={c} value={c}>{c}</option>)}
      </select>
      {categoria !== MERCADORIA && lista.length > 0 && (
        <select value={conta} onChange={(e) => onChange(categoria, e.target.value)} aria-label="Conta">
          <option value="">Conta (opcional)</option>
          {lista.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      )}
    </>
  );
}
