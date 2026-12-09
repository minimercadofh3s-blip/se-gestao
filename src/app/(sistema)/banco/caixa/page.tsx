// Banco › Caixa da loja: dinheiro, sangria e diferença de caixa de cada dia (dados reais dos fechamentos).
import Link from "next/link";
import { redirect } from "next/navigation";
import { Kpi, Pill } from "@/components/ui";
import { MesNav } from "@/components/MesNav";
import { brl, pc } from "@/lib/formato";
import { ddmm, hojeISO } from "@/lib/datas";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { diasDoMes, diferenca } from "@/lib/fluxo";
import { mesValido } from "@/lib/meses";
import { dinheiroDaLoja } from "@/lib/dinheiroLoja";

const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default async function Caixa({ searchParams }: PageProps<"/banco/caixa">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const atual = hojeISO().slice(0, 7);
  const mes = mesValido((await searchParams).mes, atual);
  const dias = diasDoMes(mes);
  const [fs, agora] = await Promise.all([
    fechamentosDaLoja(sessao.loja.id, dias[0], dias[dias.length - 1]),
    dinheiroDaLoja(sessao.loja.id, hojeISO()).catch(() => null),
  ]);

  const difs = fs.map(diferenca);
  const dif = difs.reduce((s, d) => s + d, 0);
  const faltas = difs.filter((d) => d < 0), sobras = difs.filter((d) => d > 0);
  const sangria = fs.reduce((s, f) => s + f.sangria, 0);
  const dinheiro = fs.reduce((s, f) => s + f.dinheiro, 0);
  const venda = fs.reduce((s, f) => s + f.vendaSistema, 0);

  return (
    <div className="grid">
      <div className="c12"><MesNav mes={mes} atual={atual} caminho="/banco/caixa" /></div>
      {agora && (
        <div className="card c12">
          <div className="ch"><h2>Dinheiro que deve ter agora</h2><span className="sub2">gaveta + cofre</span></div>
          <div className="scroll"><table>
            <tbody>
              <tr><td>Tinha na abertura ({ddmm(agora.abertura)}, Cria Fluxo › Parâmetros)</td><td className="n">{brl(agora.tinha)}</td></tr>
              <tr><td>+ Dinheiro dos fechamentos depois dela{agora.diasVenda ? ` (${agora.diasVenda} ${agora.diasVenda === 1 ? "dia" : "dias"})` : ""}</td><td className="n">+ {brl(agora.vendas)}</td></tr>
              {agora.sangria > 0 && <tr><td className="sub2">Sangrias: {brl(agora.sangria)} (já ficaram fora do dinheiro contado; não descontam de novo)</td><td /></tr>}
              {agora.pagos.map((p, i) => <tr key={i}><td>− Pago em dinheiro {ddmm(p.dia)} · {p.nome}</td><td className="n">− {brl(p.valor)}</td></tr>)}
              <tr style={{ fontWeight: 700, background: "var(--soft)" }}><td>= Deve ter agora</td><td className="n">{brl(agora.agora)}</td></tr>
            </tbody>
          </table></div>
          <div className="cb"><p className="sub2">{agora.semFech.length
            ? `Falta lançar o fechamento de ${agora.semFech.slice(-3).map(ddmm).join(", ")}: o dinheiro desse dia ainda não entrou.`
            : "Conte o dinheiro: se não bater, falta lançar algum pagamento em dinheiro."}</p></div>
        </div>
      )}
      <Kpi icone="check" rotulo="Diferença acumulada" valor={(dif > 0 ? "+" : "") + brl(dif)}
        detalhe={fs.length ? <Pill tipo={dif >= 0 ? "p-ok" : "p-bad"}>{dif >= 0 ? "sobra" : "falta"}</Pill> : "—"} cor={dif >= 0 ? "g" : "r"} />
      <Kpi icone="cal" rotulo="Dias com falta / sobra" valor={`${faltas.length} / ${sobras.length}`} detalhe={faltas.length ? "maior falta " + brl(Math.min(...faltas)) : "nenhuma falta"} />
      <Kpi icone="cash" rotulo="Sangrias" valor={brl(sangria)} detalhe="No mês" />
      <Kpi icone="wallet" rotulo="Dinheiro recebido" valor={brl(dinheiro)} detalhe={venda ? pc(dinheiro / venda) + " das vendas" : "—"} />
      <div className="card c12">
        <div className="ch"><h2>Movimento do caixa</h2><Link className="sub2" href={`/vendas?mes=${mes}`}>Lançar ou corrigir no Fluxo de caixa</Link></div>
        {fs.length === 0 ? (
          <div className="cb"><p className="sub2">Nenhum fechamento lançado neste mês.</p></div>
        ) : (
          <div className="scroll"><table>
            <thead><tr><th>Data</th><th className="n">Dinheiro</th><th className="n">Sangria</th><th className="n">Diferença</th><th className="hide-s">Observação</th></tr></thead>
            <tbody>
              {fs.map((f, i) => (
                <tr key={f.data}>
                  <td><b>{ddmm(f.data)}</b><span className="s">{SEM[new Date(f.data + "T12:00:00Z").getUTCDay()]}</span></td>
                  <td className="n">{brl(f.dinheiro)}</td>
                  <td className="n">{brl(f.sangria)}</td>
                  <td className="n"><Pill tipo={difs[i] >= 0 ? "p-ok" : "p-bad"}>{(difs[i] > 0 ? "+" : "") + brl(difs[i])}</Pill></td>
                  <td className="hide-s" style={f.observacao ? undefined : { color: "var(--mute)" }}>{f.observacao || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
