// DRE mensal (regime de competência), lida da planilha "DRE Santo André".
import { Fragment } from "react";
import { Kpi, Pill } from "@/components/ui";
import { brl, pc, pct } from "@/lib/formato";
import { carregarDre } from "@/lib/planilhas/drePagina";
import type { LinhaDre, Valor } from "@/lib/planilhas/lerDre";
import { JurosAtraso } from "@/components/JurosAtraso";
import { atrasosDaLoja } from "@/lib/jurosAtraso";
import { mesDaDre } from "@/lib/criaFluxoDcc";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";

const mostra = (v: Valor) => (v.n == null ? v.txt || "–" : v.pct ? pc(v.n) : brl(v.n));
const acha = (ls: LinhaDre[], comeco: string) => ls.find((l) => l.conta.toUpperCase().startsWith(comeco));

export default async function Dre() {
  const { dados, quadro } = await carregarDre();
  if (!dados) return <div className="grid">{quadro}</div>;
  const { dre } = dados;
  // Juros e multa de boleto pago com atraso (extrato do Itaú), desde o primeiro mês da DRE
  const sessao = await lojaAtual();
  const primeiro = dre.meses.map(mesDaDre).filter(Boolean).sort()[0] ?? hojeISO().slice(0, 7);
  const atrasos = sessao?.loja ? await atrasosDaLoja(sessao.loja.id, primeiro + "-01", hojeISO()).catch(() => null) : null;
  const fechados = dre.situacao.map((s, i) => (/fechado/i.test(s) ? i : -1)).filter((i) => i >= 0);
  const i = fechados[fechados.length - 1] ?? dre.meses.length - 1;
  const ant = fechados[fechados.length - 2];
  const mes = dre.meses[i] ?? "";
  const lucro = acha(dre.linhas, "13."), bruto = acha(dre.linhas, "5."), ebitda = acha(dre.linhas, "7."), cmv = acha(dre.linhas, "4."), liquida = acha(dre.linhas, "3.");
  const v = (l: LinhaDre | undefined, k: number | undefined) => (l && k != null ? l.valores[k]?.n ?? null : null);
  const varLucro = v(lucro, i) != null && v(lucro, ant) ? v(lucro, i)! / v(lucro, ant)! - 1 : null;

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="chart" rotulo={`Lucro líquido (${mes})`} valor={v(lucro, i) == null ? "—" : brl(v(lucro, i)!)} detalhe={lucro?.av[i]?.n != null ? <Pill tipo={v(lucro, i)! >= 0 ? "p-ok" : "p-bad"}>{pc(lucro.av[i].n!)} da receita</Pill> : ""} cor={(v(lucro, i) ?? 0) >= 0 ? "g" : "r"} />
      <Kpi icone="pct" rotulo={`Margem bruta (${mes})`} valor={bruto?.av[i]?.n != null ? pc(bruto.av[i].n!) : "—"} detalhe={cmv?.av[i]?.n != null ? "CMV " + pc(Math.abs(cmv.av[i].n!)) + " da receita" : ""} />
      <Kpi icone="wallet" rotulo={`EBITDA (${mes})`} valor={v(ebitda, i) == null ? "—" : brl(v(ebitda, i)!)} detalhe={ebitda?.av[i]?.n != null ? pc(ebitda.av[i].n!) + (ant != null && ebitda.av[ant]?.n != null ? ` · ${dre.meses[ant]} ${pc(ebitda.av[ant].n!)}` : "") : ""} />
      <Kpi icone="alert" rotulo={ant != null ? `Lucro ${mes} × ${dre.meses[ant]}` : "Receita líquida"} valor={varLucro != null ? pct(varLucro) : v(liquida, i) != null ? brl(v(liquida, i)!) : "—"}
        detalhe={ant != null && v(lucro, ant) != null ? `${dre.meses[ant]}: ${brl(v(lucro, ant)!)}` : ""} cor={varLucro != null && varLucro < 0 ? "y" : "g"} />

      <div className="card c12">
        <div className="ch"><h2>DRE</h2><span className="sub2">Regime de competência · {dre.meses.map((m, k) => `${m}: ${dre.situacao[k] || "—"}`).join(" · ")}</span></div>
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
      </div>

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
