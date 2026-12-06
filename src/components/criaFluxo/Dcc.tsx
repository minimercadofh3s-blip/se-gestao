// Cria Fluxo › DCC (Demonstração de Construção do Caixa): a tela. Recebe os meses já calculados.
import { Fragment } from "react";
import type { Dcc, LinhaRastreio } from "@/lib/criaFluxoDcc";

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
        <div className="ch"><h2>DCC · Demonstração de Construção do Caixa</h2></div>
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
            <tr><th>Caixa gerado pela venda<small>sem as taxas das maquininhas</small></th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.gerado.liquido)}</td>)}</tr>
            <tr><th>Ajuste de prazo<small>cartão e vale pela data em que caem</small></th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.prazo.doAnterior - m.prazo.paraDepois)}</td>)}</tr>
            <tr className="hf-tot"><th>Caixa que devia se formar</th>{cron.map((m) => <td key={m.mes} className="n">{r$(m.devia)}</td>)}</tr>
            <tr><th>Caixa que se formou (banco)</th>{cron.map((m) => <td key={m.mes} className="n">{m.banco ? r$(m.banco.formou) : <span className="hf-mute">sem conciliação</span>}</td>)}</tr>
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
      ? `Devia ter sobrado ${brl0(m.devia!)}. Sobrou ${brl0(m.banco!.formou)}. Escaparam ${brl0(m.escapou)}${principal ? `, e o maior vazamento foi o ${principal.nome.toLowerCase()} (${brl0(principal.faltou!)})` : ""}.`
      : `O caixa se formou: devia sobrar ${brl0(m.devia!)} e sobrou ${brl0(m.banco!.formou)}.`;
  const entradas = m.rastreio.filter((r) => r.nome !== "Ajuste de conferência" || Math.abs(r.faltou ?? 0) >= 1);
  const saidas: { n: string; v: number; obs?: string; ruim?: boolean }[] = [
    { n: "Boletos de fornecedores", v: p.boletos ?? 0 },
    { n: "Compras no Pix", v: p.comprasPix ?? 0 },
    { n: "Compras no Pix sem lançamento", v: p.comprasNaoLancadas ?? 0, obs: "Pagas, mas fora da planilha de Compras: entram como custo sem nota.", ruim: true },
    { n: "Compras pagas em dinheiro", v: p.fornDinheiro, obs: "Saíram da gaveta, não do banco." },
    { n: "Compras pagas na sangria", v: p.fornSangria },
    { n: "Despesas da loja e folha", v: p.despesas ?? 0 },
    { n: "Saídas sem identificação", v: p.naoIdentificado ?? 0, obs: "Responda o que é em Banco › Conciliação.", ruim: true },
    { n: "Retiradas pessoais", v: p.retiradas ?? 0, ruim: (p.retiradas ?? 0) > m.retiradas.limite,
      obs: (p.retiradas ?? 0) > m.retiradas.limite ? `Acima do limite do plano (${brl0(m.retiradas.limite)}) em ${brl0((p.retiradas ?? 0) - m.retiradas.limite)}.` : `Dentro do limite do plano (${brl0(m.retiradas.limite)}).` },
  ].filter((x) => Math.abs(x.v) >= 0.5);
  return (
    <div className="card c12">
      <div className="ch"><h2>{nomeDoMes(m.mes)}</h2><span className={"pill " + (m.parcial ? "p-warn" : "p-mute")}>{m.parcial ? `em andamento · até ${m.ate!.slice(8, 10)}/${m.ate!.slice(5, 7)}` : "mês fechado"}</span></div>
      <p className="hf-tese">{tese}</p>
      <div className="dcc-res">
        <div><span>Devia sobrar</span><b>{m.devia == null ? "—" : brl0(m.devia)}</b></div>
        <div><span>Sobrou no banco</span><b>{m.banco ? brl0(m.banco.formou) : "—"}</b></div>
        <div className={m.escapou != null && m.escapou > 0 ? "ruim" : "bom"}><span>{m.escapou != null && m.escapou < 0 ? "Sobrou a mais" : "Escapou"}</span><b>{m.escapou == null ? "—" : brl0(Math.abs(m.escapou))}</b></div>
      </div>
      {m.conversao != null && <p className="dcc-conv">A DRE diz que a loja lucrou <b>{brl0(m.dre.lucro)}</b>; virou caixa <b className={m.conversao < 0.5 ? "ruim" : ""}>{pc(m.conversao)}</b> desse lucro.</p>}

      <div className="dcc-bloco">
        <h3 className="dcc-bt">Entradas<small>o que a venda devia trazer × o que chegou</small></h3>
        <table className="hf-t dcc-q">
          <thead><tr><th /><th className="n">Devia chegar</th><th className="n">Chegou</th><th className="n">Diferença</th></tr></thead>
          <tbody>{entradas.map((r) => <Rastro key={r.nome} r={r} />)}</tbody>
          {m.escapou != null && <tfoot><tr className="hf-fin"><th>Total</th><td className="n">{r$(somaDe(entradas, "devia"))}</td><td className="n">{r$(somaDe(entradas, "chegou"))}</td><td className={"n" + (m.escapou > 0 ? " ruim" : "")}>{r$(m.escapou)}</td></tr></tfoot>}
        </table>
        {!m.temBanco && <p className="hf-nota">Sem o extrato do Itaú deste mês, dá para ver o que devia chegar, mas não o que chegou. Anexe em Banco › Conciliação.</p>}
      </div>

      <div className="dcc-bloco">
        <h3 className="dcc-bt">Saídas<small>o que foi pago · % da venda do {m.parcial ? "período" : "mês"}</small></h3>
        <table className="hf-t dcc-q">
          <thead><tr><th /><th className="n">Pago</th><th className="n">% venda</th></tr></thead>
          <tbody>{saidas.map((x) => (
            <Fragment key={x.n}>
              <tr className="dcc-r1"><th>{x.n}</th><td className={"n" + (x.ruim ? " ruim" : "")}>{r$(x.v)}</td><td className="n">{g.bruto ? pc(x.v / g.bruto) : "—"}</td></tr>
              {x.obs && <tr className="dcc-r2"><td colSpan={3}>{x.obs}</td></tr>}
            </Fragment>
          ))}</tbody>
          {m.temBanco && <tfoot><tr className="hf-fin"><th>Total pago</th><td className="n">{r$(p.total)}</td><td className="n">{g.bruto && p.total != null ? pc(p.total / g.bruto) : ""}</td></tr></tfoot>}
        </table>
      </div>

      <div className="dcc-bloco">
        <h3 className="dcc-bt">O que a DCC conclui</h3>
        <ul className="hf-licoes">{m.veredito.map((v, i) => <li key={i} className={"hf-" + v.tipo}>{v.texto}</li>)}</ul>
        {m.pendencias.length > 0 && (
          <>
            <h4 className="dcc-sub">Pendências da conciliação</h4>
            <table className="hf-t"><tbody>{m.pendencias.map((x, i) => <tr key={i}><th>{x.item}</th><td className="n">{r$(x.valor)}</td></tr>)}</tbody></table>
          </>
        )}
      </div>

      <details className="dcc-passos">
        <summary>Ver a conta passo a passo</summary>
      <div className="dcc-trilha">
        <Passo n={1} titulo="O que a venda gerou" pergunta="Quanto as vendas do mês trouxeram, por forma de pagamento, já sem as taxas das maquininhas.">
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
              <tr className="hf-fin"><th>(=) Caixa gerado pela venda</th><td className="n">{r$(g.liquido)}</td><td /></tr>
            </tbody>
          </table>
          {g.convenio > 0 && <p className="hf-nota">Convênio ({brl0(g.convenio)}) fica fora: recebe sem data certa.</p>}
        </Passo>
        <Seta valor={g.liquido} para={2} />

        <Passo n={2} titulo="Quando esse dinheiro cai na conta" pergunta="Cartão e vale não caem no dia da venda. O que caiu no mês é parte deste mês e parte do anterior.">
          <table className="hf-t">
            <tbody>
              <tr><th>Caixa gerado pela venda<small>vem do passo 1</small></th><td className="n">{r$(g.liquido)}</td></tr>
              <tr><th>(+) Vendas do mês anterior que caíram agora<small>débito do fim do mês, crédito e vale de 30 dias atrás</small></th><td className="n">{r$(m.prazo.doAnterior)}</td></tr>
              <tr><th>(−) Vendas deste {m.parcial ? "período" : "mês"} que só caem depois<small>débito dos últimos dias, crédito e vale dos próximos 30 dias</small></th><td className="n">{r$(-m.prazo.paraDepois)}</td></tr>
              <tr className="hf-fin"><th>(=) Caixa que devia entrar no {m.parcial ? "período" : "mês"}</th><td className="n">{r$(m.prazo.aReceber)}</td></tr>
            </tbody>
          </table>
        </Passo>
        <Seta valor={m.prazo.aReceber} para={3} />

        <Passo n={3} titulo="O que foi pago" pergunta="Tudo o que saiu para pagar a operação e as retiradas. O que sobra é o caixa que devia ter se formado.">
          <table className="hf-t">
            <tbody>
              <tr><th>Caixa que devia entrar<small>vem do passo 2</small></th><td className="n">{r$(m.prazo.aReceber)}</td></tr>
              {!m.temBanco && <tr><th colSpan={2} className="hf-mute">Pagamentos pelo banco: falta o extrato do Itaú deste mês (Banco › Conciliação).</th></tr>}
              {m.temBanco && <tr><th>(−) Fornecedores: boletos<small>saíram do Itaú</small></th><td className="n">{r$(neg(p.boletos))}</td></tr>}
              {m.temBanco && <tr><th>(−) Fornecedores: compras no Pix</th><td className="n">{r$(neg(p.comprasPix))}</td></tr>}
              {!!p.comprasNaoLancadas && <tr><th>(−) Fornecedores: Pix sem lançamento<small>pagos, mas fora da planilha de Compras</small></th><td className="n ruim">{r$(neg(p.comprasNaoLancadas))}</td></tr>}
              <tr><th>(−) Fornecedores: pagos em dinheiro<small>da gaveta</small></th><td className="n">{r$(-p.fornDinheiro)}</td></tr>
              <tr><th>(−) Fornecedores: pagos na sangria</th><td className="n">{r$(-p.fornSangria)}</td></tr>
              {m.temBanco && <tr><th>(−) Despesas da loja<small>contas, serviços, impostos, folha</small></th><td className="n">{r$(neg(p.despesas))}</td></tr>}
              {!!p.naoIdentificado && <tr><th>(−) Saídas sem identificação</th><td className="n ruim">{r$(neg(p.naoIdentificado))}</td></tr>}
              {m.temBanco && <>
                <tr className="hf-tot"><th>(=) Sobra da operação</th><td className="n">{r$(m.prazo.aReceber - (p.operacao ?? 0))}</td></tr>
                <tr><th>(−) Retiradas pessoais<small>pelo banco · limite do plano {brl0(m.retiradas.limite)}</small></th><td className={"n" + (p.retiradas != null && p.retiradas > m.retiradas.limite ? " ruim" : "")}>{r$(neg(p.retiradas))}</td></tr>
                <tr className="hf-fin"><th>(=) Caixa que devia sobrar</th><td className="n">{r$(m.devia)}</td></tr>
              </>}
            </tbody>
          </table>
        </Passo>
        {m.temBanco && m.banco && m.escapou != null ? <>
          <Seta valor={m.devia!} para={5} texto="guarde este número: ele é comparado no passo 5" />

          <Passo n={4} titulo="O que sobrou de verdade" pergunta="O extrato do Itaú: quanto o saldo cresceu (ou caiu) no período.">
            <table className="hf-t">
              <tbody>
                <tr><th>Saldo no início</th><td className="n">{r$(m.banco.inicial)}</td></tr>
                <tr><th>(+) Entradas</th><td className="n">{r$(m.banco.entradas)}</td></tr>
                <tr><th>(−) Saídas</th><td className="n">{r$(-m.banco.saidas)}</td></tr>
                <tr className="hf-tot"><th>(=) Saldo no fim</th><td className="n">{r$(m.banco.final)}</td></tr>
                <tr className="hf-fin"><th>(=) Caixa que se formou<small>saldo do fim − saldo do início</small></th><td className="n">{r$(m.banco.formou)}</td></tr>
              </tbody>
            </table>
          </Passo>
          <Seta valor={m.banco.formou} para={5} />

          <Passo n={5} titulo="A diferença e onde ela está" pergunta="O que devia sobrar menos o que sobrou. Depois, forma por forma, onde o dinheiro não chegou.">
            <table className="hf-t">
              <tbody>
                <tr><th>Caixa que devia sobrar<small>vem do passo 3</small></th><td className="n">{r$(m.devia)}</td></tr>
                <tr><th>(−) Caixa que se formou<small>vem do passo 4{m.banco.formou < 0 ? " · o banco caiu, então tirar um número negativo aumenta a diferença" : ""}</small></th><td className="n">{r$(m.banco.formou)}</td></tr>
                <tr className="hf-fin"><th>{m.escapou > 0 ? "(=) Escapou" : "(=) Sobrou além do previsto"}</th><td className={"n" + (m.escapou > 0 ? " ruim" : "")}>{r$(Math.abs(m.escapou))}</td></tr>
              </tbody>
            </table>
            <h4 className="dcc-sub">Onde está a diferença</h4>
            <table className="hf-t">
              <thead><tr><th>Forma</th><th className="n">Devia chegar</th><th className="n">Chegou</th><th className="n">Faltou</th></tr></thead>
              <tbody>{m.rastreio.map((r) => <Rastro key={r.nome} r={r} />)}</tbody>
              <tfoot><tr className="hf-fin"><th colSpan={3}>(=) Soma: o mesmo que escapou</th><td className="n">{r$(m.escapou)}</td></tr></tfoot>
            </table>
          </Passo>
        </> : (
          <div className="dcc-passo"><p className="hf-mute">Os passos 4 e 5 (o que sobrou no banco e a diferença) precisam do extrato do Itaú deste mês. Anexe em Banco › Conciliação.</p>
            <table className="hf-t"><tbody>{m.rastreio.map((r) => <Rastro key={r.nome} r={r} />)}</tbody></table></div>
        )}

      </div>
      </details>
    </div>
  );
}

function Passo({ n, titulo, pergunta, children }: { n: number; titulo: string; pergunta: string; children: React.ReactNode }) {
  return (
    <section className="dcc-passo">
      <h3 className="dcc-pt"><span>{n}</span>{titulo}</h3>
      <p className="dcc-pq">{pergunta}</p>
      {children}
    </section>
  );
}

function Seta({ valor, para, texto }: { valor: number; para: number; texto?: string }) {
  return <div className="dcc-seta"><i>↓</i><span><b>{brl0(valor)}</b> {texto ?? `segue para o passo ${para}`}</span></div>;
}

const somaDe = (l: LinhaRastreio[], k: "devia" | "chegou") => l.reduce((a, r) => a + (r[k] ?? 0), 0);
const neg = (v: number | null) => (v == null ? null : -v);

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
