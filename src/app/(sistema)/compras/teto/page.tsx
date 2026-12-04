// Compras › Teto da semana = venda da semana anterior × 65% (CMV 70% − 5% de reserva)
import { Kpi, Prog } from "@/components/ui";
import { brl, soma } from "@/lib/formato";

const FIXAS: [string, number][] = [["Veneza", 3300], ["Atacadão", 1770], ["Coca-Cola", 1710], ["Canaã", 1600], ["Ceasa", 1580], ["AAZ", 1360], ["Panco", 980], ["Adilson", 480], ["Tagarelas", 420], ["Rafinha", 270]];

export default function Teto() {
  const vs = 26617.12, teto = vs * 0.65, fixas = soma(FIXAS.map((f) => f[1])), cf = 23344.87 / 4.3;
  return (
    <div className="grid">
      <Kpi icone="chart" rotulo="Venda da semana passada" valor={brl(vs)} detalhe="23 a 29/11" />
      <Kpi icone="pct" rotulo="Teto de compras da semana" valor={brl(teto)} detalhe="65% da venda (CMV 70% − 5% de reserva)" cor="g" />
      <Kpi icone="cart" rotulo="Compras fixas planejadas" valor={brl(fixas)} detalhe="média semanal" />
      <Kpi icone="wallet" rotulo="Sobra para variáveis" valor={brl(teto - fixas)} detalhe="teto − fixos" />

      <div className="card c7">
        <div className="ch"><h2>Compras fixas da semana</h2><span className="sub2">planejado (média)</span></div>
        <div className="scroll"><table>
          <tbody>{FIXAS.map((r) => <tr key={r[0]}><td><b>{r[0]}</b></td><td style={{ width: "45%" }}><Prog pct={(r[1] / 3300) * 100} /></td><td className="n">{brl(r[1])}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td /><td className="n">{brl(fixas)}</td></tr></tfoot>
        </table></div>
      </div>

      <div className="card c5">
        <div className="ch"><h2>Como o teto é calculado</h2></div>
        <div className="cb">
          <div className="kv"><span>Venda da semana anterior</span><b>{brl(vs)}</b></div>
          <div className="kv"><span>× parte da venda para compras</span><b>65%</b></div>
          <div className="kv tot"><span>Teto da semana</span><b>{brl(teto)}</b></div>
          <div className="kv"><span>Custo fixo por semana</span><b>{brl(cf)}</b></div>
          <p style={{ color: "var(--mute)", fontSize: 12.5, margin: "8px 0 0" }}>A regra vem da aba Teto Compras. O plano da semana 1 do roteiro ({brl(12400)}) ficou abaixo do teto.</p>
        </div>
      </div>
    </div>
  );
}
