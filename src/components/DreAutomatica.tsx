// DRE automática: a tela (a conta está em src/lib/dreAuto.ts). Mostra ao lado o valor da planilha DRE, para conferir.
import { Fragment } from "react";
import Link from "next/link";
import { Kpi, CardTopo } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import type { DreAuto } from "@/lib/dreAuto";

const dif = (a: number, b: number | null | undefined) => (b == null ? "" : Math.abs(a - b) < 1 ? "✓" : (a - b > 0 ? "+" : "−") + brl(Math.abs(a - b)).replace("R$ ", ""));

export function DreAutomatica({ d, planilhaGrupo, temPlanilha }: { d: DreAuto; planilhaGrupo: Map<string, number | null>; temPlanilha: boolean }) {
  const pend = d.checklist.filter((c) => !c.ok).length;
  const pctRL = (v: number) => (d.receitaLiquida ? pc(v / d.receitaLiquida) : "");
  const total = (nome: string, v: number, forte = false) => (
    <tr className={"da-tot" + (forte ? " forte" : "")}><td>{nome}</td><td className="n">{brl(v)}</td><td className="n hide-s">{pctRL(v)}</td>{temPlanilha && <td className="n" />}</tr>
  );
  return (
    <>
      <Kpi icone="chart" rotulo="Receita bruta" valor={brl(d.receitaBruta)} detalhe={`${d.diasComFechamento} de ${d.diasDoMes} dias lançados`} />
      <Kpi icone="cart" rotulo="Lucro bruto" valor={brl(d.lucroBruto)} detalhe={pctRL(d.lucroBruto) + " da receita líquida"} />
      <Kpi icone="wallet" rotulo="Despesas operacionais" valor={brl(d.despesas)} detalhe={pctRL(d.despesas) + " da receita líquida"} />
      <Kpi icone="check" rotulo="Lucro líquido" valor={brl(d.lucro)} detalhe={pctRL(d.lucro) + " da receita líquida"} cor={d.lucro >= 0 ? "g" : "r"} />

      <div className="card c8">
        <CardTopo titulo="DRE do mês, montada com o que está lançado">{d.emAndamento && <span className="pill p-info">parcial: {d.diasComFechamento} de {d.diasDoMes} dias</span>}</CardTopo>
        {d.emAndamento && <p className="sub2" style={{ margin: "0 20px 10px" }}>Mês em andamento: as contas do mês inteiro (aluguel, energia) já entram, mas a venda só dos dias fechados. Sem inventário, as compras do mês contam inteiras no CMV. O resultado só fica certo no fechamento.</p>}
        <div className="scroll"><table className="da">
          <thead><tr><th>Conta</th><th className="n">Site</th><th className="n hide-s">AV %</th>{temPlanilha && <th className="n">Planilha</th>}</tr></thead>
          <tbody>
            {d.grupos.map((g) => (
              <Fragment key={g.cod}>
                <tr className="da-g"><td>{g.cod}. {g.nome}</td><td className="n">{brl(g.total)}</td><td className="n hide-s">{pctRL(g.total)}</td>
                  {temPlanilha && <td className="n">{planilhaGrupo.get(g.cod) != null ? <>{brl(planilhaGrupo.get(g.cod)!)} <small className={dif(g.total, planilhaGrupo.get(g.cod)) === "✓" ? "ok" : "bad"}>{dif(g.total, planilhaGrupo.get(g.cod))}</small></> : "–"}</td>}
                </tr>
                {g.linhas.filter((l) => l.valor || l.planilha).map((l) => (
                  <tr key={l.nome} className="da-l">
                    <td>{l.nome}<small>{l.fonte}{l.qtd > 1 ? ` · ${l.qtd}` : ""}{l.estimado ? " · estimado" : ""}</small></td>
                    <td className="n">{brl(l.valor)}</td><td className="n hide-s">{pctRL(l.valor)}</td>
                    {temPlanilha && <td className="n">{l.planilha != null ? brl(l.planilha) : ""}</td>}
                  </tr>
                ))}
                {g.cod === "2" && total("3. (=) Receita líquida", d.receitaLiquida)}
                {g.cod === "4" && total("5. (=) Lucro bruto", d.lucroBruto)}
                {g.cod === "6.6" && total("7. (=) EBITDA", d.ebitda)}
              </Fragment>
            ))}
            {total("13. (=) Lucro líquido do mês", d.lucro, true)}
          </tbody>
        </table></div>
        {d.fora.length > 0 && (
          <div className="cb"><p className="sub2" style={{ margin: "0 0 6px" }}><b>Fora da DRE</b> (saída de caixa que não é despesa)</p>
            {d.fora.map((f) => <div key={f.nome} className="kv"><span>{f.nome}<small>{f.qtd} {f.qtd === 1 ? "lançamento" : "lançamentos"}</small></span><b>{brl(f.valor)}</b></div>)}
          </div>
        )}
      </div>

      <div className="card c4">
        <CardTopo titulo="Checklist do fechamento">{pend ? <span className="pill p-warn">{pend} {pend === 1 ? "pendência" : "pendências"}</span> : <span className="pill p-ok">Tudo lançado</span>}</CardTopo>
        <div className="cb da-check">
          {d.checklist.map((c, k) => (
            <div key={k} className={"da-ci " + (c.ok ? "ok" : "warn")}>
              <span>{c.ok ? "✓" : "!"}</span><p>{c.texto}</p>
              {!c.ok && c.link && <Link className="btn-sec" href={c.link.href}>{c.link.texto}</Link>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
