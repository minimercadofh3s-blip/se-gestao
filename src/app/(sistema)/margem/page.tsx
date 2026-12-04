// Margem › Margem diária (aba "Margem Diária" da planilha Relatórios e Painel).
import { GraficoMargem } from "@/components/Graficos";
import { Kpi, Pill } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import { carregarPainel } from "@/lib/planilhas/painelPagina";

const pp = (v: number) => (v > 0 ? "+" : "") + (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " p.p.";

export default async function Margem() {
  const { dados, quadro } = await carregarPainel();
  if (!dados) return <div className="grid">{quadro}</div>;
  const dias = dados.margem.filter((m) => m.margemReal != null);
  const ult = dias[dias.length - 1], ant = dias[dias.length - 2];
  const ultimos = dias.slice(-30);
  const media = ultimos.length ? ultimos.reduce((s, m) => s + m.margemReal!, 0) / ultimos.length : null;
  const ref = dias[Math.max(0, dias.length - 25)];

  return (
    <div className="grid">
      {quadro}
      {ult ? (
        <>
          <Kpi icone="pct" rotulo={`Margem real (${ddmm(ult.data)})`} valor={pc(ult.margemReal!)}
            detalhe={ant ? <><Pill tipo={ult.margemReal! >= ant.margemReal! ? "p-ok" : "p-bad"}>{pp(ult.margemReal! - ant.margemReal!)}</Pill> vs dia anterior</> : ""} cor={ult.margemReal! >= 0.4 ? "g" : "y"} />
          <Kpi icone="chart" rotulo="Média do período" valor={media == null ? "—" : pc(media)} detalhe={`${ddmm(ultimos[0].data)} a ${ddmm(ult.data)}`} />
          <Kpi icone="alert" rotulo="Itens com custo errado" valor={String(ult.custoErrado ?? "—")}
            detalhe={ref && ref.custoErrado != null && ult.custoErrado != null ? <Pill tipo={ult.custoErrado <= ref.custoErrado ? "p-ok" : "p-bad"}>{(ult.custoErrado - ref.custoErrado > 0 ? "+" : "−") + Math.abs(ult.custoErrado - ref.custoErrado)} desde {ddmm(ref.data)}</Pill> : ""} cor="y" />
          <Kpi icone="list" rotulo="Itens abaixo da meta" valor={String(ult.abaixoMeta ?? "—")} detalhe={`venda sem custo: ${brl(ult.vendaSemCusto ?? 0)}`} />
        </>
      ) : <div className="card c12"><div className="cb"><p className="sub2">A aba Margem Diária ainda não tem dias.</p></div></div>}

      <div className="card c12">
        <div className="ch"><h2>Margem real diária</h2>{ultimos.length > 0 && <span className="sub2">{ddmm(ultimos[0].data)} a {ddmm(ult.data)}</span>}</div>
        <div className="cb"><GraficoMargem dados={ultimos.map((m) => ({ rotulo: ddmm(m.data), valor: m.margemReal! }))} /></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Dia a dia</h2><span className="sub2">margem real = só itens com custo confiável</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Data</th><th className="n">Venda</th><th className="n">Margem real</th><th className="n hide-s">Margem do sistema</th><th className="n hide-s">Custo errado</th><th className="n hide-s">Abaixo da meta</th><th className="hide-m">Observação</th></tr></thead>
          <tbody>
            {[...dados.margem].reverse().slice(0, 60).map((m) => (
              <tr key={m.data}>
                <td><b>{ddmm(m.data)}</b></td>
                <td className="n">{brl(m.venda)}</td>
                <td className="n">{m.margemReal == null ? "—" : <Pill tipo={m.margemReal >= 0.4 ? "p-ok" : "p-warn"}>{pc(m.margemReal)}</Pill>}</td>
                <td className="n hide-s">{m.margemSistema == null ? "—" : pc(m.margemSistema)}</td>
                <td className="n hide-s">{m.custoErrado ?? "—"}</td>
                <td className="n hide-s">{m.abaixoMeta ?? "—"}</td>
                <td className="hide-m" style={{ maxWidth: 420, whiteSpace: "normal", color: "var(--mute)" }}>{m.obs}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
