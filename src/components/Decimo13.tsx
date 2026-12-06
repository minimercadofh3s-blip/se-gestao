"use client";
// 13º salário: um cartão por funcionário com o cálculo da 1ª e da 2ª parcela e as datas em que foram pagas.
import { useActionState, useState } from "react";
import { calcularDecimo } from "@/lib/trabalhista";
import { salvarDecimo, type Resposta } from "@/app/(sistema)/funcionarios/decimo/acoes";

export type Pessoa13 = {
  nome: string; registrado: boolean; salario: number; mediaHE: number; mesesHE: number; admissao: string | null;
  primeira: number | null; primeiraPagaEm: string | null; segundaPagaEm: string | null;
};

const brl = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const txt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (s: string) => { const t = s.trim(); if (!t) return 0; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : 0; };

export function Decimo13({ ano, pessoas }: { ano: number; pessoas: Pessoa13[] }) {
  return <>{pessoas.map((p) => <Cartao key={ano + p.nome} ano={ano} p={p} />)}</>;
}

function Cartao({ ano, p }: { ano: number; p: Pessoa13 }) {
  const base = calcularDecimo({ salario: p.salario, mediaHE: p.mediaHE, admissao: p.admissao, ano, primeira: 0, registrado: p.registrado });
  const [primeira, setPrimeira] = useState(txt(p.primeira ?? base.sugestaoPrimeira));
  const [pagaEm, setPagaEm] = useState(p.primeiraPagaEm ?? "");
  const [segEm, setSegEm] = useState(p.segundaPagaEm ?? "");
  const [r, salvar, salvando] = useActionState<Resposta | null, FormData>(salvarDecimo, null);
  const d = calcularDecimo({ salario: p.salario, mediaHE: p.mediaHE, admissao: p.admissao, ano, primeira: num(primeira), registrado: p.registrado });
  const linha = (rot: string, v: string, forte = false) => (
    <div className="kv"><span>{rot}</span>{forte ? <b>{v}</b> : <span>{v}</span>}</div>
  );

  return (
    <form action={salvar} className="card c6">
      <div className="ch" style={{ flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0 }}>{p.nome}</h2>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className={"pill " + (pagaEm ? "p-ok" : "p-warn")}>1ª {pagaEm ? "paga" : "a pagar"}</span>
          <span className={"pill " + (segEm ? "p-ok" : "p-warn")}>2ª {segEm ? "paga" : "a pagar"}</span>
        </span>
      </div>
      <div className="cb" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <input type="hidden" name="ano" value={ano} />
        <input type="hidden" name="nome" value={p.nome} />
        {linha("Meses trabalhados no ano", d.avos + "/12" + (d.semAdmissao ? " (sem data de admissão: contei o ano todo)" : ""))}
        {linha("Base: salário + média de extras", brl(d.remuneracao))}
        <div className="sub2" style={{ marginTop: -6 }}>
          Salário {brl(p.salario)} + média de horas extras e domingos {brl(p.mediaHE)}
          {p.mesesHE ? ` (${p.mesesHE} ${p.mesesHE === 1 ? "mês lançado" : "meses lançados"} na Folha do mês)` : " (nenhuma folha lançada ainda)"}
        </div>
        {linha("13º do ano inteiro", brl(d.integral), true)}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
          <label className="campo">1ª parcela paga (R$)
            <input name="primeira" value={primeira} onChange={(e) => setPrimeira(e.target.value)} inputMode="decimal" style={{ textAlign: "right" }} />
          </label>
          <label className="campo">1ª paga em
            <input type="date" name="primeira_paga_em" value={pagaEm} onChange={(e) => setPagaEm(e.target.value)} />
          </label>
          <label className="campo">2ª paga em
            <input type="date" name="segunda_paga_em" value={segEm} onChange={(e) => setSegEm(e.target.value)} />
          </label>
        </div>
        <div className="sub2" style={{ marginTop: -4 }}>Sugestão para a 1ª parcela: metade, {brl(d.sugestaoPrimeira)}, sem descontos.</div>

        <div style={{ background: "var(--bg2, #faf7f4)", borderRadius: 10, padding: "6px 12px" }}>
          {linha("2ª parcela (bruta)", brl(d.segundaBruta))}
          {p.registrado
            ? linha("INSS (sobre o 13º inteiro, sai na 2ª)", "- " + brl(d.inss))
            : linha("INSS", "sem registro: não tem")}
          {linha("2ª parcela a pagar", brl(d.segundaLiquida), true)}
          {p.registrado && linha("FGTS do 13º (a loja paga na guia)", brl(d.fgts))}
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
          {r && <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600 }}>{r.texto}</span>}
        </div>
      </div>
    </form>
  );
}
