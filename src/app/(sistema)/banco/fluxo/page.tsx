// Banco › Fluxo de caixa
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl } from "@/lib/formato";
import { fluxo } from "@/lib/dados-exemplo";

export default function Fluxo() {
  return (
    <div className="grid">
      <Kpi icone="chart" rotulo="Venda do mês" valor={brl(13463.54)} detalhe={"média " + brl(4487.85) + " por dia"} />
      <Kpi icone="up" rotulo="Projeção do mês" valor={brl(128063.48)} detalhe="média de set., out. e nov." cor="g" />
      <Kpi icone="cart" rotulo="Compras do mês" valor={brl(9253.08)} detalhe="CMV real 68,7%" />
      <Kpi icone="alert" rotulo="Semana de 07 a 13/12" valor={brl(-1972.05)} detalhe={<Pill tipo="p-bad">112% comprometido</Pill>} cor="r" />

      <div className="card c7">
        <div className="ch"><h2>Fechamento diário</h2><span className="sub2">conferido × sistema</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Data</th><th className="n">Venda sistema</th><th className="n">Conferido</th><th className="n">Diferença</th><th className="n hide-s">Compras</th></tr></thead>
          <tbody>
            {fluxo.map((f) => {
              // Diferença de caixa = total conferido − venda do sistema + sangria
              const d = f[3] - f[2] + f[5];
              return (
                <tr key={f[0]}>
                  <td><b>{f[0]}</b><span className="s">{f[1]}</span></td>
                  <td className="n">{brl(f[2])}</td>
                  <td className="n">{brl(f[3])}</td>
                  <td className="n"><Pill tipo={d >= 0 ? "p-ok" : "p-bad"}>{(d >= 0 ? "+" : "") + brl(d)}</Pill></td>
                  <td className="n hide-s">{brl(f[4])}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card c5">
        <div className="ch"><h2>Projeção 07 a 13/12</h2></div>
        <div className="cb">
          <div className="kv"><span>Entrada prevista (débito + Pix)</span><b style={{ color: "var(--ok)" }}>{brl(16199.67)}</b></div>
          <div className="kv"><span>(−) Boletos lançados</span><b>{brl(15575.24)}</b></div>
          <div className="kv"><span>(−) Compras fixas previstas</span><b>{brl(2596.48)}</b></div>
          <div className="kv tot"><span>Disponível para compras</span><b style={{ color: "var(--bad)" }}>{brl(-1972.05)}</b></div>
          <Prog pct={100} cor="var(--bad)" style={{ marginTop: 12 }} />
          <p style={{ color: "var(--mute)", fontSize: 12.5, margin: "8px 0 0" }}>A entrada da semana já está 112,2% comprometida.</p>
        </div>
      </div>
    </div>
  );
}
