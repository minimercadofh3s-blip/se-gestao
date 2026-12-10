// Margem › Alertas de produto (aba "Alertas de Margem"): o aviso mais recente de cada produto.
import Link from "next/link";
import { Kpi, Pill } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { ddmm, hojeISO, somarDias } from "@/lib/datas";
import { carregarPainel } from "@/lib/planilhas/painelPagina";
import type { Alerta } from "@/lib/planilhas/lerPainel";
import { BotaoPdf } from "@/components/BotaoPdf";

const PERIODOS: [string, number][] = [["7", 7], ["15", 15], ["30", 30]];
const grupo = (t: string) => (/preju/i.test(t) ? "Prejuízo" : /custo errado/i.test(t) ? "Custo errado" : "Margem baixa");
const ETQ: Record<string, string> = { "Prejuízo": "p-bad", "Custo errado": "p-warn", "Margem baixa": "p-info" };

export default async function Alertas({ searchParams }: PageProps<"/margem/alertas">) {
  const { dados, quadro } = await carregarPainel();
  if (!dados) return <div className="grid">{quadro}</div>;
  const sp = await searchParams;
  const dias = PERIODOS.find((p) => p[0] === sp.dias)?.[1] ?? 7;
  const desde = somarDias(hojeISO(), -(dias - 1));
  const recentes = new Map<string, Alerta & { vezes: number }>();
  for (const a of dados.alertas) {
    if (a.data < desde) continue;
    const k = a.id || a.produto;
    const v = recentes.get(k);
    recentes.set(k, { ...a, vezes: (v?.vezes ?? 0) + 1 });
  }
  const lista = [...recentes.values()].sort((a, b) => (a.data + a.hora < b.data + b.hora ? 1 : -1));
  const por = (g: string) => lista.filter((a) => grupo(a.tipo) === g);

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="alert" rotulo="Vendendo com prejuízo" valor={String(por("Prejuízo").length)} detalhe="Preço abaixo do custo" cor={por("Prejuízo").length ? "r" : "g"} />
      <Kpi icone="box" rotulo="Custo errado" valor={String(por("Custo errado").length)} detalhe="Caixa lançada como unidade" cor="y" />
      <Kpi icone="pct" rotulo="Margem baixa" valor={String(por("Margem baixa").length)} detalhe="Abaixo de 30%" />
      <Kpi icone="cal" rotulo="Período" valor={`${dias} dias`} detalhe={<>{PERIODOS.map(([k, n]) => <Link key={k} href={`/margem/alertas?dias=${k}`} style={{ marginRight: 8, fontWeight: n === dias ? 700 : 400 }}>{n} dias</Link>)}</>} />

      {(["Prejuízo", "Custo errado", "Margem baixa"] as const).map((g) => por(g).length > 0 && (
        <div className="card c12" key={g}>
          <div className="ch"><h2>{g}</h2><span className="sub2">{por(g).length} produtos · aviso mais recente de cada um desde {ddmm(desde)}</span><BotaoPdf texto="Imprimir para conferir" soCartao /></div>
          <div className="scroll"><table>
            <thead><tr><th>Produto</th><th className="n">Custo</th><th className="n">Preço</th><th className="n">Margem</th><th className="hide-s">Último aviso</th><th className="hide-s">Status</th><th className="so-print">Corrigido</th></tr></thead>
            <tbody>
              {por(g).map((a) => (
                <tr key={a.id + a.produto}>
                  <td><b>{a.produto}</b><span className="s">ID {a.id}{a.vezes > 1 ? ` · avisado ${a.vezes} vezes` : ""}</span></td>
                  <td className="n">{a.custo == null ? "—" : brl(a.custo)}</td>
                  <td className="n">{a.preco == null ? "—" : brl(a.preco)}</td>
                  <td className="n">{a.margem == null ? <Pill tipo={ETQ[g]}>—</Pill> : <Pill tipo={ETQ[g]}>{pc(a.margem)}</Pill>}</td>
                  <td className="hide-s">{ddmm(a.data)} {a.hora}</td>
                  <td className="hide-s">{a.status}</td>
                  <td className="so-print" />
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      ))}
      {!lista.length && <div className="card c12"><div className="cb"><p className="sub2">Nenhum alerta neste período.</p></div></div>}
    </div>
  );
}
