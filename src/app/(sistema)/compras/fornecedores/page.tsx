// Compras › Fornecedores: de quem mais comprei e de quem menos, no mês (abas SEMANA das planilhas de Compras).
import { redirect } from "next/navigation";
import { Kpi, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { hojeISO, nomeMes } from "@/lib/datas";
import { lojaAtual } from "@/lib/dados";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { grupoFornecedor } from "@/lib/planilhas/lerSemana";

export default async function Fornecedores({ searchParams }: PageProps<"/compras/fornecedores">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  const hoje = hojeISO();
  const { semanas, erro } = await semanasDeCompras(sessao.loja.id);
  const compras = semanas.flatMap((s) => s.dias.flatMap((d) => d.compras.map((c) => ({ ...c, data: d.data }))));
  const meses = [...new Set(compras.map((c) => c.data.slice(0, 7)))].sort().reverse();
  const pedido = typeof sp.mes === "string" ? sp.mes : "";
  const mes = meses.includes(pedido) ? pedido : meses.includes(hoje.slice(0, 7)) && compras.filter((c) => c.data.startsWith(hoje.slice(0, 7))).length >= 5 ? hoje.slice(0, 7) : meses[0] ?? hoje.slice(0, 7);
  const doMes = compras.filter((c) => c.data.startsWith(mes));

  const porF = new Map<string, { total: number; n: number; aVista: number }>();
  for (const c of doMes) {
    const k = grupoFornecedor(c.fornecedor);
    const x = porF.get(k) ?? { total: 0, n: 0, aVista: 0 };
    x.total += c.valor; x.n++; if (c.aVista) x.aVista += c.valor;
    porF.set(k, x);
  }
  const lista = [...porF].sort((a, b) => b[1].total - a[1].total);
  const total = soma(doMes.map((c) => c.valor));
  const max = Math.max(1, ...lista.map(([, x]) => x.total));
  const top5 = soma(lista.slice(0, 5).map(([, x]) => x.total));
  const ano = mes.slice(0, 4);

  return (
    <div className="grid">
      <form className="card c12" method="get" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", padding: 16 }}>
        <label className="campo">Mês
          <select name="mes" defaultValue={mes}>
            {meses.map((m) => <option key={m} value={m}>{nomeMes(m + "-01")} de {m.slice(0, 4)}</option>)}
          </select>
        </label>
        <button className="btn-sec">Ver mês</button>
        <span className="sub2">Compras anotadas nas abas SEMANA (boleto, dinheiro, Pix, sangria e cartão).</span>
      </form>
      {erro && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", margin: 0 }}>{erro}</p></div></div>}

      <Kpi icone="cart" rotulo={"Comprado em " + nomeMes(mes + "-01")} valor={brl(total)} detalhe={doMes.length + " compras · " + ano} />
      <Kpi icone="users" rotulo="Fornecedores" valor={lista.length} detalhe="com compra no mês" />
      <Kpi icone="up" rotulo="Quem mais vendeu para a loja" valor={lista[0]?.[0] ?? "—"} detalhe={lista[0] ? brl(lista[0][1].total) + " · " + pc(lista[0][1].total / (total || 1)) : ""} />
      <Kpi icone="pct" rotulo="Os 5 maiores" valor={pc(top5 / (total || 1))} detalhe={brl(top5) + " do total"} />

      <div className="card c12">
        <div className="ch"><h2>Do que mais comprei para o que menos comprei</h2><span className="sub2">{nomeMes(mes + "-01")} de {ano}</span></div>
        <table>
          <thead><tr><th>Fornecedor</th><th className="n">Total</th></tr></thead>
          <tbody>
            {lista.map(([f, x], k) => (
              <tr key={f}>
                <td>
                  <b>{k + 1}. {f}</b>
                  <Prog pct={(x.total / max) * 100} style={{ margin: "5px 0 3px" }} />
                  <span className="sub2">{x.n} {x.n === 1 ? "compra" : "compras"} · {pc(x.total / (total || 1))} do mês{x.aVista ? (x.aVista >= x.total - 0.01 ? " · à vista" : " · " + brl(x.aVista) + " à vista") : ""}</span>
                </td>
                <td className="n" style={{ verticalAlign: "top" }}><b>{brl(x.total)}</b></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={2} className="sub2">Nenhuma compra anotada neste mês.</td></tr>}
          </tbody>
          <tfoot><tr><td>Total</td><td className="n">{brl(total)}</td></tr></tfoot>
        </table>
      </div>
    </div>
  );
}
