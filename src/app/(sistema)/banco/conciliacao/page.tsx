// Banco › Conciliação. Com o extrato OFX anexado, o site faz a conciliação da semana (saldo, perguntas, para onde foi o dinheiro);
// meses sem extrato mostram a planilha Conciliação Bancária Itaú (aba Resumo do mês).
import Link from "next/link";
import { redirect } from "next/navigation";
import { AnexarExtrato, BuscarNoBanco } from "@/components/extrato/AnexarExtrato";
import { openFinanceLigado } from "@/lib/extrato/openFinance";
import { ExtratoMes } from "@/components/extrato/ExtratoMes";
import { extratoDaLoja, resumosDoExtrato } from "@/lib/extrato/dados";
import { resumoDoMes, semanasDoMes } from "@/lib/extrato/resumo";
import { ddmmaaaa, diaUtilAnterior, hojeISO, somarDias } from "@/lib/datas";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { relatorioDaSemana, type Resposta } from "@/lib/extrato/relatorioSemana";
import { RelatorioSemana } from "@/components/extrato/RelatorioSemana";
import { nomeMes, quandoFoi } from "@/lib/datas";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";

const somarMes1 = (iso: string) => { const [a, m] = iso.split("-").map(Number); return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10); };

export default async function Conciliacao({ searchParams }: { searchParams: Promise<{ mes?: string; semana?: string }> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const { mes: pedido, semana: semPedida } = await searchParams;
  const hoje = hojeISO();
  const [c, ext] = await Promise.all([
    conciliacoesDaLoja(sessao.loja.cnpj).catch(() => null),
    extratoDaLoja(sessao.loja, somarDias(hoje, -400), hoje),
  ]);
  const resumos = resumosDoExtrato(ext);
  const ultimoDia = ext.lancamentos.reduce<string | null>((m, l) => (!m || l.data > m ? l.data : m), null);
  const meses = [...new Set([...(c?.lista ?? []).map((x) => x.mes), ...resumos.map((x) => x.mes)])].sort();
  const mesVer = pedido && meses.includes(pedido) ? pedido : meses.at(-1);
  const podeResponder = ["dono", "gerente"].includes(sessao.loja.papel);
  // Semanas do mês com extrato: o mês mais recente abre na última semana (a que acabou de ser anexada).
  const doMes = resumos.find((x) => x.mes === mesVer);
  const semanas = doMes ? semanasDoMes(doMes.mes, doMes.ate) : [];
  // Semana que ainda não terminou (ex.: segunda com o extrato de hoje): abre na anterior, a que acabou de fechar.
  const fechou = (x: { fim: string }) => new Date(x.fim + "T12:00:00Z").getUTCDay() === 0 || somarDias(x.fim, 1).slice(0, 7) !== x.fim.slice(0, 7);
  const padrao = semanas.length > 1 ? (fechou(semanas.at(-1)!) ? semanas.at(-1)! : semanas.at(-2)!) : null;
  const semVer = semPedida === "mes" ? null : semanas.find((x) => x.ini === semPedida)?.ini ?? (!semPedida && mesVer === resumos.at(-1)?.mes && padrao ? padrao.ini : null);
  const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const topo = (
    <div className="card c12">
      <div className="ch"><h2>Extrato do Itaú</h2><span className="sub2">Toda segunda: no app do Itaú, Extrato › Exportar › OFX, e anexe aqui</span></div>
      {ultimoDia && <p className="ex-ultimo">Extrato no site até <b>{ddmmaaaa(ultimoDia)}</b>. Exporte o próximo começando em <b>{ddmmaaaa(diaUtilAnterior(ultimoDia))}</b>: o Itaú lança na segunda o que aconteceu no sábado e no domingo, e o site põe cada lançamento no dia em que aconteceu. O que se repetir não entra duas vezes.</p>}
      <div className="ex-corpo">
      {ext.falta ? <p className="entrada-msg erro">Falta criar as tabelas do extrato no banco de dados: no Supabase, abra SQL Editor, cole o arquivo supabase/migrations/0017_extrato.sql e clique em Run.</p>
        : podeResponder ? <>{openFinanceLigado() && <BuscarNoBanco />}<AnexarExtrato /></> : <p className="hf-mute">O dono ou o gerente anexam o extrato.</p>}
      {meses.length > 1 && (
        <div className="ex-meses">
          {meses.map((m) => <Link key={m} href={"?mes=" + m} className={m === mesVer ? "on" : ""}>{nomeMes(m + "-01")}{resumos.some((x) => x.mes === m) ? "" : " · planilha"}</Link>)}
        </div>
      )}
      {semanas.length > 1 && (
        <div className="ex-meses ex-semanas">
          <Link href={`?mes=${mesVer}&semana=mes`} className={!semVer ? "on" : ""}>Mês inteiro</Link>
          {semanas.map((x, i) => {
            // Semana cheia (até domingo ou o fim do mês); se o extrato ainda não chegou ao fim dela, avisa até onde vai.
            const cheia = [somarDias(x.ini, 6 - ((new Date(x.ini + "T12:00:00Z").getUTCDay() + 6) % 7)), somarDias(somarMes1(x.ini), -1)].sort()[0];
            return <Link key={x.ini} href={`?mes=${mesVer}&semana=${x.ini}`} className={x.ini === semVer ? "on" : ""}>Semana {i + 1}<small>{dm(x.ini)} a {dm(cheia)}</small>{x.fim < cheia && <small className="ex-parcial">extrato só até {dm(x.fim)}</small>}</Link>;
          })}
        </div>
      )}
      </div>
    </div>
  );
  const doExtrato = doMes && semVer ? resumoDoMes(ext.lancamentos, ext.saldos, doMes.mes, semVer) : doMes;
  if (doExtrato && semVer) {
    // Relatório da semana: cruza extrato, boletos e fechamento de caixa
    const ini = doExtrato.de, fim = doExtrato.ate;
    const supabase = await supabaseServidor();
    const [bols, caixa, chk] = await Promise.all([
      boletosDaLoja(sessao.loja.id, somarDias(ini, -40), somarDias(fim, 3)),
      fechamentosDaLoja(sessao.loja.id, somarDias(ini, -4), fim),
      supabase.from("conciliacao_checks").select("chave, resposta, comentario, por, em").eq("loja_id", sessao.loja.id).eq("semana", ini),
    ]);
    const itens = relatorioDaSemana({
      ini, fim, hoje, lancamentos: doExtrato.lancamentos,
      saldoInicial: doExtrato.semanas[0]?.saldoInicial ?? null, saldoFinal: doExtrato.semanas.at(-1)?.saldoFinal ?? null,
      boletos: bols, caixa, saldos: ext.saldos,
    });
    const respostas = Object.fromEntries(((chk.data ?? []) as ({ chave: string } & Resposta)[]).map((x) => [x.chave, x]));
    const falta = chk.error && /conciliacao_checks|does not exist|schema cache/i.test(chk.error.message)
      ? "Para guardar as respostas falta a etapa 20 do banco de dados: no Supabase, abra SQL Editor, cole o arquivo supabase/migrations/0020_conciliacao_checklist.sql e clique em Run." : undefined;
    const rotulo = `${dm(ini)} a ${dm(fim)}`;
    return (
      <div className="grid">{topo}
        <RelatorioSemana itens={itens} respostas={respostas} semana={ini} rotulo={rotulo} podeResponder={podeResponder} falta={falta} />
        <ExtratoMes r={doExtrato} podeResponder={podeResponder} semana semPerguntas />
      </div>
    );
  }
  if (doExtrato) return <div className="grid">{topo}<ExtratoMes r={doExtrato} podeResponder={podeResponder} semana={!!semVer} /></div>;
  const ult = c?.lista.find((x) => x.mes === mesVer);
  if (!ult) {
    return (
      <div className="grid">{topo}<div className="card c12"><div className="soon">
        <h3>Nenhuma conciliação ainda</h3>
        <p>Anexe o extrato do Itaú acima: o site confere o saldo semana a semana e pergunta o que for desconhecido.</p>
      </div></div></div>
    );
  }
  const fechadas = ult.semanas.filter((s) => s.saldoFinal !== null);
  const bateram = fechadas.filter((s) => /bateu/i.test(s.bate));
  const abertas = ult.pendencias.filter((p) => !/resolvid/i.test(p.status));
  const mes = nomeMes(ult.mes + "-01");

  return (
    <div className="grid">
      {topo}
      <Kpi icone="check" rotulo="Semanas conferidas" valor={`${bateram.length} de ${fechadas.length}`}
        detalhe={<Pill tipo={bateram.length === fechadas.length ? "p-ok" : "p-warn"}>{bateram.length === fechadas.length ? "saldo bateu em todas" : "tem semana que não bateu"}</Pill>} cor={bateram.length === fechadas.length ? "g" : "y"} />
      <Kpi icone="up" rotulo={"Entradas em " + mes} valor={brl(soma(fechadas.map((s) => s.entradas ?? 0)))} detalhe="Cartão, Pix e devoluções" cor="g" />
      <Kpi icone="down" rotulo={"Saídas em " + mes} valor={brl(soma(fechadas.map((s) => s.saidas ?? 0)))} detalhe="Boletos, Pix e despesas" cor="r" />
      <Kpi icone="alert" rotulo="Pendências em aberto" valor={String(abertas.length)} detalhe={brl(soma(abertas.map((p) => p.valor ?? 0))) + " a explicar"} cor={abertas.length ? "y" : "g"} />

      <div className="card c12">
        <div className="ch"><h2>Fechamento por semana</h2><span className="sub2">Itaú · ag. 6664 · c/c 99096-4 · planilha · lido em {quandoFoi(c!.lidoEm)}</span></div>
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
        <div className="ch"><h2>Itens a explicar</h2><span className="sub2">Abertos primeiro · passam para a próxima conciliação</span></div>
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
