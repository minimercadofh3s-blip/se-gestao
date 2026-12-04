// Margem › Curva ABC (aba "Curva ABC" da planilha Relatórios e Painel).
import { Kpi, Pill } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { carregarPainel } from "@/lib/planilhas/painelPagina";

export default async function CurvaAbc() {
  const { dados, quadro } = await carregarPainel();
  if (!dados) return <div className="grid">{quadro}</div>;
  const { abc, abcResto } = dados;
  const total = soma(abc.map((a) => a.venda ?? 0)) + (abcResto?.venda ?? 0);
  const classeA = abc.filter((a) => a.classe === "A");
  const semCusto = abc.filter((a) => a.cadastro && a.cadastro.toUpperCase() !== "OK");
  const comMargem = abc.filter((a) => a.margem != null && a.venda);
  const mPond = comMargem.length ? soma(comMargem.map((a) => a.margem! * a.venda!)) / soma(comMargem.map((a) => a.venda!)) : null;

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="chart" rotulo="Venda analisada" valor={brl(total)} detalhe={`${abc.length + (abcResto ? 1 : 0)} linhas na planilha`} />
      <Kpi icone="list" rotulo="Produtos classe A" valor={String(classeA.length)} detalhe={classeA.length ? pc(classeA[classeA.length - 1].pctAcum ?? 0) + " da venda" : ""} />
      <Kpi icone="pct" rotulo="Margem real dos top" valor={mPond == null ? "—" : pc(mPond)} detalhe="ponderada pela venda" cor="g" />
      <Kpi icone="alert" rotulo="Sem custo ou custo errado" valor={String(semCusto.length)} detalhe="no top da curva" cor={semCusto.length ? "y" : ""} />
      <div className="card c12">
        <div className="ch"><h2>Curva ABC</h2><span className="sub2">itens que mais faturam</span></div>
        <div className="scroll"><table>
          <thead><tr><th>#</th><th>Produto</th><th className="hide-s">Un</th><th className="n hide-s">Qtde</th><th className="n">Venda</th><th className="n">% venda</th><th className="n hide-s">% acum.</th><th className="n">Margem</th></tr></thead>
          <tbody>
            {abc.map((a) => (
              <tr key={a.pos + a.id}>
                <td style={{ color: "var(--mute)" }}>{a.pos}</td>
                <td><b>{a.produto}</b><span className="s">ID {a.id} · classe {a.classe}</span></td>
                <td className="hide-s">{a.un}</td>
                <td className="n hide-s">{a.qtde == null ? "—" : a.qtde.toLocaleString("pt-BR")}</td>
                <td className="n">{a.venda == null ? "—" : brl(a.venda)}</td>
                <td className="n">{a.pctVenda == null ? "—" : pc(a.pctVenda)}</td>
                <td className="n hide-s">{a.pctAcum == null ? "—" : pc(a.pctAcum)}</td>
                <td className="n">{a.margem != null ? <Pill tipo={a.margem < 0.3 ? "p-warn" : "p-ok"}>{pc(a.margem)}</Pill> : <Pill tipo="p-mute">{a.cadastro || "—"}</Pill>}</td>
              </tr>
            ))}
          </tbody>
          {abcResto && <tfoot><tr><td /><td>{abcResto.produto}</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(abcResto.venda ?? 0)}</td><td className="n">{abcResto.pctVenda == null ? "" : pc(abcResto.pctVenda)}</td><td className="hide-s" /><td /></tr></tfoot>}
        </table></div>
      </div>
    </div>
  );
}
