// Cria Fluxo › Meses fechados: a tela (recebe os meses já calculados).
import type { MesFechado } from "@/lib/criaFluxoHistorico";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (m: string) => { const n = MESES[Number(m.slice(5, 7)) - 1]; return n[0].toUpperCase() + n.slice(1) + " de " + m.slice(0, 4); };
const curto = (m: string) => MESES[Number(m.slice(5, 7)) - 1].slice(0, 3) + "/" + m.slice(2, 4);
const r$ = (v: number) => (v < 0 ? "(" : "") + Math.round(Math.abs(v)).toLocaleString("pt-BR") + (v < 0 ? ")" : "");
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const pc = (v: number) => (v * 100).toFixed(1).replace(".", ",") + "%";

export function TelaMeses({ meses, pctMeta, prolaboreSemana }: { meses: MesFechado[]; pctMeta: number; prolaboreSemana: number }) {
  const cfg = { pctMeta, prolaboreSemana };
  const cron = [...meses].reverse();

  return (
    <div className="grid">
      <div className="card c12">
        <div className="ch"><h2>A história dos meses</h2></div>
        <p className="hf-lead">Cada mês fechado, lado a lado: quanto vendeu, quanto sobrou na DRE e quanto disso ficou no banco. O plano pede guardar {pc(cfg.pctMeta)} da venda e retirar no máximo {brl0(cfg.prolaboreSemana)} por semana.</p>
        <div className="scroll"><table className="hf-t">
          <thead><tr><th>R$</th>{cron.map((m) => <th key={m.mes} className="n">{curto(m.mes)}</th>)}</tr></thead>
          <tbody>
            <tr><th>Venda</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.venda)}</td>)}</tr>
            <tr><th>Compras sobre a venda</th>{cron.map((m) => <td key={m.mes} className={"n" + (m.compras / m.venda > 0.65 ? " ruim" : "")}>{pc(m.compras / m.venda)}</td>)}</tr>
            <tr><th>Resultado antes das retiradas</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.sobra)}</td>)}</tr>
            <tr><th>Retiradas (pró-labore)</th>{cron.map((m) => <td key={m.mes} className={"n" + (m.plano.retiradaMax > 0 && m.retiradas > m.plano.retiradaMax ? " ruim" : "")}>{r$(-m.retiradas)}</td>)}</tr>
            <tr className="hf-tot"><th>Lucro líquido</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.lucro)} <small>{pc(m.lucro / m.venda)}</small></td>)}</tr>
            <tr><th>Meta: guardar {pc(cfg.pctMeta)}</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.plano.meta)}</td>)}</tr>
            <tr><th>Banco: quanto cresceu</th>{cron.map((m) => <td key={m.mes} className={"n" + (m.banco && m.banco.saldoFinal - m.banco.saldoInicial < m.plano.meta ? " ruim" : "")}>{m.banco ? r$(m.banco.saldoFinal - m.banco.saldoInicial) : <span className="hf-mute">sem conciliação</span>}</td>)}</tr>
          </tbody>
        </table></div>
      </div>
      {meses.map((m) => <Mes key={m.mes} m={m} />)}
    </div>
  );
}

function Mes({ m }: { m: MesFechado }) {
  const outros = m.venda - m.compras - m.despesas - m.financeiro - m.sobra;
  const crescimento = m.banco ? m.banco.saldoFinal - m.banco.saldoInicial : null;
  const tese = crescimento == null
    ? `Lucro de ${brl0(m.lucro)} (${pc(m.lucro / m.venda)} da venda). Sem a conciliação do banco, não dá para saber quanto virou caixa.`
    : `Lucro de ${brl0(m.lucro)} (${pc(m.lucro / m.venda)} da venda), mas o banco ${crescimento >= 0 ? "cresceu só" : "caiu"} ${brl0(Math.abs(crescimento))}. O plano pedia guardar ${brl0(m.plano.meta)}.`;
  const R = m.recebimentos;
  return (
    <div className="card c12 hf-mes">
      <div className="ch"><h2>{nomeDoMes(m.mes)}</h2><span className="pill p-mute">mês fechado</span></div>
      <p className="hf-tese">{tese}</p>
      <div className="hf-duas">
        <div>
          <h3 className="hf-h">Resultado do mês (DRE)</h3>
          <table className="hf-t">
            <thead><tr><th /><th className="n">R$</th><th className="n">% venda</th></tr></thead>
            <tbody>
              <tr><th>Venda</th><td className="n">{r$(m.venda)}</td><td className="n">100,0%</td></tr>
              <tr><th>(−) Compras de mercadoria</th><td className="n">{r$(-m.compras)}</td><td className="n">{pc(m.compras / m.venda)}</td></tr>
              <tr><th>(−) Despesas da loja<small>pessoal, ocupação, contas, cartão</small></th><td className="n">{r$(-m.despesas)}</td><td className="n">{pc(m.despesas / m.venda)}</td></tr>
              <tr><th>(−) Juros, tarifas e antecipação</th><td className="n">{r$(-m.financeiro)}</td><td className="n">{pc(m.financeiro / m.venda)}</td></tr>
              {Math.abs(outros) >= 1 && <tr><th>(−) Depreciação</th><td className="n">{r$(-outros)}</td><td className="n">{pc(outros / m.venda)}</td></tr>}
              <tr className="hf-tot"><th>(=) Resultado antes das retiradas</th><td className="n">{r$(m.sobra)}</td><td className="n">{pc(m.sobra / m.venda)}</td></tr>
              <tr><th>(−) Retiradas (pró-labore)</th><td className="n">{r$(-m.retiradas)}</td><td className="n">{pc(m.retiradas / m.venda)}</td></tr>
              <tr className="hf-fin"><th>(=) Lucro líquido</th><td className="n">{r$(m.lucro)}</td><td className="n">{pc(m.lucro / m.venda)}</td></tr>
            </tbody>
          </table>
          <p className="hf-nota">Taxas de cartão e maquininhas: {brl0(m.taxasCartao)} ({pc(m.taxasCartao / m.venda)} da venda), já dentro das despesas.{m.investimentos > 0 ? ` Investimentos em equipamentos (fora da DRE): ${brl0(m.investimentos)}.` : ""}</p>
        </div>
        <div>
          <h3 className="hf-h">Como a loja recebeu</h3>
          {R ? (
            <table className="hf-t">
              <thead><tr><th /><th className="n">R$</th><th className="n">%</th></tr></thead>
              <tbody>
                {([["Débito", R.debito, "cai no Itaú em D+1 útil"], ["Pix", R.pix, "cai na hora"], ["Dinheiro", R.dinheiro, "paga compras à vista ou é depositado"], ["Crédito", R.credito, "D+30 ou antecipado"], ["Vale-alimentação", R.vale, "D+30 ou antecipado"], ["Convênio", R.convenio, "recebe depois"]] as const).map(([n, v, s]) => (
                  <tr key={n}><th>{n}<small>{s}</small></th><td className="n">{r$(v)}</td><td className="n">{pc(v / R.total)}</td></tr>
                ))}
                <tr className="hf-tot"><th>Total conferido</th><td className="n">{r$(R.total)}</td><td className="n">100,0%</td></tr>
              </tbody>
            </table>
          ) : <p className="hf-mute">Sem fechamentos de caixa lançados neste mês.</p>}
          {R && <p className="hf-nota">Débito, Pix e dinheiro somaram {brl0(R.debito + R.pix + R.dinheiro)}: é o que paga as contas do mês. Crédito e vale ({brl0(R.credito + R.vale)}) são a reserva a receber.</p>}
        </div>
      </div>

      <div className="hf-duas">
        <div>
          <h3 className="hf-h">Banco (Itaú)</h3>
          {m.banco ? (
            <>
              <table className="hf-t">
                <tbody>
                  <tr><th>Saldo no início</th><td className="n">{r$(m.banco.saldoInicial)}</td></tr>
                  <tr><th>(+) Entradas</th><td className="n">{r$(m.banco.entradas)}</td></tr>
                  <tr><th>(−) Saídas</th><td className="n">{r$(-m.banco.saidas)}</td></tr>
                  <tr className="hf-fin"><th>(=) Saldo no fim</th><td className="n">{r$(m.banco.saldoFinal)}</td></tr>
                </tbody>
              </table>
              <h3 className="hf-h" style={{ marginTop: 12 }}>Para onde foi o dinheiro</h3>
              <table className="hf-t">
                <tbody>
                  {m.banco.grupos.map((g) => <tr key={g.grupo}><th>{g.grupo}</th><td className="n">{r$(g.total)}</td><td className="n">{pc(g.total / m.banco!.saidas)}</td></tr>)}
                </tbody>
              </table>
              {m.banco.obs.length > 0 && <p className="hf-nota">{m.banco.obs.join(" · ")}</p>}
            </>
          ) : <p className="hf-mute">A conciliação bancária deste mês não foi feita. Sem ela, não dá para comparar o resultado com o banco.</p>}
        </div>
        <div>
          <h3 className="hf-h">O plano × o que aconteceu</h3>
          <table className="hf-t">
            <thead><tr><th /><th className="n">Plano</th><th className="n">Realizado</th><th className="n">Diferença</th></tr></thead>
            <tbody>
              <tr><th>Guardar no banco</th><td className="n">{r$(m.plano.meta)}</td>
                <td className="n">{crescimento == null ? "—" : r$(crescimento)}</td>
                <td className={"n" + (crescimento != null && crescimento < m.plano.meta ? " ruim" : "")}>{crescimento == null ? "—" : r$(crescimento - m.plano.meta)}</td></tr>
              <tr><th>Retiradas (no máximo)</th><td className="n">{m.plano.retiradaMax > 0 ? r$(m.plano.retiradaMax) : "—"}</td><td className="n">{r$(m.retiradas)}</td>
                <td className={"n" + (m.desvio?.retiradaAcima ? " ruim" : "")}>{m.plano.retiradaMax > 0 ? r$(m.plano.retiradaMax - m.retiradas) : "—"}</td></tr>
              <tr className="hf-tot"><th>Banco no fim do mês</th><td className="n">{m.plano.bancoAlvo == null ? "—" : r$(m.plano.bancoAlvo)}</td><td className="n">{m.banco ? r$(m.banco.saldoFinal) : "—"}</td>
                <td className={"n" + (m.desvio && m.desvio.banco < 0 ? " ruim" : "")}>{m.desvio ? r$(m.desvio.banco) : "—"}</td></tr>
            </tbody>
          </table>
          {m.desvio && m.desvio.banco < 0 && (
            <div className="hf-explica">
              <b>De onde vem a diferença de {brl0(-m.desvio.banco)}:</b>
              <ul>
                {m.desvio.retiradaAcima > 0 && <li>Retiradas acima do limite: {brl0(m.desvio.retiradaAcima)}</li>}
                {m.desvio.aExplicar < 0 && <li>A explicar: {brl0(-m.desvio.aExplicar)}. O mais provável é o crédito e o vale vendidos no mês, que ainda não entraram no Itaú{R ? ` (${brl0(R.credito + R.vale)} no mês)` : ""}.</li>}
              </ul>
            </div>
          )}
          <h3 className="hf-h" style={{ marginTop: 12 }}>O que o mês ensina</h3>
          <ul className="hf-licoes">
            {m.licoes.map((l, i) => <li key={i} className={"hf-" + l.tipo}>{l.texto}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
