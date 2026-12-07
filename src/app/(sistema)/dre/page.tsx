// DRE mensal (regime de competência), lida da planilha "DRE Santo André".
import { Fragment } from "react";
import { DreQuadros } from "@/components/DreQuadros";
import { brl, pc, pct } from "@/lib/formato";
import { carregarDre } from "@/lib/planilhas/drePagina";
import type { Valor } from "@/lib/planilhas/lerDre";
import { JurosAtraso } from "@/components/JurosAtraso";
import { atrasosDaLoja } from "@/lib/jurosAtraso";
import { mesDaDre } from "@/lib/criaFluxoDcc";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { metasDoMes } from "@/lib/metasDados";
import type { MetaDre, OperacaoMes } from "@/lib/dreOrcado";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";

const mostra = (v: Valor) => (v.n == null ? v.txt || "–" : v.pct ? pc(v.n) : brl(v.n));

export default async function Dre() {
  const { dados, quadro } = await carregarDre();
  if (!dados) return <div className="grid">{quadro}</div>;
  const { dre } = dados;
  // Juros e multa de boleto pago com atraso (extrato do Itaú), desde o primeiro mês da DRE
  const sessao = await lojaAtual();
  const primeiro = dre.meses.map(mesDaDre).filter(Boolean).sort()[0] ?? hojeISO().slice(0, 7);
  const atrasos = sessao?.loja ? await atrasosDaLoja(sessao.loja.id, primeiro + "-01", hojeISO()).catch(() => null) : null;
  // Metas de cada mês da DRE (venda e CMV) para o orçado × realizado
  const metas: Record<string, MetaDre> = {};
  if (sessao?.loja) {
    const lojaId = sessao.loja.id;
    await Promise.all(dre.meses.map(mesDaDre).filter((m): m is string => !!m).map(async (m) => {
      const r = await metasDoMes(lojaId, m).catch(() => null);
      const v = r?.metas?.valores;
      if (v && (v.venda || v.cmv || v.ticket || v.clientes)) metas[m] = { venda: v.venda, cmv: v.cmv, ticket: v.ticket, clientes: v.clientes };
    }));
  }
  // Ticket e clientes de cada mês (planilha de Vendas: um registro por dia, o do dia todo)
  const operacao: Record<string, OperacaoMes> = {};
  const comp = sessao?.loja ? await comparativoDaLoja(sessao.loja.cnpj).catch(() => null) : null;
  const porDia = new Map<string, { fat: number; cli: number }>();
  for (const b of comp?.dados?.base ?? []) if (b.diaTodo || !porDia.has(b.data)) porDia.set(b.data, { fat: b.fat, cli: b.cli });
  for (const [d, x] of porDia) {
    if (!(x.cli > 0)) continue;
    const o = (operacao[d.slice(0, 7)] ??= { fat: 0, cli: 0, dias: 0 });
    o.fat += x.fat; o.cli += x.cli; o.dias++;
  }

  return (
    <div className="grid">
      {quadro}
      <DreQuadros dre={dre} metas={metas} operacao={operacao} />

      <details className="card c12 dq-tabela">
        <summary>Ver todos os meses e o acumulado do ano</summary>
        <div className="scroll"><table>
          <thead><tr><th>Conta</th>{dre.meses.map((m, k) => <Fragment key={m}><th className="n">{m}</th><th className="n hide-s">AV %</th>{k > 0 && <th className="n hide-m">AH %</th>}</Fragment>)}<th className="n hide-s">Acumulado</th></tr></thead>
          <tbody>
            {dre.linhas.map((r, k) => {
              const estilo = r.nivel === 0 ? { fontWeight: 700, background: "var(--soft)" } : r.nivel === 1 ? { fontWeight: 600 } : {};
              const recuo = r.nivel === 2 ? { paddingLeft: 36, color: "var(--ink2)" } : r.nivel === 1 ? { paddingLeft: 22 } : {};
              return (
                <tr key={k} style={estilo}>
                  <td style={recuo}>{r.conta}</td>
                  {dre.meses.map((m, j) => (
                    <Fragment key={m}>
                      <td className="n">{mostra(r.valores[j])}</td>
                      <td className="n hide-s" style={{ color: "var(--mute)" }}>{r.av[j].n == null ? r.av[j].txt || "" : pc(r.av[j].n!)}</td>
                      {j > 0 && <td className="n hide-m" style={{ color: "var(--mute)" }}>{r.ah[j].n == null ? r.ah[j].txt || "" : pct(r.ah[j].n!)}</td>}
                    </Fragment>
                  ))}
                  <td className="n hide-s">{mostra(r.acum)}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </details>

      {atrasos && <JurosAtraso dre={dre} lista={atrasos.lista} meses={atrasos.meses} />}

      {dre.foraDaDre.length > 0 && (
        <div className="card c6">
          <div className="ch"><h2>Saídas de caixa fora da DRE</h2></div>
          <div className="scroll"><table>
            <thead><tr><th>Item</th>{dre.meses.map((m) => <th key={m} className="n">{m}</th>)}</tr></thead>
            <tbody>{dre.foraDaDre.map((r) => <tr key={r.conta}><td>{r.conta}</td>{r.valores.map((x, j) => <td key={j} className="n">{mostra(x)}</td>)}</tr>)}</tbody>
          </table></div>
        </div>
      )}
      {dre.indicadores.length > 0 && (
        <div className="card c6">
          <div className="ch"><h2>Indicadores</h2></div>
          <div className="scroll"><table>
            <thead><tr><th>Indicador</th>{dre.meses.map((m) => <th key={m} className="n">{m}</th>)}</tr></thead>
            <tbody>{dre.indicadores.map((r) => <tr key={r.conta}><td>{r.conta}</td>{r.valores.map((x, j) => <td key={j} className="n" style={x.n == null ? { color: "var(--mute)" } : undefined}>{mostra(x)}</td>)}</tr>)}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}
