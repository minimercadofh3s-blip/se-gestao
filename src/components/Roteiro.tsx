"use client";
// Compras › Roteiro de compras, uma semana por vez.
import { useState } from "react";
import { Kpi, Pill } from "./ui";
import { brl, pc, soma } from "@/lib/formato";
import { rot, FORN } from "@/lib/dados-exemplo";

export function Roteiro() {
  const [n, setN] = useState(1);
  const W = rot.find((w) => w.n === n)!;
  const plan = soma(W.itens.map((i) => i[2]));
  const comp = soma(W.itens.map((i) => i[3] || 0));
  const passou = W.itens.filter((i) => i[3] != null && i[3] > i[2]);
  const totPlan = soma(rot.flatMap((w) => w.itens.map((i) => i[2])));
  return (
    <div className="grid">
      <Kpi icone="cal" rotulo="Plano de dezembro" valor={brl(totPlan)} detalhe="5 semanas de compras" />
      <Kpi icone="cart" rotulo={"Plano da semana " + n} valor={brl(plan)} detalhe={W.per.split(" · ")[0]} />
      <Kpi icone="check" rotulo="Comprado na semana" valor={brl(comp)} detalhe={comp ? pc(comp / plan) + " do plano" : "nada lançado ainda"} cor={comp ? "g" : ""} />
      <Kpi icone="alert" rotulo="Passou do limite" valor={String(passou.length)} detalhe={passou.length ? brl(soma(passou.map((i) => (i[3] as number) - i[2]))) + " acima" : "nenhum fornecedor"} cor={passou.length ? "r" : "g"} />

      <div className="card c12">
        <div className="ch">
          <div><h2>Semana {n} · {W.per}</h2><div className="sub2" style={{ marginTop: 2 }}>{W.venc}. {W.nota}</div></div>
          <div className="seg">{rot.map((w) => <button key={w.n} className={w.n === n ? "on" : ""} onClick={() => setN(w.n)}>Semana {w.n}</button>)}</div>
        </div>
        <div className="scroll"><table>
          <thead><tr><th>Quando</th><th>Fornecedor</th><th className="hide-s">Prazo · pagamento</th><th className="n">Comprar até</th><th className="n">Comprei</th><th className="n">Situação</th></tr></thead>
          <tbody>
            {W.itens.map((i, k) => {
              const f = FORN[i[1]], d = i[3] == null ? null : i[2] - i[3];
              return (
                <tr key={k}>
                  <td>{i[0]}</td>
                  <td><b>{i[1]}</b><span className="s">{f[0]}{i[4] ? " · " + i[4] : ""}</span></td>
                  <td className="hide-s">{f[1]}<span className="s">{f[2]}</span></td>
                  <td className="n">{brl(i[2])}</td>
                  <td className="n">{i[3] == null ? <span style={{ color: "var(--mute)" }}>—</span> : brl(i[3])}</td>
                  <td className="n">{d == null ? <Pill tipo="p-mute">A comprar</Pill> : d >= 0 ? <Pill tipo="p-ok">Sobrou {brl(d)}</Pill> : <Pill tipo="p-bad">Passou {brl(-d)}</Pill>}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total da semana {n}</td><td className="hide-s" /><td className="n">{brl(plan)}</td><td className="n">{brl(comp)}</td><td /></tr></tfoot>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Regras do roteiro</h2></div>
        <div className="cb">
          <div className="kv"><span>Variáveis que vencem numa mesma semana</span><b>até {brl(5000)}</b></div>
          <div className="kv"><span>Pagamentos da semana (Ceasa, ovos e sangria fora)</span><b>até {brl(15500)}</b></div>
          <div className="kv"><span>Fixas nas semanas de Natal</span><b>+15%</b></div>
          <div className="kv"><span>Boleto que vence em feriado (25/12 e 01/01)</span><b>paga no dia útil seguinte</b></div>
        </div>
      </div>
    </div>
  );
}
