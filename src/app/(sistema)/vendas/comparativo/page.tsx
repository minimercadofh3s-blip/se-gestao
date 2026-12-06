// Vendas › Comparativo: a planilha "Vendas – Comparativo" dentro do sistema (abas Diário, Mensal e Base de Dados).
import { redirect } from "next/navigation";
import { GraficoVendas } from "@/components/Graficos";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { Kpi, Pill } from "@/components/ui";
import { brl, pct, soma } from "@/lib/formato";
import { lojaAtual } from "@/lib/dados";
import { ddmm, somarDias } from "@/lib/datas";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";
import type { LinhaMes } from "@/lib/planilhas/lerComparativo";

const int = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR"));
const tk = (f: number | null, c: number | null) => (f == null || !c ? null : f / c);
function Var({ a, b }: { a: number | null; b: number | null }) {
  if (a == null || b == null || !b) return <Pill tipo="p-mute">Aguardando</Pill>;
  return <Pill tipo={a >= b ? "p-ok" : "p-bad"}>{pct(a / b - 1)}</Pill>;
}
const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const diaSem = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

function TabelaMeses({ linhas }: { linhas: LinhaMes[] }) {
  return (
    <div className="scroll"><table>
      <thead><tr><th>Período</th><th className="n">Faturamento</th><th className="n">Clientes</th><th className="n">Ticket médio</th><th className="n hide-s">Cancelamentos</th></tr></thead>
      <tbody>
        {linhas.map((m) => (
          <tr key={m.nome}>
            <td><b>{m.nome}</b></td>
            <td className="n">{m.fat == null ? "—" : brl(m.fat)}</td>
            <td className="n">{int(m.cli)}</td>
            <td className="n">{tk(m.fat, m.cli) == null ? "—" : brl(tk(m.fat, m.cli)!)}</td>
            <td className="n hide-s">{m.cancel == null ? "—" : brl(m.cancel)}{m.cancelQtd != null && <span className="s">{m.cancelQtd} vendas</span>}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

export default async function Comparativo() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const r = await comparativoDaLoja(sessao.loja.cnpj);
  if (!r) return <div className="aviso-exemplo">Esta loja ainda não tem a planilha de comparativo de vendas ligada ao sistema.</div>;
  const quadro = <AtualizarPlanilha titulo="Planilha Vendas – Comparativo" ultima={r.lidoEm ?? null} erro={r.erro ?? null} />;
  if (!r.dados) return <div className="grid"><div className="card c12">{quadro}</div></div>;
  const c = r.dados;

  const vendidos = c.dias.filter((d) => d.fat != null);
  const fA = soma(vendidos.map((d) => d.fat!)), fB = soma(vendidos.map((d) => d.fatAnt ?? 0));
  const cA = soma(vendidos.map((d) => d.cli ?? 0)), cB = soma(vendidos.map((d) => d.cliAnt ?? 0));
  const [mesAtual, mesAnt, anoAnt] = c.acumulado;

  // Semanas (seg a dom) da Base de Dados, da mais nova para a mais velha.
  const semanas = new Map<string, typeof c.base>();
  for (const d of c.base) {
    const seg = somarDias(d.data, -((diaSem(d.data) + 6) % 7));
    semanas.set(seg, [...(semanas.get(seg) ?? []), d]);
  }
  const listaSemanas = [...semanas.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 10);
  const ultimos = c.base.slice(-28);

  return (
    <div className="grid">
      <div className="card c12">{quadro}</div>
      <Kpi icone="chart" rotulo="Faturamento da semana" valor={brl(fA)} detalhe={<><Var a={fA} b={fB} /> vs {brl(fB)} (mesmos dias)</>} cor={fA >= fB ? "g" : "r"} />
      <Kpi icone="users" rotulo="Clientes" valor={int(cA)} detalhe={<><Var a={cA} b={cB} /> vs {int(cB)}</>} cor={cA >= cB ? "g" : "r"} />
      <Kpi icone="cart" rotulo="Ticket médio" valor={cA ? brl(fA / cA) : "—"} detalhe={<><Var a={cA ? fA / cA : null} b={cB ? fB / cB : null} /> vs {cB ? brl(fB / cB) : "—"}</>} cor={cA && cB && fA / cA >= fB / cB ? "g" : "r"} />
      <Kpi icone="cal" rotulo={mesAtual?.nome ?? "Mês atual"} valor={mesAtual?.fat != null ? brl(mesAtual.fat) : "—"}
        detalhe={mesAnt ? <><Var a={mesAtual?.fat ?? null} b={mesAnt.fat} /> vs mês passado{anoAnt ? <> · <Var a={mesAtual?.fat ?? null} b={anoAnt.fat} /> vs ano passado</> : null}</> : ""} />

      <div className="card c12">
        <div className="ch"><h2>Faturamento por dia</h2>
          <div className="legend"><span><i style={{ background: "var(--brand)" }} />Semana atual</span><span><i style={{ background: "#d6d3d1" }} />Semana anterior</span></div>
        </div>
        <div className="cb"><GraficoVendas dados={c.dias.map((d) => ({ rotulo: d.dia.slice(0, 3), detalhe: d.periodo, atual: d.fat, anterior: d.fatAnt }))} /></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Comparativo por dia</h2><span className="sub2">{c.explicacao}</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Dia</th><th className="n">Faturamento</th><th className="n">Clientes</th><th className="n">Ticket</th><th className="n hide-m">Semana anterior</th><th className="n">Variação</th><th className="hide-s">Leitura do dia</th></tr></thead>
          <tbody>
            {c.dias.map((d) => (
              <tr key={d.dia}>
                <td><b>{d.dia}</b><span className="s">{d.periodo}</span></td>
                <td className="n">{d.fat == null ? "—" : brl(d.fat)}{d.cancel ? <span className="s">Cancel. {brl(d.cancel)}</span> : null}</td>
                <td className="n">{int(d.cli)}</td>
                <td className="n">{tk(d.fat, d.cli) == null ? "—" : brl(tk(d.fat, d.cli)!)}</td>
                <td className="n hide-m">{d.fatAnt == null ? "—" : brl(d.fatAnt)}<span className="s">{d.periodoAnt} · {int(d.cliAnt)} clientes</span></td>
                <td className="n"><Var a={d.fat} b={d.fatAnt} /></td>
                <td className="hide-s">{d.fat == null ? "" : d.leitura}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total (dias com venda)</td><td className="n">{brl(fA)}</td><td className="n">{int(cA)}</td><td className="n">{cA ? brl(fA / cA) : "—"}</td><td className="n hide-m">{brl(fB)}</td><td className="n"><Var a={fA} b={fB} /></td><td className="hide-s" /></tr></tfoot>
        </table></div>
      </div>

      <div className="card c6">
        <div className="ch"><h2>Acumulado do mês</h2><span className="sub2">{c.mensalTitulo}</span></div>
        <TabelaMeses linhas={c.acumulado} />
      </div>
      <div className="card c6">
        <div className="ch"><h2>Meses fechados</h2></div>
        <TabelaMeses linhas={c.fechados} />
        {c.observacao && <div className="cb"><p className="sub2">{c.observacao}</p></div>}
      </div>

      <div className="card c12">
        <div className="ch"><h2>Semanas (seg. a dom.)</h2><span className="sub2">Da aba Base de Dados · um registro por dia (o dia todo quando houver)</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Semana</th><th className="n">Dias</th><th className="n">Faturamento</th><th className="n">Clientes</th><th className="n">Ticket médio</th><th className="n hide-s">Média por dia</th></tr></thead>
          <tbody>
            {listaSemanas.map(([seg, ds]) => {
              const f = soma(ds.map((d) => d.fat)), cl = soma(ds.map((d) => d.cli));
              return (
                <tr key={seg}>
                  <td><b>{ddmm(seg)} a {ddmm(somarDias(seg, 6))}</b>{ds.length < 7 && <span className="s">Faltam {7 - ds.length} dias na planilha</span>}</td>
                  <td className="n">{ds.length}</td>
                  <td className="n">{brl(f)}</td>
                  <td className="n">{int(cl)}</td>
                  <td className="n">{cl ? brl(f / cl) : "—"}</td>
                  <td className="n hide-s">{brl(f / ds.length)}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Últimos dias registrados</h2><span className="sub2">{ultimos.length} dias</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Data</th><th className="hide-s">Período</th><th className="n">Faturamento</th><th className="n">Clientes</th><th className="n">Ticket</th><th className="n hide-s">Cancelamentos</th></tr></thead>
          <tbody>
            {[...ultimos].reverse().map((d) => (
              <tr key={d.data}>
                <td><b>{SEM[diaSem(d.data)]} {ddmm(d.data)}</b>{!d.diaTodo && <> <Pill tipo="p-warn">Parcial</Pill></>}</td>
                <td className="hide-s">{d.periodo}</td>
                <td className="n">{brl(d.fat)}</td>
                <td className="n">{int(d.cli)}</td>
                <td className="n">{d.cli ? brl(d.fat / d.cli) : "—"}</td>
                <td className="n hide-s">{brl(d.cancel)}<span className="s">{d.cancelQtd} vendas</span></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
