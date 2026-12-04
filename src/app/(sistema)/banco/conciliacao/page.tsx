// Banco › Conciliação: fechamento por semana e itens a explicar (planilha Conciliação Bancária Itaú, aba Resumo do mês).
import { redirect } from "next/navigation";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { lojaAtual } from "@/lib/dados";
import { nomeMes, quandoFoi } from "@/lib/datas";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";

export default async function Conciliacao() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const c = await conciliacoesDaLoja(sessao.loja.cnpj);
  const ult = c?.lista.at(-1);
  if (!ult) {
    return (
      <div className="card"><div className="soon">
        <h3>Conciliação ainda não ligada</h3>
        <p>{c?.erro ?? "Coloque a planilha de Conciliação Bancária Itaú na pasta SE Gestão do Drive."}</p>
      </div></div>
    );
  }
  const fechadas = ult.semanas.filter((s) => s.saldoFinal !== null);
  const bateram = fechadas.filter((s) => /bateu/i.test(s.bate));
  const abertas = ult.pendencias.filter((p) => !/resolvid/i.test(p.status));
  const mes = nomeMes(ult.mes + "-01");

  return (
    <div className="grid">
      <Kpi icone="check" rotulo="Semanas conferidas" valor={`${bateram.length} de ${fechadas.length}`}
        detalhe={<Pill tipo={bateram.length === fechadas.length ? "p-ok" : "p-warn"}>{bateram.length === fechadas.length ? "saldo bateu em todas" : "tem semana que não bateu"}</Pill>} cor={bateram.length === fechadas.length ? "g" : "y"} />
      <Kpi icone="up" rotulo={"Entradas em " + mes} valor={brl(soma(fechadas.map((s) => s.entradas ?? 0)))} detalhe="cartão, Pix e devoluções" cor="g" />
      <Kpi icone="down" rotulo={"Saídas em " + mes} valor={brl(soma(fechadas.map((s) => s.saidas ?? 0)))} detalhe="boletos, Pix e despesas" cor="r" />
      <Kpi icone="alert" rotulo="Pendências em aberto" valor={String(abertas.length)} detalhe={brl(soma(abertas.map((p) => p.valor ?? 0))) + " a explicar"} cor={abertas.length ? "y" : "g"} />

      <div className="card c12">
        <div className="ch"><h2>Fechamento por semana</h2><span className="sub2">Itaú · ag. 6664 · c/c 99096-4 · lido em {quandoFoi(c!.lidoEm)}</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Semana</th><th className="n">Saldo inicial</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo final</th><th className="n hide-s">Boletos previstos</th><th className="n hide-s">Boletos pagos</th><th>Situação</th></tr></thead>
          <tbody>
            {ult.semanas.map((s) => s.saldoFinal === null ? (
              <tr key={s.semana}><td><b>{s.semana}</b></td><td colSpan={4} style={{ color: "var(--mute)" }}>{s.bate || "Aguardando extrato"}</td><td className="hide-s" /><td className="hide-s" /><td><Pill tipo="p-mute">Pendente</Pill></td></tr>
            ) : (
              <tr key={s.semana}>
                <td><b>{s.semana.split(" · ")[0]}</b><span className="s">{s.semana.split(" · ")[1] ?? ""}</span></td>
                <td className="n">{brl(s.saldoInicial ?? 0)}</td>
                <td className="n" style={{ color: "var(--ok)" }}>+{brl(s.entradas ?? 0)}</td>
                <td className="n" style={{ color: "var(--bad)" }}>−{brl(s.saidas ?? 0)}</td>
                <td className="n"><b>{brl(s.saldoFinal)}</b></td>
                <td className="n hide-s">{brl(s.previstos ?? 0)}</td>
                <td className="n hide-s">{brl(s.pagos ?? 0)}</td>
                <td><Pill tipo={/bateu/i.test(s.bate) ? "p-ok" : "p-warn"}>{/bateu/i.test(s.bate) ? "Conciliado" : s.bate || "Conferir"}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Itens a explicar</h2><span className="sub2">abertos primeiro · passam para a próxima conciliação</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Item</th><th className="hide-s">O que fazer</th><th className="n">Valor</th><th>Status</th></tr></thead>
          <tbody>
            {[...abertas, ...ult.pendencias.filter((p) => /resolvid/i.test(p.status))].map((p, i) => (
              <tr key={i}>
                <td><b>{p.item}</b><span className="s">{p.semana}</span></td>
                <td className="hide-s" style={{ color: "var(--ink2)" }}>{p.oQueFazer}</td>
                <td className="n">{p.valor !== null ? brl(p.valor) : "—"}</td>
                <td><Pill tipo={/resolvid/i.test(p.status) ? "p-ok" : "p-warn"}>{p.status || "Aberto"}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
