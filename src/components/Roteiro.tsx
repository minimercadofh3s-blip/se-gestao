"use client";
// Compras › Roteiro de compras: a aba "Roteiro Compras <mês>" da planilha Teto de Gasto, uma semana por vez.
import { useState } from "react";
import { Kpi, Pill } from "./ui";
import { brl, pc, soma } from "@/lib/formato";
import type { Roteiro as RoteiroMes } from "@/lib/planilhas/lerRoteiro";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => MESES[Number(m.slice(5, 7)) - 1];

/** Separa o roteiro em grupos pela coluna Tipo: Fixas, Variáveis, A prazo (14/28 dias) e À vista. */
const ORDEM = ["Fixas", "Variáveis", "A prazo (14 e 28 dias)", "À vista", "Outros"];
function grupos(itens: RoteiroMes["semanas"][number]["itens"]) {
  const nome = (t: string) => {
    const x = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return x.startsWith("fix") ? "Fixas" : x.startsWith("var") ? "Variáveis" : /dias|prazo/.test(x) ? "A prazo (14 e 28 dias)" : /vista/.test(x) ? "À vista" : "Outros";
  };
  const m = new Map<string, typeof itens>();
  for (const i of itens) { const g = nome(i.tipo ?? ""); m.set(g, [...(m.get(g) ?? []), i]); }
  return [...m].sort((a, b) => ORDEM.indexOf(a[0]) - ORDEM.indexOf(b[0]));
}

export function Roteiro({ roteiros, mesInicial, semanaInicial }: { roteiros: RoteiroMes[]; mesInicial: string; semanaInicial: number }) {
  const [mes, setMes] = useState(mesInicial);
  const R = roteiros.find((r) => r.mes === mes) ?? roteiros[roteiros.length - 1];
  const [n, setN] = useState(semanaInicial);
  const W = R.semanas.find((w) => w.n === n) ?? R.semanas[0];
  const plan = soma(W.itens.map((i) => i.comprarAte));
  const comp = soma(W.itens.map((i) => i.comprei ?? 0));
  const passou = W.itens.filter((i) => i.comprei != null && i.comprei > i.comprarAte);
  const totPlan = soma(R.semanas.flatMap((w) => w.itens.map((i) => i.comprarAte)));
  const totComp = soma(R.semanas.flatMap((w) => w.itens.map((i) => i.comprei ?? 0)));
  const [titulo, ...detalhes] = W.titulo.split(" · ");

  return (
    <div className="grid">
      {roteiros.length > 1 && (
        <div className="c12"><div className="seg">
          {roteiros.map((r) => <button key={r.mes} className={r.mes === R.mes ? "on" : ""} onClick={() => { setMes(r.mes); setN(r.semanas[0]?.n ?? 1); }}>{nomeMes(r.mes)}</button>)}
        </div></div>
      )}
      <Kpi icone="cal" rotulo={"Plano de " + nomeMes(R.mes)} valor={brl(totPlan)} detalhe={`${R.semanas.length} semanas · comprado ${brl(totComp)}`} />
      <Kpi icone="cart" rotulo={"Plano da semana " + W.n} valor={brl(plan)} detalhe={detalhes[0] ?? ""} />
      <Kpi icone="check" rotulo="Comprado na semana" valor={brl(comp)} detalhe={comp ? pc(comp / plan) + " do plano" : "nada anotado ainda"} cor={comp ? (comp > plan ? "r" : "g") : ""} />
      <Kpi icone="alert" rotulo="Passou do limite" valor={String(passou.length)} detalhe={passou.length ? brl(soma(passou.map((i) => i.comprei! - i.comprarAte))) + " acima" : "nenhum fornecedor"} cor={passou.length ? "r" : "g"} />

      <div className="card c12">
        <div className="ch">
          <div><h2>{titulo} · {detalhes[0]}</h2>{detalhes.length > 1 && <div className="sub2" style={{ marginTop: 2 }}>{detalhes.slice(1).join(" · ")}</div>}</div>
          <div className="seg">{R.semanas.map((w) => <button key={w.n} className={w.n === W.n ? "on" : ""} onClick={() => setN(w.n)}>Semana {w.n}</button>)}</div>
        </div>
        <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: 12 }}>
          {grupos(W.itens).map(([g, itens]) => {
            const gp = soma(itens.map((i) => i.comprarAte)), gc = soma(itens.map((i) => i.comprei ?? 0));
            return (
              <div key={g} style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 12px", background: "#fff7ed", flexWrap: "wrap" }}>
                  <b>{g}</b>
                  <span className="sub2">Comprei <b style={{ color: gc > gp ? "var(--bad)" : "var(--ink)" }}>{brl(gc)}</b> de {brl(gp)}</span>
                </div>
                {itens.map((i, k) => {
                  const d = i.comprei == null ? null : i.comprarAte - i.comprei;
                  return (
                    <div key={k} style={{ padding: "8px 12px", borderTop: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                        <b style={{ flex: 1, minWidth: 0 }}>{i.fornecedor}</b>
                        <span style={{ whiteSpace: "nowrap", fontSize: 13 }}>{i.comprei == null ? "—" : brl(i.comprei)} <span className="sub2">/ {brl(i.comprarAte)}</span></span>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", marginTop: 3, flexWrap: "wrap" }}>
                        <span className="sub2">{[i.quando, i.prazo, i.comoPaga].filter(Boolean).join(" · ")}</span>
                        {d == null ? <Pill tipo="p-mute">A comprar</Pill> : d >= 0 ? <Pill tipo="p-ok">Sobrou {brl(d)}</Pill> : <Pill tipo="p-bad">Passou {brl(-d)}</Pill>}
                      </div>
                      {i.observacao && <div className="sub2" style={{ marginTop: 3, fontSize: 12 }}>{i.observacao}</div>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="cb" style={{ paddingTop: 0, display: "flex", justifyContent: "space-between", fontWeight: 700 }}><span>Total da semana {W.n}</span><span>{brl(comp)} de {brl(plan)}</span></div>
        {W.nota && <p className="sub2" style={{ padding: "10px 20px 16px", margin: 0 }}>{W.nota}</p>}
      </div>

      <div className="card c12">
        <div className="ch"><h2>Regras do roteiro</h2></div>
        <div className="cb">
          <div className="kv"><span>Variáveis que vencem numa mesma semana</span><b>até {brl(5000)}</b></div>
          <div className="kv"><span>Pagamentos da semana (Ceasa, ovos e sangria fora)</span><b>até {brl(15500)}</b></div>
          <div className="kv"><span>Fixas nas semanas de Natal</span><b>+15%</b></div>
          {R.regras && <p className="sub2" style={{ margin: "10px 0 0" }}>{R.regras}</p>}
        </div>
      </div>
    </div>
  );
}
