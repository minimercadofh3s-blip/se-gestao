// Margem e preços: margem real diária, alertas de produto e curva ABC.
import { GraficoMargem } from "@/components/Graficos";
import { Kpi, Pill, Titulo } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { abc, alertasProd } from "@/lib/dados-exemplo";

export default function Margem() {
  return (
    <>
      <Titulo titulo="Margem e preços" sub="Margem real calculada só com itens de custo confiável" />
      <div className="grid">
        <Kpi icone="pct" rotulo="Margem real (03/12)" valor="43,9%" detalhe={<><Pill tipo="p-ok">+1,4 p.p.</Pill> vs dia anterior</>} cor="g" />
        <Kpi icone="chart" rotulo="Média do período" valor="42,2%" detalhe="09/11 a 03/12" />
        <Kpi icone="alert" rotulo="Itens com custo errado" valor="7" detalhe={<Pill tipo="p-ok">−14 desde 10/11</Pill>} cor="y" />
        <Kpi icone="list" rotulo="Itens abaixo da meta" valor="21" detalhe="todos já avisados" />

        <div className="card c8">
          <div className="ch"><h2>Margem real diária</h2><span className="sub2">09/11 a 03/12</span></div>
          <div className="cb"><GraficoMargem /></div>
        </div>
        <div className="card c4">
          <div className="ch"><h2>Alertas de produto</h2><span className="sub2">hoje</span></div>
          <div className="scroll"><table><tbody>
            {alertasProd.map((a) => <tr key={a[0]}><td><b>{a[0]}</b><span className="s">{a[3]}</span></td><td className="n"><Pill tipo={a[2]}>{a[1]}</Pill></td></tr>)}
          </tbody></table></div>
        </div>

        <div className="card c12">
          <div className="ch"><h2>Curva ABC</h2><span className="sub2">itens que mais faturam</span></div>
          <div className="scroll"><table>
            <thead><tr><th>#</th><th>Produto</th><th className="hide-s">Un</th><th className="n hide-s">Qtde</th><th className="n">Venda</th><th className="n">% venda</th><th className="n">Margem</th></tr></thead>
            <tbody>
              {abc.map((a, i) => {
                const m = 1 - a[4] / a[3];
                return (
                  <tr key={a[0]}>
                    <td style={{ color: "var(--mute)" }}>{i + 1}</td>
                    <td><b>{a[0]}</b></td>
                    <td className="hide-s">{a[1]}</td>
                    <td className="n hide-s">{a[2].toLocaleString("pt-BR")}</td>
                    <td className="n">{brl(a[3])}</td>
                    <td className="n">{a[5]}</td>
                    <td className="n"><Pill tipo={m < 0.3 ? "p-warn" : "p-ok"}>{pc(m)}</Pill></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </div>
      </div>
    </>
  );
}
