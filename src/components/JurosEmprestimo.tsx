"use client";
// Parcela de empréstimo em Boletos: informar quanto dela é juros (DRE › despesas financeiras); o resto é amortização.
import { useState, useTransition } from "react";
import { salvarJuros } from "@/app/(sistema)/boletos/acoes";

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function JurosEmprestimo({ id, valor, juros }: { id: string; valor: number; juros: number }) {
  const [aberto, setAberto] = useState(false);
  const [v, setV] = useState(juros ? fmt(juros) : "");
  const [erro, setErro] = useState("");
  const [salvando, salvar] = useTransition();
  if (!aberto) return (
    <button type="button" className={"dda-btn" + (juros ? " on" : "")} onClick={() => setAberto(true)}
      title="Separar juros (despesa) e amortização (dívida)">
      {juros ? `Juros R$ ${fmt(juros)} · amortização R$ ${fmt(valor - juros)}` : "Informar juros da parcela"}
    </button>
  );
  return (
    <span className="juros-emp">
      <label>Juros desta parcela (R$)<input value={v} onChange={(e) => { setV(e.target.value); setErro(""); }} inputMode="decimal" placeholder="Ex.: 98,40" autoFocus /></label>
      <button type="button" className="btn" disabled={salvando} onClick={() => salvar(async () => { const r = await salvarJuros(id, v); if (r.ok) setAberto(false); else setErro(r.erro ?? "Erro"); })}>{salvando ? "…" : "Salvar"}</button>
      <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      {erro && <small className="dda-erro">{erro}</small>}
    </span>
  );
}
