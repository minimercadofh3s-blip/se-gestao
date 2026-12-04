"use client";
// Compras › Roteiro de compras: a aba "Roteiro Compras <mês>" da planilha Teto de Gasto, uma semana por vez.
import { useState } from "react";
import { Kpi, Pill } from "./ui";
import { brl, pc, soma } from "@/lib/formato";
import type { Roteiro as RoteiroMes } from "@/lib/planilhas/lerRoteiro";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => MESES[Number(m.slice(5, 7)) - 1];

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
        <div className="scroll"><table>
          <thead><tr><th>Quando</th><th>Fornecedor</th><th className="hide-s">Prazo · pagamento</th><th className="n">Comprar até</th><th className="n">Comprei</th><th className="n">Situação</th></tr></thead>
          <tbody>
            {W.itens.map((i, k) => {
              const d = i.comprei == null ? null : i.comprarAte - i.comprei;
              return (
                <tr key={k}>
                  <td>{i.quando}</td>
                  <td><b>{i.fornecedor}</b><span className="s">{[i.categoria, i.tipo].filter(Boolean).join(" · ")}{i.observacao ? " · " + i.observacao : ""}</span></td>
                  <td className="hide-s">{i.prazo}<span className="s">{i.comoPaga}</span></td>
                  <td className="n">{brl(i.comprarAte)}</td>
                  <td className="n">{i.comprei == null ? <span style={{ color: "var(--mute)" }}>—</span> : brl(i.comprei)}</td>
                  <td className="n">{d == null ? <Pill tipo="p-mute">A comprar</Pill> : d >= 0 ? <Pill tipo="p-ok">Sobrou {brl(d)}</Pill> : <Pill tipo="p-bad">Passou {brl(-d)}</Pill>}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total da semana {W.n}</td><td className="hide-s" /><td className="n">{brl(plan)}</td><td className="n">{brl(comp)}</td><td /></tr></tfoot>
        </table></div>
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
