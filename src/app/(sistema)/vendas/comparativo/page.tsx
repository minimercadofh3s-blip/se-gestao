// Vendas › Comparativo semanal: faturamento, clientes e ticket médio (ainda com dados de exemplo:
// clientes e ticket vêm do retaguarda, que ainda não está ligado).
import { GraficoVendas } from "@/components/Graficos";
import { Kpi, Pill } from "@/components/ui";
import { brl, pct } from "@/lib/formato";
import { semana, semA, semB, cliA, cliB } from "@/lib/dados-exemplo";

export default function Comparativo() {
  const tA = semA / cliA, tB = semB / cliB;
  return (
    <>
      <div className="aviso-exemplo">Esta aba ainda mostra <b>números de exemplo</b>. Clientes e ticket médio vêm do retaguarda, que ainda não está ligado ao sistema.</div>
      <div className="grid">
        <Kpi icone="chart" rotulo="Faturamento da semana" valor={brl(semA)} detalhe={<><Pill tipo="p-ok">{pct(semA / semB - 1)}</Pill> vs {brl(semB)}</>} cor="g" />
        <Kpi icone="users" rotulo="Clientes" valor={cliA.toLocaleString("pt-BR")} detalhe={<><Pill tipo="p-ok">{pct(cliA / cliB - 1)}</Pill> vs {cliB.toLocaleString("pt-BR")}</>} cor="g" />
        <Kpi icone="cart" rotulo="Ticket médio" valor={brl(tA)} detalhe={<><Pill tipo="p-ok">{pct(tA / tB - 1)}</Pill> vs {brl(tB)}</>} cor="g" />
        <Kpi icone="cal" rotulo="Venda de dezembro" valor={brl(13463.54)} detalhe={"projeção " + brl(128063.48)} />

        <div className="card c12">
          <div className="ch"><h2>Faturamento diário</h2>
            <div className="legend"><span><i style={{ background: "var(--brand)" }} />Semana atual</span><span><i style={{ background: "#d6d3d1" }} />Semana anterior</span></div>
          </div>
          <div className="cb"><GraficoVendas /></div>
        </div>

        <div className="card c12">
          <div className="ch"><h2>Comparativo por dia</h2><span className="sub2">sexta parcial até 10:15 nas duas semanas</span></div>
          <div className="scroll"><table>
            <thead><tr><th>Dia</th><th className="n">Faturamento</th><th className="n">Clientes</th><th className="n">Ticket</th><th className="n hide-m">Semana anterior</th><th className="n">Variação</th></tr></thead>
            <tbody>
              {semana.map((r) => (
                <tr key={r[0]}>
                  <td><b>{r[0]}</b> <span style={{ color: "var(--mute)" }}>{r[1]}</span></td>
                  <td className="n">{r[2] == null ? "—" : brl(r[2])}</td>
                  <td className="n">{r[3] ?? "—"}</td>
                  <td className="n">{r[2] == null || !r[3] ? "—" : brl(r[2] / r[3])}</td>
                  <td className="n hide-m">{brl(r[4])}</td>
                  <td className="n">{r[2] == null ? <Pill tipo="p-mute">Aguardando</Pill> : <Pill tipo={r[2] >= r[4] ? "p-ok" : "p-bad"}>{pct(r[2] / r[4] - 1)}</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
    </>
  );
}
