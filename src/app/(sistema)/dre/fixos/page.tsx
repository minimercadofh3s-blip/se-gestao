// Custos fixos (aba "Custos fixos" da planilha Custos Fixos – Empresa do Simples).
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { carregarDre } from "@/lib/planilhas/drePagina";

export default async function Fixos() {
  const { dados, quadro } = await carregarDre();
  if (!dados) return <div className="grid">{quadro}</div>;
  const itens = dados.fixos.itens.filter((c) => (c.porMes ?? 0) > 0).sort((a, b) => (b.porMes ?? 0) - (a.porMes ?? 0));
  const vazios = dados.fixos.itens.filter((c) => !(c.porMes ?? 0));
  const t = dados.fixos.total ?? soma(itens.map((c) => c.porMes ?? 0));
  const pessoal = soma(itens.filter((c) => /pessoal|encargos|benef/i.test(c.categoria)).map((c) => c.porMes ?? 0));
  const { dre } = dados;
  const rec = dre.linhas.find((l) => l.conta.startsWith("1."));
  const k = dre.situacao.map((s, i) => (/fechado/i.test(s) ? i : -1)).filter((i) => i >= 0).pop();
  const fat = k != null ? rec?.valores[k]?.n ?? null : null;
  const maior = itens[0]?.porMes ?? 1;

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="wallet" rotulo="Custos fixos por mês" valor={brl(t)} detalhe={itens.length + " itens com valor"} />
      <Kpi icone="pct" rotulo="Sobre o faturamento" valor={fat ? pc(t / fat) : "—"} detalhe={fat && k != null ? "faturamento de " + dre.meses[k] : ""} />
      <Kpi icone="users" rotulo="Pessoal e encargos" valor={brl(pessoal)} detalhe={pc(pessoal / (t || 1)) + " dos fixos"} />
      <Kpi icone="cal" rotulo="Por semana" valor={brl(t / 4.3)} detalhe="Para o teto de compras" />
      <div className="card c12">
        <div className="ch"><h2>Custos fixos do mês</h2><span className="sub2">Do maior para o menor · valor por mês (anuais divididos por 12)</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Custo</th><th className="hide-s">Categoria</th><th className="hide-s">Vencimento</th><th style={{ width: "24%" }} className="hide-m">Peso</th><th className="n">Por mês</th></tr></thead>
          <tbody>
            {itens.map((c) => (
              <tr key={c.categoria + c.custo}>
                <td><b>{c.custo}</b><span className="s">{c.periodicidade}{c.periodicidade !== "Mensal" && c.valorPago ? ` · pago ${brl(c.valorPago)}` : ""}{c.obs ? " · " + c.obs : ""}</span></td>
                <td className="hide-s"><Pill tipo="p-mute">{c.categoria}</Pill></td>
                <td className="hide-s">{c.vencimento}</td>
                <td className="hide-m"><Prog pct={((c.porMes ?? 0) / maior) * 100} /></td>
                <td className="n">{brl(c.porMes ?? 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td className="hide-s" /><td className="hide-m" /><td className="n">{brl(t)}</td></tr></tfoot>
        </table></div>
      </div>
      {vazios.length > 0 && (
        <div className="card c12">
          <div className="ch"><h2>Ainda sem valor na planilha</h2><span className="sub2">{vazios.length} itens</span></div>
          <div className="cb"><p className="sub2">{vazios.map((c) => c.custo).join(" · ")}</p></div>
        </div>
      )}
    </div>
  );
}
