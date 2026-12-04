"use client";
// Calculadora de férias: 30 dias, ou 20 dias + venda de 10 (abono).
import { useState } from "react";
import { brl } from "@/lib/formato";
import { calcularFerias } from "@/lib/rescisao";

export function CalcFerias({ pessoas }: { pessoas: { nome: string; rem: number }[] }) {
  const [nome, setNome] = useState(pessoas[0]?.nome ?? "");
  const [vender, setVender] = useState(false);
  const p = pessoas.find((x) => x.nome === nome);
  if (!p) return null;
  const r = calcularFerias(p.rem, vender);
  return (
    <>
      <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
        <label className="campo"><span>Funcionário</span><select value={nome} onChange={(e) => setNome(e.target.value)}>{pessoas.map((x) => <option key={x.nome}>{x.nome}</option>)}</select></label>
        <label className="campo"><span>Como vai tirar</span>
          <select value={vender ? "20" : "30"} onChange={(e) => setVender(e.target.value === "20")}><option value="30">30 dias de descanso</option><option value="20">20 dias + vender 10 (abono)</option></select>
        </label>
      </div>
      <div className="cb">
        <div className="kv"><span>Remuneração (salário + média de horas extras)</span><b>{brl(p.rem)}</b></div>
        <div className="kv"><span>Férias ({r.dias} dias)</span><b>{brl(r.ferias)}</b></div>
        <div className="kv"><span>1/3 constitucional</span><b>{brl(r.terco)}</b></div>
        {vender && <div className="kv"><span>Abono: venda de 10 dias</span><b>{brl(r.abono)}</b></div>}
        {vender && <div className="kv"><span>1/3 sobre o abono</span><b>{brl(r.tercoAbono)}</b></div>}
        <div className="kv"><span><b>Total bruto a pagar</b></span><b style={{ color: "var(--brand2)" }}>{brl(r.total)}</b></div>
        <p className="sub2" style={{ margin: "8px 0 0" }}>Pagar até 2 dias antes do início das férias. Avisar o funcionário por escrito com 30 dias de antecedência. Valores brutos (o funcionário ainda tem desconto de INSS).</p>
      </div>
    </>
  );
}
