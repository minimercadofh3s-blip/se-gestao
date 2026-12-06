// Custos por mês: aba "Balanço 2026" e as abas de cada mês (Out/26, Nov/26…) da planilha Custos Fixos.
import Link from "next/link";
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pct } from "@/lib/formato";
import { carregarDre } from "@/lib/planilhas/drePagina";

const CORES = ["#e7e5e4", "#d6d3d1", "#fdba74", "var(--brand)"];

export default async function CustosMes({ searchParams }: PageProps<"/dre/custos-mes">) {
  const { dados, quadro } = await carregarDre();
  if (!dados) return <div className="grid">{quadro}</div>;
  const { balanco, meses } = dados;
  const total = balanco.linhas.find((l) => /^total de custos/i.test(l.nome));
  const cats = balanco.linhas.filter((l) => !/^(faturamento|total de custos|folha completa|investimentos)/i.test(l.nome) && l.valores.some((v) => v));
  const folha = balanco.linhas.find((l) => /^folha completa$/i.test(l.nome));
  const invest = balanco.linhas.find((l) => /^investimentos/i.test(l.nome));
  const comValor = balanco.meses.map((_, i) => i).filter((i) => total?.valores[i]);
  const ult = comValor[comValor.length - 1], ant = comValor[comValor.length - 2];
  const usados = comValor.slice(-4);
  const maior = Math.max(1, ...cats.flatMap((c) => usados.map((i) => c.valores[i] ?? 0)));
  const escolhido = (await searchParams).mes;
  const mes = meses.find((m) => m.aba === escolhido) ?? meses[meses.length - 1];
  const tv = (i?: number) => (i == null ? null : total?.valores[i] ?? null);

  return (
    <div className="grid">
      {quadro}
      {ult != null && <Kpi icone="wallet" rotulo={"Custos de " + balanco.meses[ult]} valor={brl(tv(ult)!)} detalhe={ant != null ? <><Pill tipo={tv(ult)! <= tv(ant)! ? "p-ok" : "p-bad"}>{pct(tv(ult)! / tv(ant)! - 1)}</Pill> vs {balanco.meses[ant]}</> : ""} cor={ant != null && tv(ult)! <= tv(ant)! ? "g" : "y"} />}
      {ant != null && <Kpi icone="wallet" rotulo={"Custos de " + balanco.meses[ant]} valor={brl(tv(ant)!)} />}
      {folha && <Kpi icone="users" rotulo="Folha completa" valor={ult != null ? brl(folha.valores[ult] ?? 0) : "—"} detalhe={ult != null ? balanco.meses[ult] : ""} />}
      {invest && <Kpi icone="chart" rotulo="Investimentos" valor={ult != null ? brl(invest.valores[ult] ?? 0) : "—"} detalhe="Equipamentos, fora do total" />}

      <div className="card c12">
        <div className="ch"><h2>Custos por categoria</h2>
          <div className="legend">{usados.map((i, k) => <span key={i}><i style={{ background: CORES[CORES.length - usados.length + k] }} />{balanco.meses[i]}</span>)}</div>
        </div>
        <div className="cb">
          {cats.map((c) => (
            <div className="kv" key={c.nome} style={{ display: "grid", gridTemplateColumns: "minmax(0,150px) minmax(0,1fr) 120px", gap: 12 }}>
              <span>{c.nome}</span>
              <div>{usados.map((i, k) => <Prog key={i} pct={((c.valores[i] ?? 0) / maior) * 100} cor={CORES[CORES.length - usados.length + k]} style={{ marginBottom: 4 }} />)}</div>
              <b style={{ textAlign: "right" }}>{ult != null ? brl(c.valores[ult] ?? 0) : "—"}{ant != null && <span className="s" style={{ fontWeight: 400 }}>{balanco.meses[ant]} {brl(c.valores[ant] ?? 0)}</span>}</b>
            </div>
          ))}
        </div>
      </div>

      {mes && (
        <div className="card c12">
          <div className="ch"><h2>{mes.titulo || mes.aba}</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{meses.map((m) => <Link key={m.aba} href={`/dre/custos-mes?mes=${encodeURIComponent(m.aba)}`} className={m.aba === mes.aba ? "btn" : "btn-sec"}>{m.aba}</Link>)}</div>
          </div>
          <div className="scroll"><table>
            <thead><tr><th>Custo</th><th className="hide-s">Categoria</th><th className="hide-s">Vencimento</th><th className="n">Valor do mês</th></tr></thead>
            <tbody>
              {mes.itens.filter((c) => c.valor).map((c) => (
                <tr key={c.categoria + c.custo}>
                  <td><b>{c.custo}</b>{c.obs && <span className="s" style={{ whiteSpace: "normal", maxWidth: 640 }}>{c.obs}</span>}</td>
                  <td className="hide-s"><Pill tipo="p-mute">{c.categoria}</Pill></td>
                  <td className="hide-s">{c.vencimento}</td>
                  <td className="n">{brl(c.valor!)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>Total de custos do mês</td><td className="hide-s" /><td className="hide-s" /><td className="n">{mes.total == null ? "—" : brl(mes.total)}</td></tr></tfoot>
          </table></div>
          {mes.investimentos.length > 0 && (
            <div className="cb"><p className="sub2"><b>Investimentos (fora do total):</b> {mes.investimentos.map((x) => `${x.custo} ${x.valor == null ? "" : brl(x.valor)} (${x.vencimento})`).join(" · ")}</p></div>
          )}
        </div>
      )}
    </div>
  );
}
