// Cria Fluxo › DCC (Demonstração de Construção do Caixa): a tela. Recebe os meses já calculados.
import type { Dcc, LinhaRastreio } from "@/lib/criaFluxoDcc";
import { BotaoPdf } from "@/components/BotaoPdf";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (m: string) => { const n = MESES[Number(m.slice(5, 7)) - 1]; return n[0].toUpperCase() + n.slice(1) + " de " + m.slice(0, 4); };
const curto = (m: string) => MESES[Number(m.slice(5, 7)) - 1].slice(0, 3) + "/" + m.slice(2, 4);
/** Valor contábil: negativo entre parênteses, sem centavos. */
const r$ = (v: number | null) => (v == null ? "—" : (v < -0.5 ? "(" : "") + Math.round(Math.abs(v)).toLocaleString("pt-BR") + (v < -0.5 ? ")" : ""));
const brl0 = (v: number) => (v < -0.5 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const pc = (v: number) => (v * 100).toFixed(1).replace(".", ",") + "%";

export function TelaDcc({ meses }: { meses: Dcc[] }) {
  const cron = [...meses].reverse();
  return (
    <div className="grid">
      <div className="card c12">
        <div className="ch"><h2>DCC · Demonstração de Construção do Caixa</h2><BotaoPdf /></div>
        <p className="hf-lead">
          A DFC mostra para onde foi o dinheiro que <b>entrou</b>. A DCC parte do que a venda <b>gerou</b>: tira o que foi pago de fato,
          chega no caixa que <b>devia</b> ter se formado e compara com o que se formou. A diferença é rastreada forma por forma de pagamento.
          Se um dinheiro existiu e não chegou, aparece aqui, mesmo sem saber para onde foi.
        </p>
        <div className="scroll"><table className="hf-t">
          <thead><tr><th>R$</th>{cron.map((m) => <th key={m.mes} className="n">{curto(m.mes)}</th>)}</tr></thead>
          <tbody>
            <tr><th>Venda (DRE)</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.dre.venda)}</td>)}</tr>
            <tr><th>Lucro líquido (DRE)</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.dre.lucro)}</td>)}</tr>
            <tr><th>Caixa gerado pela venda<small>Sem as taxas das maquininhas</small></th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.gerado.liquido)}</td>)}</tr>
            <tr><th>Ajuste de prazo<small>Cartão e vale pela data em que caem</small></th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.prazo.doAnterior - m.prazo.paraDepois)}</td>)}</tr>
            <tr className="hf-tot"><th>Caixa que devia se formar</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.devia)}</td>)}</tr>
            <tr><th>Caixa que se formou (banco)</th>{cron.map((m) => <td key={m.mes} className="n">{m.banco ? r$(m.banco.formou) : <span className="hf-mute">Sem conciliação</span>}</td>)}</tr>
            <tr className="hf-fin"><th>Escapou</th>{cron.map((m) => <td key={m.mes} className={"n" + (m.escapou != null && m.escapou > 0 ? " ruim" : "")}>{r$(m.escapou)}</td>)}</tr>
            <tr><th>Do lucro, virou caixa</th>{cron.map((m) => <td key={m.mes} className={"n" + (m.conversao != null && m.conversao < 0.5 ? " ruim" : "")}>{m.conversao == null ? "—" : pc(m.conversao)}</td>)}</tr>
          </tbody>
        </table></div>
      </div>
      {meses.map((m) => <Mes key={m.mes} m={m} />)}
    </div>
  );
}

function Mes({ m }: { m: Dcc }) {
  const g = m.gerado, p = m.pago;
  const principal = m.rastreio.find((r) => (r.faltou ?? 0) > 0);
  const tese = m.escapou == null
    ? `A venda gerou ${brl0(g.liquido)} de caixa. Sem a conciliação do Itaú, não dá para medir quanto disso se formou.`
    : m.escapou > 0
      ? `Devia ter sobrado ${brl0(m.devia!)}. Sobrou ${brl0(m.banco!.formou)} no banco.${m.naCielo >= 1 ? ` Ficaram ${brl0(m.naCielo)} de crédito na Cielo.` : ""} Escaparam ${brl0(m.escapou)}${principal ? `, e o maior vazamento foi o ${principal.nome.toLowerCase()} (${brl0(principal.faltou!)})` : ""}.`
      : `O caixa se formou: devia sobrar ${brl0(m.devia!)} e sobrou ${brl0(m.banco!.formou)} no banco.${m.naCielo >= 1 ? ` Ficaram ${brl0(m.naCielo)} de crédito na Cielo.` : ""}`;
  return (
    <div className="card c12">
      <div className="ch"><h2>{nomeDoMes(m.mes)}</h2><span className={"pill " + (m.parcial ? "p-warn" : "p-mute")}>{m.parcial ? `em andamento · até ${m.ate!.slice(8, 10)}/${m.ate!.slice(5, 7)}` : "mês fechado"}</span></div>
      <p className="hf-tese">{tese}</p>
      <div className="dcc-kpis">
        <Kpi rotulo="Devia se formar" valor={m.devia} />
        <Kpi rotulo="Se formou" valor={m.banco?.formou ?? null} />
        <Kpi rotulo="Escapou" valor={m.escapou} ruim={m.escapou != null && m.escapou > 0} />
        <div className="dcc-kpi"><span>Do lucro, virou caixa</span><b className={m.conversao != null && m.conversao < 0.5 ? "ruim" : ""}>{m.conversao == null ? "—" : pc(m.conversao)}</b><small>Lucro DRE {brl0(m.dre.lucro)}</small></div>
      </div>
      <div className="hf-duas">
        <div>
          <h3 className="hf-h">1. Quanto a venda gerou</h3>
          <table className="hf-t">
            <thead><tr><th>Forma de pagamento</th><th className="n">R$</th><th className="n">%</th></tr></thead>
            <tbody>
              <Lin n="Débito" s="Cielo, cai em D+1 útil" v={g.debito} base={g.bruto} />
              <Lin n="Pix" s="cai na hora" v={g.pix} base={g.bruto} />
              <Lin n="Dinheiro" s={g.sangria ? `conferido ${brl0(g.dinheiro)} + sangria ${brl0(g.sangria)}` : "gaveta: paga compras ou é depositado"} v={g.dinheiro + g.sangria} base={g.bruto} />
              <Lin n="Crédito" s="Cielo, cai em D+30" v={g.credito} base={g.bruto} />
              <Lin n="Vale-alimentação" s="Ticket, Pluxee, VR, ≈D+30" v={g.vale} base={g.bruto} />
              <tr className="hf-tot"><th>(=) Vendido</th><td className="n">{r$(g.bruto)}</td><td className="n">100,0%</td></tr>
              <tr><th>(−) Taxas das maquininhas<small>DRE, taxa efetiva de {pc(m.taxaEfetiva)} sobre débito, crédito e pix</small></th><td className="n">{r$(-g.taxas)}</td><td className="n">{pc(g.taxas / g.bruto)}</td></tr>
              <tr className="hf-fin"><th>(=) Caixa gerado</th><td className="n">{r$(g.liquido)}</td><td /></tr>
            </tbody>
          </table>
          {g.convenio > 0 && <p className="hf-nota">Convênio ({brl0(g.convenio)}) fica fora: recebe sem data certa.</p>}

          <h3 className="hf-h dcc-h">2. Quanto foi pago de fato</h3>
          <table className="hf-t">
            <thead><tr><th /><th className="n">R$</th></tr></thead>
            <tbody>
              {!m.temBanco && <tr><th colSpan={2} className="hf-mute">Pagamentos pelo banco: sem a conciliação do Itaú deste mês.</th></tr>}
              {m.temBanco && <tr><th>Fornecedores: boletos<small>Saíram do Itaú</small></th><td className="n">{r$(neg(p.boletos))}</td></tr>}
              {m.juros.valor >= 0.01 && <tr className="dcc-juros"><th>dos quais: juros e multa por atraso<small>{m.juros.qtd} {m.juros.qtd > 1 ? "boletos pagos" : "boleto pago"} depois do dia · despesa financeira, não mercadoria</small></th><td className="n ruim">{r$(-m.juros.valor)}</td></tr>}
              {m.temBanco && <tr><th>Fornecedores: compras no Pix<small>Lançadas na planilha de Compras</small></th><td className="n">{r$(neg(p.comprasPix))}</td></tr>}
              {!!p.comprasNaoLancadas && <tr><th>Fornecedores: Pix sem lançamento<small>Pagos, mas fora da planilha de Compras</small></th><td className="n ruim">{r$(neg(p.comprasNaoLancadas))}</td></tr>}
              <tr><th>Fornecedores: pagos em dinheiro<small>Da gaveta</small></th><td className="n">{r$(-p.fornDinheiro)}</td></tr>
              <tr><th>Fornecedores: pagos na sangria</th><td className="n">{r$(-p.fornSangria)}</td></tr>
              {m.temBanco && <tr><th>Despesas da loja<small>Contas, serviços, impostos, folha que passou no banco</small></th><td className="n">{r$(neg(p.despesas))}</td></tr>}
              {!!p.naoIdentificado && <tr><th>Saídas sem identificação</th><td className="n ruim">{r$(neg(p.naoIdentificado))}</td></tr>}
              {m.temBanco && <>
              <tr className="hf-tot"><th>(=) Pagamentos da operação</th><td className="n">{r$(neg(p.operacao))}</td></tr>
              <tr><th>(−) Retiradas pessoais<small>Pelo banco · limite do plano {brl0(m.retiradas.limite)}</small></th><td className={"n" + (p.retiradas != null && p.retiradas > m.retiradas.limite ? " ruim" : "")}>{r$(neg(p.retiradas))}</td></tr>
              <tr className="hf-fin"><th>(=) Total pago</th><td className="n">{r$(neg(p.total))}</td></tr>
              </>}
            </tbody>
          </table>

          <h3 className="hf-h dcc-h">3. Quanto devia ter sobrado</h3>
          {m.devia == null ? <p className="hf-mute">Precisa da conciliação do Itaú para fechar.</p> : <table className="hf-t">
            <tbody>
              <tr><th>Caixa gerado (1)</th><td className="n">{r$(g.liquido)}</td></tr>
              <tr><th>(+) Vendas do mês anterior que caíram agora<small>Débito do fim do mês, crédito e vale de 30 dias atrás</small></th><td className="n">{r$(m.prazo.doAnterior)}</td></tr>
              <tr><th>(−) Vendas deste período que só caem depois<small>Débito dos últimos dias, crédito e vale dos próximos 30 dias</small></th><td className="n">{r$(-m.prazo.paraDepois)}</td></tr>
              <tr className="hf-tot"><th>(=) Caixa a receber no período</th><td className="n">{r$(m.prazo.aReceber)}</td></tr>
              <tr><th>(−) Total pago (2)</th><td className="n">{r$(neg(p.total))}</td></tr>
              <tr className="hf-fin"><th>(=) Caixa que devia se formar</th><td className="n">{r$(m.devia)}</td></tr>
            </tbody>
          </table>}
        </div>

        <div>
          <h3 className="hf-h">4. Quanto sobrou (DFC do Itaú)</h3>
          {m.banco ? (
            <table className="hf-t">
              <tbody>
                <tr><th>Saldo no início do mês</th><td className="n">{r$(m.banco.inicial)}</td></tr>
                <tr><th>(+) Entradas</th><td className="n">{r$(m.banco.entradas)}</td></tr>
                <tr><th>(−) Saídas</th><td className="n">{r$(-m.banco.saidas)}</td></tr>
                <tr className="hf-tot"><th>(=) Saldo no fim do mês</th><td className="n">{r$(m.banco.final)}</td></tr>
                <tr className="hf-fin"><th>Caixa que se formou</th><td className="n">{r$(m.banco.formou)}</td></tr>
              </tbody>
            </table>
          ) : <p className="hf-mute">Sem a conciliação do Itaú deste mês.</p>}

          <h3 className="hf-h dcc-h">5. A diferença e onde ela está</h3>
          {m.escapou != null && (
            <div className="dcc-ponte">
              <span>Devia se formar <b>{brl0(m.devia!)}</b></span><span>−</span>
              <span>Se formou <b>{brl0(m.banco!.formou)}</b></span>
              {m.naCielo >= 1 && <><span>−</span><span>Na Cielo <b>{brl0(m.naCielo)}</b></span></>}
              <span>=</span>
              <span className={m.escapou > 0 ? "ruim" : ""}>Escapou <b>{brl0(m.escapou)}</b></span>
            </div>
          )}
          <table className="hf-t">
            <thead><tr><th>Forma</th><th className="n">Devia chegar</th><th className="n">Chegou</th><th className="n">Faltou</th></tr></thead>
            <tbody>{m.rastreio.map((r) => <Rastro key={r.nome} r={r} />)}</tbody>
            {m.escapou != null && <tfoot><tr className="hf-fin"><th colSpan={3}>(=) Escapou</th><td className="n">{r$(m.escapou)}</td></tr></tfoot>}
          </table>
          {m.temBanco && <p className="hf-nota">Crédito e vale caem cerca de 30 dias depois: o que chega num mês é a venda do mês anterior. Como o ciclo se repete todo mês, a venda do próprio mês serve de referência. A confirmação final vem do extrato da Cielo.</p>}

          <h3 className="hf-h dcc-h">O que a DCC conclui</h3>
          <ul className="hf-licoes">{m.veredito.map((v, i) => <li key={i} className={"hf-" + v.tipo}>{v.texto}</li>)}</ul>
          {m.pendencias.length > 0 && (
            <>
              <h3 className="hf-h dcc-h">Pendências da conciliação</h3>
              <table className="hf-t"><tbody>{m.pendencias.map((x, i) => <tr key={i}><th>{x.item}</th><td className="n">{r$(x.valor)}</td></tr>)}</tbody></table>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const neg = (v: number | null) => (v == null ? null : -v);

function Kpi({ rotulo, valor, ruim }: { rotulo: string; valor: number | null; ruim?: boolean }) {
  return <div className="dcc-kpi"><span>{rotulo}</span><b className={ruim ? "ruim" : ""}>{valor == null ? "—" : brl0(valor)}</b></div>;
}

function Lin({ n, s, v, base }: { n: string; s: string; v: number; base: number }) {
  return <tr><th>{n}<small>{s}</small></th><td className="n">{r$(v)}</td><td className="n">{base ? pc(v / base) : "—"}</td></tr>;
}

function Rastro({ r }: { r: LinhaRastreio }) {
  const f = r.faltou ?? 0;
  return (
    <>
      <tr className="dcc-r1">
        <th>{r.nome}{r.prazo && <small>{r.prazo}</small>}</th>
        <td className="n">{r.devia ? r$(r.devia) : "—"}</td>
        <td className="n">{r$(r.chegou)}</td>
        <td className={"n" + (f > 0.5 && r.tipo === "ruim" ? " ruim" : f > 0.5 ? " dcc-at" : "")}>{f < -0.5 ? <span className="dcc-sobra">{r$(f)}</span> : r$(f)}</td>
      </tr>
      <tr className="dcc-r2"><td colSpan={4}>{r.explica}</td></tr>
    </>
  );
}
