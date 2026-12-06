// Cria Fluxo › Meta semanal: quanto de caixa a semana precisa gerar (recebimentos − títulos − compras fixas
// − outras saídas), o andamento dia a dia, o ponto crítico de liquidez e o simulador "Pode retirar?".
import Link from "next/link";
import { redirect } from "next/navigation";
import { GraficoSemana } from "@/components/criaFluxo/GraficoSemana";
import { PodeRetirar } from "@/components/criaFluxo/PodeRetirar";
import { CardTopo } from "@/components/ui";
import { segundaDa } from "@/lib/capacidade";
import { diasDaSemana, diasDeCobertura, orcamentoDosDias, orcamentoGuardado, pontoCritico, vendaPrevistaDoMes } from "@/lib/criaFluxo";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { ddmm, ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { brl, pc } from "@/lib/formato";
import { previsoesGuardadas } from "@/lib/metasDados";
import { previsaoDaLoja } from "@/lib/previsaoLoja";
import { dreDaLoja } from "@/lib/planilhas/dre";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dsem = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dias1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function MetaSemanal({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO();
  const segAtual = segundaDa(hoje);
  // No domingo a semana corrente já acabou: o padrão passa a ser a semana que começa amanhã.
  const padrao = new Date(hoje + "T12:00:00Z").getUTCDay() === 0 ? somarDias(segAtual, 7) : segAtual;
  const pedida = (await searchParams).semana;
  let ini = pedida && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? segundaDa(pedida) : padrao;
  const minIni = somarDias(segAtual, -7), maxIni = somarDias(segAtual, 7);
  if (ini < minIni) ini = minIni;
  if (ini > maxIni) ini = maxIni;
  const fim = somarDias(ini, 6), mes = hoje.slice(0, 7);

  const [{ cfg, falta, erro }, prev, guardadas, fech, boletos, dre] = await Promise.all([
    configDaLoja(loja.id),
    seguro(previsaoDaLoja(loja, hoje, 14), null),
    seguro(previsoesGuardadas(loja.id, ini), new Map()),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -45), hoje), []),
    seguro(boletosDaLoja(loja.id, ini, fim), []),
    seguro(dreDaLoja(loja.cnpj), null),
  ]);

  const nav = (
    <div className="cf-nav">
      {ini > minIni && <Link href={`/cria-fluxo?semana=${somarDias(ini, -7)}`}>‹ Semana anterior</Link>}
      <b>Semana {ddmm(ini)} a {ddmm(fim)}</b>
      {ini < maxIni && <Link href={`/cria-fluxo?semana=${somarDias(ini, 7)}`}>Próxima semana ›</Link>}
    </div>
  );
  const aviso = falta ? (
    <div className="card c12 aviso-banco"><b>Falta um passo para salvar os parâmetros</b><p>As tabelas do Cria Fluxo ainda não existem no banco de dados. <b>Como resolver:</b> no Supabase, abra <b>SQL Editor</b>, cole o conteúdo do arquivo <code>supabase/migrations/0016_cria_fluxo.sql</code> e clique em <b>Run</b>. Depois recarregue esta página. Enquanto isso, a meta usa os parâmetros padrão (5% da venda, reserva mínima de R$ 7.000).</p>{erro && <p style={{ fontSize: 12, color: "var(--mute)" }}>Mensagem do banco: {erro}</p>}</div>
  ) : null;

  if (!prev) {
    return (
      <div className="grid">
        {aviso}
        <div className="card c12"><div className="soon">
          <h3>Falta o saldo de abertura</h3>
          <p>A meta semanal parte do saldo do Itaú. Informe o saldo de abertura em <Link href="/cria-fluxo/parametros">Parâmetros</Link> (ou atualize o saldo no Painel).</p>
        </div></div>
      </div>
    );
  }

  const semana = diasDaSemana(prev.dias, ini);
  const orcAtual = orcamentoDosDias(prev.dias, ini);
  const g = guardadas.get(ini);
  const orc = g ? orcamentoGuardado(g) : orcAtual;
  const meta = orc.meta;
  const porDia = new Map(semana.map((d) => [d.data, d]));
  const datas = Array.from({ length: 7 }, (_, i) => somarDias(ini, i));
  const desde = semana[0]?.data ?? null;

  const saldoIniSemana = semana[0]?.saldoIni ?? null;
  const saldoIniTxt = semana[0] ? (semana[0].data > ini ? `saldo de ${ddmm(somarDias(semana[0].data, -1))}` : `fim de ${dsem(somarDias(ini, -1))}, ${ddmm(somarDias(ini, -1))}`) : "";
  const realizado = semana.filter((d) => d.data < hoje && !d.estimado);
  const realAteOntem = realizado.reduce((s, d) => s + d.liquido, 0);
  const saldoFim = semana.at(-1)?.saldo ?? null;

  const abertos = boletos.filter((b) => !b.pago).map((b) => ({ fornecedor: b.fornecedor, valor: b.valor, pagarEm: b.pagarEm }));
  const pc1 = pontoCritico(semana, cfg.reservaMin, abertos, ini);

  const venda = vendaPrevistaDoMes(fech, mes, hoje);
  const metaMes = Math.round(venda.total * cfg.pctMeta);
  const despesaMes = dre?.dados?.fixos.total ?? prev.outras * 22;
  const cobertura = diasDeCobertura(prev.saldo.saldo, despesaMes);

  const proxIni = somarDias(ini, 7);
  const proxDias = prev.dias.filter((d) => d.data >= proxIni && d.data <= somarDias(proxIni, 6));
  const proxima = proxDias.length === 7 ? { rotulo: `${ddmm(proxIni)} a ${ddmm(somarDias(proxIni, 6))}`, meta: orcamentoDosDias(prev.dias, proxIni).meta } : null;

  const frase = !semana.length
    ? "Sem previsão para esta semana: o saldo informado é posterior a ela. A análise fica na Apuração semanal."
    : meta >= 0
      ? `Os recebimentos previstos pagam os títulos, as compras fixas e as despesas da semana e geram ${brl(meta)} de caixa.`
      : `Os compromissos da semana passam ${brl(-meta)} dos recebimentos previstos: a semana consome caixa.`;

  return (
    <div className="grid">
      {aviso}
      <div className="c12">{nav}</div>

      <div className="c5 acct">
        <span className="cf-selo">Semana {ddmm(ini)} a {ddmm(fim)} · {g ? "meta registrada" : "projeção"}</span>
        <div style={{ marginTop: 14, position: "relative", zIndex: 1 }}><small>Meta de geração de caixa · até domingo</small></div>
        <div className="cf-big">{brl(meta)}</div>
        <p className="cf-frase">{frase}</p>
        <div className="mini">
          <div><small>Realizado até ontem</small><b>{realizado.length ? brl(realAteOntem) : "—"}</b></div>
          <div><small>{g ? "Projeção atualizada" : "Recebimentos previstos"}</small><b>{brl(g ? orcAtual.meta : orc.recebimentos)}</b></div>
          <div><small>Saldo projetado (dom.)</small><b>{saldoFim == null ? "—" : brl(saldoFim)}</b></div>
        </div>
      </div>

      <div className="c7 card">
        <CardTopo titulo="Evolução semanal"><span className="sub" style={{ fontSize: 12.5, color: "var(--mute)" }}>geração de caixa acumulada</span></CardTopo>
        <div className="cf-leg"><span><i />Realizado</span><span><i className="t" />Projeção</span><span><i className="m" />Meta</span></div>
        <GraficoSemana meta={meta} pontos={datas.map((d) => ({ data: d, acumulado: porDia.get(d)?.acumulado ?? null, estimado: porDia.get(d)?.estimado ?? true }))} />
      </div>

      <div className="c12 cf-kpis">
        <div className={"cf-kp " + (cobertura == null ? "" : cobertura < 7 ? "ruim" : cobertura < 20 ? "at" : "bom")}>
          <small>Dias de cobertura</small><b>{cobertura == null ? "—" : dias1(cobertura) + " dias"}</b>
          <span>saldo ÷ despesa fixa diária · mínimo 7</span>
        </div>
        <div className="cf-kp"><small>Meta do mês ({pc(cfg.pctMeta, 0)} da venda)</small><b>{brl(metaMes)}</b><span>venda prevista de {MESES[Number(mes.slice(5, 7)) - 1]}: {brl(venda.total)}</span></div>
        <div className="cf-kp"><small>Venda lançada no mês</small><b>{brl(venda.lancada)}</b><span>{venda.total > 0 ? pc(venda.lancada / venda.total, 0) : "0%"} da venda prevista</span></div>
        <div className={"cf-kp " + (pc1 && pc1.negativo ? "ruim" : pc1?.abaixoDaReserva ? "at" : "bom")}>
          <small>Menor saldo da semana</small><b>{pc1 ? brl(pc1.saldo) : "—"}</b>
          <span>{pc1 ? `${dsem(pc1.data)}, ${ddmm(pc1.data)} · reserva mínima ${brl(cfg.reservaMin)}` : "sem previsão"}</span>
        </div>
      </div>

      {pc1 && (
        pc1.abaixoDaReserva ? (
          <div className={"c12 cf-alerta" + (pc1.negativo ? " ruim" : "")}>
            <div className="ic">!</div>
            <div>
              <b>Ponto crítico de liquidez: {dsem(pc1.data)}, {ddmm(pc1.data)}.</b>
              <p>O saldo projetado é de <b>{brl(pc1.saldo)}</b>, {pc1.negativo ? "negativo" : `abaixo da reserva mínima de ${brl(cfg.reservaMin)}`}.
                {pc1.sugestao
                  ? <> {pc1.sugestao.titulos.length === 1 ? "Sugestão: renegociar o vencimento do título " : "Sugestão: renegociar o vencimento destes títulos "}
                    {pc1.sugestao.titulos.map((t, i) => <span key={t.fornecedor + t.pagarEm + i}>{i ? (i === pc1.sugestao!.titulos.length - 1 ? " e " : ", ") : ""}<b>{t.fornecedor}</b> ({brl(t.valor)}, {ddmm(t.pagarEm)})</span>)}
                    {" "}para {ddmm(pc1.sugestao.para)} ({brl(pc1.sugestao.total)}). O menor saldo da semana passa a {brl(pc1.sugestao.saldoDepois)}.
                    {!pc1.sugestao.basta && " Ainda não basta: além disso, segure compras a prazo e retiradas até esse dia."}</>
                  : " Segure compras a prazo e retiradas até esse dia."}
              </p>
            </div>
          </div>
        ) : (
          <div className="c12 cf-alerta bom">
            <div className="ic">✓</div>
            <div><b>Liquidez em ordem nesta semana.</b><p>O menor saldo projetado é {brl(pc1.saldo)} ({dsem(pc1.data)}, {ddmm(pc1.data)}), acima da reserva mínima de {brl(cfg.reservaMin)}.</p></div>
          </div>
        )
      )}

      <div className="c7 card">
        <CardTopo titulo="Fluxo diário"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>conta Itaú · toque no dia para ver o que será pago</span></CardTopo>
        <div className="cb">
          <div className="cf-fluxo">
            <div className="cf-fl cab"><span>Dia</span><span className="n">Em caixa</span><span className="n">A pagar</span><span className="n">Resta</span></div>
            {datas.map((d) => {
              const x = porDia.get(d);
              const pagar = boletos.filter((b) => b.pagarEm === d && !b.pago);
              const linha = (
                <div className={"cf-fl" + (d === hoje ? " hoje" : "")}>
                  <span><b>{dsem(d).slice(0, 3)} {ddmm(d)}</b><small>{!x ? "antes do saldo" : x.estimado ? "projeção" : d < hoje ? "realizado" : "lançado"}</small></span>
                  <span className="n">{x ? brl0(x.saldoIni + x.entradas) : "—"}</span>
                  <span className="n">{x ? brl0(-x.saidas) : "—"}</span>
                  <span className={"n " + (!x ? "" : x.saldo < 0 ? "ruim" : x.saldo < cfg.reservaMin ? "at" : "bom")}><b>{x ? brl0(x.saldo) : "—"}</b></span>
                </div>
              );
              return x && x.saidas > 0 ? (
                <details key={d} className="cf-fld">
                  <summary>{linha}</summary>
                  <div className="cf-fld-det">
                    {pagar.map((b) => <div key={b.id} className="kv"><span>{b.fornecedor}<small>título{b.forma ? " · " + b.forma : ""}</small></span><b>{brl(b.valor)}</b></div>)}
                    {x.fixas > 0 && <div className="kv"><span>Compras fixas<small>roteiro de compras</small></span><b>{brl(x.fixas)}</b></div>}
                    {x.outras > 0 && <div className="kv"><span>Outras saídas<small>média conciliada por dia útil</small></span><b>{brl(x.outras)}</b></div>}
                    <p className="cf-nota" style={{ margin: "4px 0 0" }}>Em caixa = saldo do início do dia {brl(x.saldoIni)} + entradas {brl(x.entradas)}.</p>
                  </div>
                </details>
              ) : <div key={d}>{linha}</div>;
            })}
          </div>
          {desde && desde > ini && <p className="cf-nota">A previsão começa em {ddmm(desde)}, dia seguinte ao saldo informado ({ddmmaaaa(prev.saldo.data)}).</p>}
        </div>
      </div>

      <div className="c5 card">
        <CardTopo titulo="Orçamento da semana"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>{g ? "registrado na segunda" : "projeção atual"}</span></CardTopo>
        <div className="cb">
          {saldoIniSemana != null && <div className="kv"><span>Saldo inicial no banco<small>{saldoIniTxt}</small></span><b>{brl(saldoIniSemana)}</b></div>}
          <div className="kv"><span>+ Recebimentos previstos<small>cartões e Pix das vendas</small></span><b>{brl(orc.recebimentos)}</b></div>
          <div className="kv"><span>− Títulos (fornecedores)<small>boletos lançados</small></span><b>{brl(-orc.titulos)}</b></div>
          <div className="kv"><span>− Compras fixas<small>roteiro de compras</small></span><b>{brl(-orc.fixas)}</b></div>
          <div className="kv"><span>− Outras saídas<small>média conciliada (despesas e pró-labore){cfg.prolaboreSemana > 0 ? ` · pró-labore orçado ${brl(cfg.prolaboreSemana)}` : ""}</small></span><b>{brl(-orc.outras)}</b></div>
          <div className="kv tot"><span>= Geração de caixa da semana<small>{meta < 0 ? "a semana consome caixa" : "meta da semana"}</small></span><b className={meta < 0 ? "ruim" : ""}>{brl(meta)}</b></div>
          {saldoIniSemana != null && <div className="kv tot"><span>= Saldo final previsto (dom.)<small>saldo inicial + geração da semana</small></span><b className={saldoIniSemana + meta < 0 ? "ruim" : ""}>{brl(saldoIniSemana + meta)}</b></div>}
          {cfg.caixaFisico != null && <div className="kv"><span>Caixa físico (espécie)<small>gaveta + cofre na abertura · não entra no banco, paga fornecedores em dinheiro</small></span><b>{brl(cfg.caixaFisico)}</b></div>}
          {g && Math.abs(orcAtual.meta - meta) >= 1 && <p className="cf-nota">Projeção atualizada: {brl(orcAtual.meta)} ({orcAtual.meta >= meta ? "+" : ""}{brl(orcAtual.meta - meta)} contra a meta). A diferença é analisada na Apuração semanal.</p>}
        </div>
      </div>

      <div className="c12 card">
        <CardTopo titulo="Pode retirar?"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>simule antes de qualquer retirada ou pagamento extra</span></CardTopo>
        <div className="cb">
          <PodeRetirar semana={semana} meta={meta} reservaMin={cfg.reservaMin} metaMes={metaMes} proxima={proxima} desde={hoje} />
        </div>
      </div>
    </div>
  );
}
