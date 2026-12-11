// Tela do Painel (só o desenho). Os dados vêm prontos de src/app/(sistema)/page.tsx (montarPainel).
import type { DinheiroLoja } from "@/lib/dinheiroLoja";
import { TrocarApelido } from "../TrocarApelido";
import { BotaoFoto } from "./BotaoFoto";
import Link from "next/link";
import { Fragment } from "react";
import { SaldoBanco } from "@/components/SaldoBanco";
import { SaldoRapido } from "./SaldoRapido";
import { AntecipacaoRapida } from "./AntecipacaoRapida";
import { DepositoRapido } from "./DepositoRapido";
import { RetiradaRapida } from "./RetiradaRapida";
import { Indicador } from "./Indicador";
import { Colunas, LinhaSaldo, MiniGrafico } from "./Graficos";
import { Atencao, type ItemAtencao } from "./Atencao";
import { MetasPainel } from "./MetasPainel";
import { brl } from "@/lib/formato";
import { ddmm, somarDias } from "@/lib/datas";
import type { Construcao, HistoriaSemana } from "@/lib/construcaoCaixa";
import type { ContaEmpresa } from "@/lib/contaEmpresa";
import { TAXAS_CARTAO } from "@/lib/taxasCartao";
import { PainelLinhas, type Linha, type Quadro } from "./PainelLinhas";
import type { TetoDaLoja } from "@/lib/tetoDados";
import type { TetoSemana } from "@/lib/tetoCompras";
type Acao = NonNullable<Quadro["acoes"]>[number];
import type { montarPainel } from "@/lib/painelHome";
import type { montarHoraHora } from "@/lib/horaHora";
import type { LinhaMeta } from "@/lib/metas";
import type { OperacaoMes } from "@/lib/dreOrcado";
import { IndicadoresOperacao } from "@/components/IndicadoresOperacao";
import type { Semana } from "@/lib/capacidade";

export type ItemDado = { texto: string; ok: boolean; link?: { href: string; texto: string } };
export type MetasDoPainel = { nome: string; linhas: LinhaMeta[]; resumo: string | null; foco: string | null; definidas: boolean };

/** Capacidade de pagamento de uma semana: entra × comprometido, folga e a frase do que fazer. */
function Capacidade({ s, titulo }: { s: Semana; titulo: string }) {
  const total = Math.max(s.entra, s.comprometido + s.outras, 1);
  return (
    <div className={"card c6 cap cap-" + s.tom}>
      <div className="ch"><h2>{titulo}</h2><span className="sub2">{s.rotulo}</span></div>
      <div className="cap-v"><span>{s.folga >= 0 ? "Folga" : "Passa do que entra"}</span><b className={s.folga >= 0 ? "bom" : "ruim"}>{brl(Math.abs(s.folga))}</b></div>
      <div className="cap-barras" aria-hidden="true">
        <div><span>Entra no banco</span><i className="cap-e" style={{ width: (s.entra / total) * 100 + "%" }} /><b>{brl(s.entra)}</b></div>
        <div><span>Comprometido</span><i className="cap-s" style={{ width: (s.comprometido / total) * 100 + "%" }} /><b>{brl(s.comprometido)}</b></div>
        {s.outras > 0 && <div><span>Outras saídas</span><i className="cap-o" style={{ width: (s.outras / total) * 100 + "%" }} /><b>{brl(s.outras)}</b></div>}
      </div>
      <p className="cap-f">{s.frase}</p>
      <p className="sub2 cap-nota">
        Comprometido = boletos {brl(s.boletos)} + compras fixas {brl(s.fixas)}.{s.estimado ? " Entradas dos dias ainda não vendidos pela média de cada dia da semana." : ""}{s.desde ? ` Previsão a partir de ${ddmm(s.desde)} (data do saldo).` : ""}
      </p>
    </div>
  );
}

const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function dataPorExtenso(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const t = `${DIAS_SEMANA[d.getUTCDay()]}, ${iso.slice(8, 10)} de ${MESES[d.getUTCMonth()]} de ${iso.slice(0, 4)}`;
  return t[0].toUpperCase() + t.slice(1);
}

export function PainelTela({ nome, hoje, hora, saudacao, apelido, p, itens, saldo, contaAgora, dinheiroLoja, construcao, teto, conta, hh, metas, semanas, dados, operacao, conciliar, ocultos = [], naoPrevistos, whats, foto }: {
  nome: string; hoje: string; hora: string; saudacao: string; apelido: string;
  p: ReturnType<typeof montarPainel>; itens: ItemAtencao[];
  saldo: { rotulo: string; valor: string; velho: boolean } | null; conta: string;
  /** Último saldo do Itaú − boletos pagos depois. */
  construcao?: Construcao | null;
  dinheiroLoja?: DinheiroLoja | null;
  contaAgora?: ContaEmpresa | null; teto?: TetoDaLoja | null;
  hh: ReturnType<typeof montarHoraHora> | null; metas: MetasDoPainel; semanas: Semana[]; dados: ItemDado[];
  operacao?: { op: OperacaoMes; base: OperacaoMes | null; nomeBase: string; rotulo: string } | null;
  conciliar?: { pendentes: number; ate: string } | null;
  /** Quadros escondidos em Configurações › Quadros do Painel. */
  ocultos?: string[];
  naoPrevistos?: { valor: number; qtd: number; mes: string } | null;
  /** Resumo pronto para mandar no WhatsApp. */
  whats?: string;
  /** O mesmo resumo, codificado para a imagem (/api/resumo-imagem). */
  foto?: string;
}) {
  const ver = (id: string) => !ocultos.includes(id);
  const [vOntem, vMes, ...vendas] = p.vendas;
  const totFormas = p.formas.reduce((s, f) => s + f.valor, 0);
  const destaque = (d: typeof vOntem) => (
    <div className="hero-k">
      <Link className="hero-rot" href={d.href}>{d.rotulo} ›</Link>
      {d.falta ? <div className="hero-falta">{d.falta.texto} {d.falta.link && <Link href={d.falta.link.href}>{d.falta.link.texto} ›</Link>}</div> : (
        <>
          <div className="hero-v" data-conta>{d.valor}</div>
          <div className="hero-d">
            {d.delta && <span className={"hero-delta " + (d.delta.bom === false ? "ruim" : "")}>{d.delta.sobe ? "▲" : "▼"} {d.delta.texto}</span>}
            {d.nota && <span>{d.nota.texto}</span>}
          </div>
        </>
      )}
      {d.mini && <MiniGrafico {...d.mini} tipo="linha" altura={54} claro />}
    </div>
  );

  // ── As histórias do Painel (cada linha: começo, meio e fim) ──
  const mil = (v: number) => (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const pill = (d?: { texto: string; sobe: boolean; bom: boolean | null } | null) => d ? { texto: `${d.sobe ? "▲" : "▼"} ${d.texto}`, bom: d.bom ?? d.sobe } : undefined;
  const ind = (d: typeof vOntem, lado: string) => d.falta
    ? { et: d.rotulo.split(" · ")[0], lado, vazio: d.falta.texto }
    : { et: d.rotulo.split(" · ")[0], lado, valor: d.valor, pill: pill(d.delta), cmp: d.nota ? [d.nota.texto] : [] };
  const metaVenda = metas.linhas.find((l) => l.chave === "venda" && l.meta && l.progresso != null);
  const qMes = ind(vMes, vMes.rotulo.split(" · ")[1] ?? "");
  const linhas: Linha[] = [{
    n: "01", titulo: "Venda", sub: "de hoje, de ontem e do mês, sempre contra o mesmo período anterior", link: { href: "/vendas", texto: "ver vendas" }, mais: { href: "/vendas", texto: "Ver mais em Vendas" },
    quadros: [
      hh?.temHoje
        ? { et: `Hoje até ${hh.hora}h`, lado: "ao vivo", valor: brl(hh.vendido),
            pill: hh.variacaoTxt ? { texto: `${(hh.variacao ?? 0) >= 0 ? "▲" : "▼"} ${hh.variacaoTxt} vs ${hh.nomeAnt}`, bom: (hh.variacao ?? 0) >= 0 } : undefined,
            cmp: [...(hh.antMesmoHorario > 0 ? [<Fragment key="ant">{hh.nomeAnt[0].toUpperCase() + hh.nomeAnt.slice(1)} até {hh.hora}h: <b>{brl(hh.antMesmoHorario)}</b></Fragment>] : []),
                  ...(hh.previsao ? [<Fragment key="prev">Deve fechar em ≈ <b>{brl(Math.round(hh.previsao / 10) * 10)}</b></Fragment>] : [])] }
        : { et: "Hoje", lado: "ao vivo", vazio: hh ? "A venda de hoje ainda não chegou." : "Planilha de venda por hora não ligada." },
      ind(vOntem, vOntem.rotulo.split(" · ")[1] ?? ""),
      metaVenda ? { ...qMes, barra: { pct: metaVenda.progresso!, marca: metaVenda.marca }, cmp: [...(qMes.cmp ?? []), `${Math.round(metaVenda.progresso! * 100)}% da meta de ${metaVenda.meta}`] } : qMes,
    ],
  }];
  if (construcao?.historia) linhas.push(resultadoPrimeiro(linhaConstrucao(construcao.historia, hoje, teto?.esta)));
  if (contaAgora) linhas.push(resultadoPrimeiro(linhaConta(contaAgora, hoje)));
  if (teto) linhas.push(resultadoPrimeiro(linhaTeto(teto)));
  if (dinheiroLoja) linhas.push(resultadoPrimeiro(linhaDinheiro(dinheiroLoja, hoje)));
  const maxPag = Math.max(...p.pagamentos.map((c) => c.valor ?? 0), 1);
  const pHoje = p.pagamentos[0];
  const maior = p.pagamentos.reduce((a, c) => ((c.valor ?? 0) > (a.valor ?? 0) ? c : a), p.pagamentos[0]);
  const atras = p.financeiro.find((d) => d.rotulo.startsWith("Boletos atrasados"));
  linhas.push({
    n: "04", titulo: "Pagamentos", sub: "o que sai hoje, o resto da semana e o total", link: { href: "/boletos", texto: "boletos" }, mais: { href: "/boletos", texto: "Ver mais em Boletos" },
    quadros: [
      { et: "Hoje", lado: pHoje?.dica[0].replace(" (hoje)", "") ?? "", valor: brl(pHoje?.valor ?? 0),
        acoes: pHoje?.valor ? [{ tom: "bad", titulo: pHoje.dica[2] ?? "boletos de hoje", texto: "vencem hoje", href: "/boletos", botao: "Pagar" }] : [{ tom: "ok", titulo: "Nada para pagar hoje" }] },
      { et: "Os próximos dias", lado: "em mil reais", barras: p.pagamentos.map((c, k) => ({ rot: c.dica[0].split(" ")[0], txt: c.valor ? mil(c.valor) : "—", pct: (c.valor ?? 0) / maxPag, hoje: k === 0 })) },
      { et: "Total", lado: "7 dias", valor: brl(p.totalPag),
        linhas: [{ a: "Atrasados", b: atras && atras.valor !== brl(0) ? atras.valor : "nenhum ✓", tom: atras && atras.valor !== brl(0) ? "bad" : "ok" },
                 ...(maior?.valor ? [{ a: "Dia mais pesado", b: `${maior.dica[0].replace(" (hoje)", "")} · ${brl(maior.valor)}` }] : [])] },
    ],
  });
  const ruins = itens.filter((x) => x.gravidade === "bad"), avisos = itens.filter((x) => x.gravidade === "warn");
  const acao = (x: ItemAtencao, tom: "bad" | "warn"): Acao => ({ tom, titulo: x.titulo + (x.valor ? ` · ${x.valor}` : ""), texto: x.texto, href: x.acao.href, botao: x.acao.texto });
  if (ver("pendencias")) linhas.push({
    n: "05", titulo: "O que precisa de você", sub: "do mais urgente para o que já está em dia",
    quadros: [
      { et: "Urgente", lado: ruins.length ? `${ruins.length} ${ruins.length === 1 ? "item" : "itens"}` : "", acoes: ruins.length ? ruins.slice(0, 3).map((x) => acao(x, "bad")) : [{ tom: "ok", titulo: "Nada urgente ✓" }] },
      { et: "Lançar", lado: "", acoes: ([] as Acao[]).concat([...avisos.slice(0, 3).map((x) => acao(x, "warn")), ...dados.filter((d) => !d.ok).slice(0, 2).map((d) => ({ tom: "warn" as const, titulo: d.texto, href: d.link?.href, botao: d.link?.texto }))].slice(0, 3), avisos.length || dados.some((d) => !d.ok) ? [] : [{ tom: "ok", titulo: "Nada para lançar ✓" }]) },
      { et: "Em dia ✓", lado: "", acoes: dados.filter((d) => d.ok).slice(0, 3).map((d) => ({ tom: "ok" as const, titulo: d.texto })) },
    ],
  });

  linhas.forEach((l, i) => { l.n = String(i + 1).padStart(2, "0"); });
  return (
    <div className="grid painel">
      <PainelLinhas linhas={linhas} topo={
        <section className="card hero luz" aria-label="Painel">
          <div className="hero-topo">
            <div>
              <p className="hero-oi">Oi, <TrocarApelido atual={apelido} />, tudo bem? {saudacao} 👋</p>
              <h1>Painel · {nome}</h1>
              <p className="hero-data">{dataPorExtenso(hoje)} · atualizado às {hora}</p>
            </div>
            {whats && foto && <BotaoFoto d={foto} texto={whats} nome={`resumo-${hoje}.png`} />}
          </div>
        </section>
      } />
      <h2 className="painel-sec c12 pl-mais">Mais detalhes</h2>
      {operacao && ver("clientes") && (
        <IndicadoresOperacao op={operacao.op} base={operacao.base} rotulo={operacao.rotulo} nomeBase={operacao.nomeBase} className="card c12 dx-op dx-op-painel" />
      )}

      {ver("dinheiro") && <>
        <h2 className="painel-sec c12">Dinheiro e contas {naoPrevistos && <Link className="sec-link" href={`/boletos?mes=${naoPrevistos.mes}&busca=${encodeURIComponent("Não previsto")}`}>não previstos no mês: {brl(naoPrevistos.valor)} ›</Link>}</h2>
        <SaldoBanco rotulo={saldo?.rotulo ?? "Saldo Itaú"} valor={saldo?.valor ?? "Não informado"} conta={conta} hoje={hoje} velho={saldo?.velho} conciliar={conciliar} />
        {p.financeiro.map((d) => <Indicador key={d.rotulo} {...d} />)}
      </>}

      {ver("metas") && <>
        <h2 className="painel-sec c12">Metas do mês <Link className="sec-link" href="/vendas/fechamentos?v=mes">fechamento do mês ›</Link></h2>
        <MetasPainel {...metas} />
      </>}
      {ver("vendas") && <>
        <h2 className="painel-sec c12">Vendas e margem</h2>
        {vendas.map((d) => <Indicador key={d.rotulo} {...d} largura="c3" />)}
      </>}
      {ver("capacidade") && <>
        <h2 className="painel-sec c12">Capacidade de pagamento <Link className="sec-link" href="/vendas/fechamentos">fechamento da semana ›</Link></h2>
        {semanas[0] && <Capacidade s={semanas[0]} titulo="Esta semana" />}
        {semanas[1] && <Capacidade s={semanas[1]} titulo="Semana que vem" />}
        {!semanas.length && <div className="card c12"><p className="sub2" style={{ padding: 4 }}>Informe o saldo do Itaú para calcular a capacidade de pagamento.</p></div>}
      </>}
      {hh && ver("hora") && (
        <div className="card c12" id="hora">
          <div className="ch">
            <h2>Venda de hoje, hora a hora</h2>
            <span className="sub2">{hh.pico != null ? `pico: ${hh.pico}h · mais fraca: ${hh.fraca}h (últimos 28 dias)` : ""}</span>
          </div>
          <div className="legenda"><span><i className="lg-col" />hoje</span><span><i className="lg-ref" />{hh.nomeAnt}</span></div>
          {hh.parou && <p className="entrada-msg erro" style={{ margin: "0 0 8px" }}>A venda parou de chegar desde as {hh.ultimaHora ?? "?"}h. <b>Como resolver:</b> confira se o computador da loja está ligado, com o Chrome e o Claude abertos, e se o retaguarda não saiu do login.</p>}
          <Colunas colunas={hh.colunas} titulo="Venda de hoje por hora, com o mesmo dia da semana passada" altura={200} />
        </div>
      )}
      {ver("graficos") && <>
      <div className="card c8">
        <div className="ch"><h2>Venda dos últimos 14 dias</h2><span className="sub2">Média {brl(p.mediaDia)}/dia</span></div>
        <div className="legenda"><span><i className="lg-col" />venda do dia</span><span><i className="lg-ref" />mesmo dia da semana anterior</span></div>
        <Colunas colunas={p.colunas} titulo="Venda por dia nos últimos 14 dias" altura={210} />
      </div>
      <div className="card c4">
        <div className="ch"><h2>Formas de pagamento</h2><span className="sub2">No mês</span></div>
        <div className="formas">
          {p.formas.length ? p.formas.map((f) => (
            <div key={f.nome} className="forma">
              <div className="forma-t"><span>{f.nome}</span><b>{brl(f.valor)}</b></div>
              <div className="forma-b"><i style={{ width: (f.valor / p.formas[0].valor) * 100 + "%" }} /><span>{Math.round((f.valor / totFormas) * 100)}%</span></div>
            </div>
          )) : <p className="sub2">Sem fechamentos no mês.</p>}
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Saldo previsto (banco + dinheiro)</h2><Link className="sub2" href="/cria-fluxo">Dia a dia ›</Link></div>
        <LinhaSaldo pontos={p.pontos} titulo="Saldo previsto (banco + dinheiro) nos próximos dias" altura={190} />
      </div>
      </>}
      <p className="painel-quadros"><Link href="/configuracoes#quadros">{ocultos.length ? `${ocultos.length} ${ocultos.length === 1 ? "quadro escondido" : "quadros escondidos"} · ` : ""}Escolher quadros ›</Link></p>
    </div>
  );
}

/** Linha "Construção do caixa": entrou, pagou e sobrou, planejado × realizado. */
/** O primeiro quadro que aparece é o resultado (o que tem que ter agora); começo e meio vêm depois, para conferir. */
export function resultadoPrimeiro(l: Linha): Linha {
  const fim = l.quadros.at(-1)!;
  return { ...l, quadros: [{ ...fim, et: fim.et.replace(/^Fim · /, "Agora · ") }, ...l.quadros.slice(0, -1)] };
}

export function linhaConstrucao(h: HistoriaSemana, hoje: string, teto?: TetoSemana): Linha {
    const ate = h.ate === hoje ? "hoje" : ddmm(h.ate);
    const sinalV = (v: number) => (v < 0 ? "− " : "") + brl(Math.abs(v));
    const aPagar = h.aPagar ?? 0, vai = Math.round((h.sobrou - aPagar) * 100) / 100;
    return {
      n: "02", titulo: "Construção do caixa", sub: `semana ${ddmm(h.ini)} a ${ddmm(h.fim)} · o que entrou, o que foi pago, o que sobrou e o plano`,
      link: { href: "/cria-fluxo/mensal", texto: "plano do mês" }, mais: { href: "/cria-fluxo", texto: "Ver mais no Cria Fluxo" },
      quadros: [
        { et: "Começo · entrou na semana", lado: `${ddmm(h.ini)} até ${ate}`, valor: brl(h.entrou), tom: "ok",
          linhas: [{ a: "Pix (cai na hora)", b: "+ " + brl(h.pix) },
                   { a: "Débito (dia útil seguinte, sem a taxa)", b: "+ " + brl(h.debito) },
                   { a: "Crédito e vale (de 30 dias atrás, sem a taxa)", b: "+ " + brl(h.creditoVale) },
                   { a: "= Caiu no Itaú", b: brl(h.itau), forte: true },
                   { a: `Dinheiro das vendas · ${h.diasFech} ${h.diasFech === 1 ? "fechamento" : "fechamentos"}`, b: "+ " + brl(h.dinheiro) },
                   { a: "= Entrou", b: brl(h.entrou), forte: true }],
          cmp: [<Fragment key="r">A receber: <b>{brl(h.aReceber)}</b> de crédito e vale vendidos nesta semana (caem daqui a 30 dias).</Fragment>,
                "Pelos fechamentos do caixa, com os cartões já sem a taxa da Cielo."] },
        { et: "Meio · pagou e sobrou", lado: `até ${ate}`, valor: sinalV(h.sobrou), tom: h.sobrou >= 0 ? "ok" : "bad",
          linhas: [{ a: "Entrou", b: brl(h.entrou) },
                   { a: `Boletos e Pix pagos pelo Itaú · ${h.qtdBanco}`, b: "− " + brl(h.pagoBanco) },
                   { a: `Pago em dinheiro · ${h.qtdDinheiro}`, b: "− " + brl(h.pagoDinheiro) },
                   ...(h.sangria ? [{ a: "Sangria (já ficou fora do dinheiro contado)", b: brl(h.sangria) }] : []),
                   { a: "= Sobrou (caixa gerado)", b: sinalV(h.sobrou), forte: true }],
          cmp: h.semFechHoje ? ["Hoje ainda sem fechamento: o que foi pago hoje já saiu, mas as vendas de hoje só entram quando o fechamento for lançado."] : undefined },
        { et: "Fim · planejado × realizado", lado: `semana até ${ddmm(h.fim)}`, valor: sinalV(vai), tom: vai >= h.metaSemana ? "ok" : "bad",
          pill: { texto: `${vai >= h.metaSemana ? "▲" : "▼"} ${brl(Math.abs(Math.round((vai - h.metaSemana) * 100) / 100))} ${vai >= h.metaSemana ? "acima" : "abaixo"} da meta`, bom: vai >= h.metaSemana },
          linhas: [{ a: `Venda planejada${h.ultimoFech ? ` até ${ddmm(h.ultimoFech)}` : ""}`, b: brl(h.vendaPlan) },
                   { a: "Venda realizada", b: brl(h.vendaReal), tom: h.vendaReal >= h.vendaPlan ? "ok" : "bad" },
                   { a: `Construção planejada (meta: ${Math.round(h.pctMeta * 1000) / 10}% da venda da semana)`, b: brl(h.metaSemana), forte: true },
                   { a: "Construção realizada até agora (sobrou)", b: sinalV(h.sobrou), tom: h.sobrou >= 0 ? "ok" : "bad" },
                   ...(aPagar ? [{ a: "− Boletos e Pix que ainda vencem até domingo", b: "− " + brl(aPagar), tom: "bad" as const }] : []),
                   { a: "= Sobra depois de pagar a semana", b: sinalV(vai), forte: true }],
          cmp: [...(teto ? [<Fragment key="t">Compras que vencem nesta semana: <b>{brl(teto.totVariaveis)}</b> de variáveis para um teto de <b>{brl(teto.podeUsar)}</b> · {teto.aindaPode >= 0 ? "dentro do teto ✓" : <>passou <b>{brl(-teto.aindaPode)}</b>: é dinheiro que deixou de virar caixa</>}.</Fragment>] : []),
                vai >= h.metaSemana ? "Mesmo pagando tudo o que vence até domingo, a meta da semana já está batida ✓" : <Fragment key="f">Para bater a meta, o que ainda entra até {ddmm(h.fim)} (as vendas dos próximos dias) precisa deixar mais <b>{brl(Math.round((h.metaSemana - vai) * 100) / 100)}</b>.</Fragment>] },
      ],
    };
}

/** Linha "Meta de compra": a regra da planilha Fluxo Semanal, na semana em que vence o pedido de hoje. */
export function linhaTeto(t: TetoDaLoja): Linha {
  const s = t.pedidoSemana, e = t.esta;
  const comprometido = Math.round((s.contas + s.totFixas + s.totVariaveis) * 100) / 100;
  const sinalV = (v: number) => (v < 0 ? "− " : "") + brl(Math.abs(v));
  const pct = (TAXAS_CARTAO.debito * 100).toFixed(2).replace(".", ",");
  return {
    n: "04", titulo: "Meta de compra", sub: `boletos de ${ddmm(s.ini)} a ${ddmm(s.fim)} (onde vence o pedido de hoje) · esta semana ${e.aindaPode >= 0 ? `ainda cabe ${brl(e.aindaPode)}` : `passou ${brl(-e.aindaPode)} do teto`}`,
    link: { href: "/compras/teto", texto: "teto" }, mais: { href: "/compras/teto", texto: "Ver mais em Compras › Teto" },
    quadros: [
      { et: "Começo · vai entrar de débito + PIX", lado: `${ddmm(s.ini)} a ${ddmm(s.fim)}`, valor: brl(s.entra), tom: "ok",
        linhas: [{ a: `Débito (dia útil seguinte, sem a taxa de ${pct}%)`, b: "+ " + brl(s.debito) }, { a: "PIX (cai na hora)", b: "+ " + brl(s.pix) }, { a: "= Paga os boletos da semana", b: brl(s.entra), forte: true }],
        cmp: [s.previsto ? "Dias ainda sem fechamento: pela média do mesmo dia da semana no mês anterior. O real entra no lugar quando o fechamento é lançado." : "Tudo pelos fechamentos já lançados.",
              "Crédito e vale não entram aqui: eles pagam as contas fixas."] },
      { et: "Meio · já comprometido", lado: "boletos e compras", valor: brl(comprometido), tom: "bad",
        linhas: [{ a: "Contas fixas pelo banco (o que o crédito e o vale não cobrem)", b: "− " + brl(s.contas) },
                 { a: `Compras fixas da semana${s.ini > t.esta.ini ? " (o maior entre a média e a nota)" : " (notas)"}`, b: "− " + brl(s.totFixas) },
                 { a: `Variáveis já lançadas · ${s.variaveis.length}`, b: "− " + brl(s.totVariaveis) }],
        cmp: [s.variaveis.slice(0, 4).map((v) => `${v.fornecedor.split(" ")[0]} ${brl(v.valor)}`).join(" · ") || "Nenhuma variável lançada ainda para essa semana."] },
      { et: "Fim · ainda pode comprar", lado: "variáveis", valor: sinalV(s.aindaPode), tom: s.aindaPode >= 0 ? "ok" : "bad",
        pill: { texto: `Pedido de hoje: cabe até ${brl(Math.max(0, t.pedido.cabe))}`, bom: t.pedido.cabe > 0 },
        linhas: [{ a: "Entra − contas − fixas = limite", b: sinalV(s.limite) },
                 { a: "× 80% (20% fica de reserva no banco)", b: sinalV(s.podeUsar), forte: true },
                 { a: "− Variáveis já lançadas", b: "− " + brl(s.totVariaveis) },
                 { a: "= Ainda pode", b: sinalV(s.aindaPode), forte: true, tom: s.aindaPode >= 0 ? "ok" : "bad" }],
        cmp: [<Fragment key="p">Pedido feito hoje chega ~{ddmm(t.pedido.chega)} e o boleto vence {ddmm(t.pedido.vence)}: nesse dia cabe até <b>{brl(Math.max(0, t.pedido.cabe))}</b>. Mais de um pedido na semana: some os valores, o limite da semana vale para todos.</Fragment>,
              "Os 20% que não viram compra são o caixa que a loja constrói."] },
    ],
  };
}

/** Linha "Conta da empresa": saldo e conferência, o que entrou e foi pago depois, provisionado agora. */
export function linhaDinheiro(d: DinheiroLoja, hoje: string): Linha {
  const quando = (x: string) => (x === hoje ? "hoje" : x === somarDias(hoje, -1) ? "ontem" : ddmm(x));
  const r = (n: number) => Math.round(n * 100) / 100;
  const entrou = r(d.fechSemana.reduce((s, f) => s + f.dinheiro, 0));
  const comeco = r(d.tinhaAntes + entrou);
  const sangria = r(d.fechSemana.reduce((s, f) => s + f.sangria, 0));
  const ultimo = d.fechSemana.at(-1);
  const deAbertura = d.semIni === somarDias(d.abertura, 1);
  const falta = d.semFech.length ? `Falta lançar o fechamento de ${d.semFech.slice(-3).map((x) => quando(x)).join(", ")}: o dinheiro desse dia ainda não entrou.` : null;
  return {
    n: "", titulo: "Dinheiro da loja", sub: `deve ter agora ${brl(d.agora)} na gaveta e no cofre${ultimo ? ` · tinha ${brl(d.tinhaAntes)} + fechamento${d.fechSemana.length > 1 ? "s" : ""} ${brl(entrou)}` : ""}${d.saiuSemana ? ` − pago em dinheiro ${brl(d.saiuSemana)}` : ""}${d.depositadoSemana ? ` − depositado ${brl(d.depositadoSemana)}` : ""}`,
    link: { href: "/banco/caixa", texto: "caixa da loja" }, mais: { href: "/banco/caixa", texto: "Ver mais no Caixa da loja" },
    quadros: [
      { et: "Começo · tinha + fechamento", lado: ultimo ? `até ${quando(ultimo.dia)}` : `desde ${ddmm(d.semIni)}`, valor: brl(comeco),
        linhas: [{ a: deAbertura ? `Tinha na abertura (${ddmm(d.abertura)})` : `Tinha no começo da semana (${ddmm(d.semIni)})`, b: brl(d.tinhaAntes) },
                 ...d.fechSemana.map((f) => ({ a: `+ Fechamento ${quando(f.dia)} · dinheiro contado`, b: "+ " + brl(f.dinheiro), tom: "ok" as const })),
                 { a: "= Tem com o fechamento", b: brl(comeco), forte: true }],
        cmp: [falta ?? (sangria ? `Sangrias da semana: ${brl(sangria)}. Já ficaram fora do dinheiro contado, por isso não descontam de novo.` : "O dinheiro contado de cada fechamento entra aqui assim que o fechamento é lançado.")] },
      { et: "Meio · saiu em dinheiro", lado: `desde ${ddmm(d.semIni)}`, valor: (d.saiuSemana ? "− " : "") + brl(d.saiuSemana), tom: d.saiuSemana ? "bad" : "",
        linhas: d.pagosSemana.length ? [
                 ...d.pagosSemana.slice(0, 5).map((x) => ({ a: `${quando(x.dia)} · ${x.nome}`, b: "− " + brl(x.valor) })),
                 ...(d.pagosSemana.length > 5 ? [{ a: `e mais ${d.pagosSemana.length - 5}`, b: "− " + brl(r(d.pagosSemana.slice(5).reduce((s, x) => s + x.valor, 0))) }] : []),
                 { a: "= Saiu", b: "− " + brl(d.saiuSemana), forte: true }] : undefined,
        cmp: ["Compras e contas pagas com o dinheiro do caixa (forma Dinheiro em Boletos)."],
        vazio: d.pagosSemana.length ? undefined : "Nada pago em dinheiro nesta semana." },
      { et: "Fim · deve ter em dinheiro agora", lado: "gaveta + cofre", valor: brl(d.agora), tom: "laranja",
        linhas: [{ a: deAbertura ? `Tinha na abertura (${ddmm(d.abertura)})` : `Tinha no começo da semana (${ddmm(d.semIni)})`, b: brl(d.tinhaAntes) },
                 ...d.fechSemana.map((f) => ({ a: `+ Fechamento ${quando(f.dia)} · dinheiro contado`, b: "+ " + brl(f.dinheiro), tom: "ok" as const })),
                 ...(d.saiuSemana ? [{ a: `− Pago em dinheiro · ${d.pagosSemana.length}`, b: "− " + brl(d.saiuSemana), tom: "bad" as const }] : []),
                 ...d.depositosSemana.map((x) => ({ a: `− Depositado no Itaú ${quando(x.dia)}`, b: "− " + brl(x.valor), tom: "bad" as const })),
                 { a: "= Deve ter agora", b: brl(d.agora), forte: true }],
        cmp: [<DepositoRapido key="dep" hoje={hoje} recentes={[...d.depositos].reverse()} />, <RetiradaRapida key="ret" hoje={hoje} origem="dinheiro" recentes={d.retiradas} />, "Conte o dinheiro: se não bater, falta lançar algum pagamento em dinheiro ou depósito.", "As vendas de hoje entram quando o fechamento de hoje for lançado."] },
    ],
  };
}

export function linhaConta(conta: ContaEmpresa, hoje: string): Linha {
  const quando = (d: string) => (d === hoje ? "hoje" : d === somarDias(hoje, -1) ? "ontem" : ddmm(d));
  const c = conta, cf = c.conf;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const sinal = (v: number) => (v < 0 ? "− " : "") + brl(Math.abs(v));
  const cielo = c.naCielo > 0 ? `Crédito e vale não entram no banco: ficam na Cielo até você antecipar. Na Cielo agora (crédito + voucher): ${brl(c.naCielo)}.` : "Crédito e vale não entram no banco: ficam na Cielo até você antecipar.";
  const faltaPix = c.semFech.length ? `Falta o fechamento de ${c.semFech.map((d) => quando(d)).join(", ")}: o Pix desse dia ainda não está aqui.` : null;

  // ── 1. Quanto tem no banco agora ──
  const agora: Quadro = { et: "Quanto tem no banco agora", lado: "Itaú", valor: brl(c.agora), tom: "laranja",
    linhas: [{ a: `Saldo que você lançou (${quando(c.data)})`, b: brl(c.saldo) },
             { a: "+ Pix das vendas", b: "+ " + brl(c.entrou.pix), tom: "ok" },
             { a: "+ Débito das vendas (já sem a taxa)", b: "+ " + brl(c.entrou.debito), tom: "ok" },
             ...(c.entrou.antecipacao ? [{ a: "+ Antecipação (crédito que veio da Cielo)", b: "+ " + brl(c.entrou.antecipacao), tom: "ok" as const }] : []),
             ...(c.entrou.deposito ? [{ a: "+ Depósito do dinheiro da loja", b: "+ " + brl(c.entrou.deposito), tom: "ok" as const }] : []),
             { a: `− Boletos e Pix que você pagou (${c.pagos.length})`, b: "− " + brl(c.pago), tom: c.pago ? "bad" as const : undefined },
             { a: "= Tem no banco agora", b: brl(c.agora), forte: true }],
    cmp: [`É o saldo que você lançou ${quando(c.data)}, mais o que entrou das vendas, menos o que você pagou depois dele.`,
          ...(faltaPix ? [faltaPix] : []),
          <SaldoRapido key="saldo" hoje={hoje} />,
          cielo,
          <Link key="cred" href="/banco/credito" style={{ color: "var(--brand2)", fontWeight: 600, fontSize: 13 }}>Ver crédito a receber, dia a dia ›</Link>,
          <AntecipacaoRapida key="antec" hoje={hoje} recentes={c.antecipacoes} />,
          <RetiradaRapida key="ret" hoje={hoje} origem="conta" recentes={c.retiradas.filter((x) => !x.dinheiro)} />] };

  // ── 2. O saldo bateu? ──
  const confere: Quadro = !cf
    ? { et: "O saldo bateu?", lado: "conferência", vazio: "Lance o saldo do Itaú todo dia de manhã. No dia seguinte o site confere: pega o saldo anterior, soma o que entrou, tira o que você pagou e diz se bateu." }
    : cf.faltaFech.length
    ? { et: "O saldo bateu?", lado: `dia ${ddmm(cf.de)}`, valor: "Falta o fechamento", tom: "",
        cmp: [`Para conferir o saldo de ${ddmm(cf.para)}, falta lançar o fechamento de ${cf.faltaFech.map((d) => ddmm(d)).join(", ")}. Sem ele o site não sabe o Pix e o débito desse dia.`] }
    : { et: "O saldo bateu?", lado: `dia ${ddmm(cf.de)}`, valor: cf.bateu ? "✓ Bateu" : brl(Math.abs(cf.diferenca)), tom: cf.bateu ? "ok" : "bad",
        pill: cf.bateu ? undefined : { texto: cf.diferenca < 0 ? "⚠ Sumiram da conta" : "⚠ Sobraram na conta", bom: false },
        cmp: [cf.bateu
          ? `Pela conta do site, em ${ddmm(cf.para)} de manhã deveria ter ${brl(cf.previsto)}. Você lançou ${brl(cf.informado)}. Está certo.`
          : `Pela conta do site, em ${ddmm(cf.para)} de manhã deveria ter ${brl(cf.previsto)}. Você lançou ${brl(cf.informado)}. ` +
            (cf.diferenca < 0
              ? `Ou seja, saíram ${brl(-cf.diferenca)} da conta que não estão lançados no site. Abra o extrato do Itaú de ${ddmm(cf.de)} e procure um pagamento ou débito que não está em Boletos.`
              : `Ou seja, entraram ${brl(cf.diferenca)} que o site não conhece. Abra o extrato do Itaú de ${ddmm(cf.de)} e procure essa entrada.`)],
        linhas: [{ a: `Saldo que você lançou em ${ddmm(cf.de)}`, b: brl(cf.saldoDe) },
                 { a: "+ Pix das vendas", b: "+ " + brl(cf.entrou.pix), tom: "ok" },
                 { a: "+ Débito das vendas", b: "+ " + brl(cf.entrou.debito), tom: "ok" },
                 ...(cf.entrou.antecipacao ? [{ a: "+ Antecipação", b: "+ " + brl(cf.entrou.antecipacao), tom: "ok" as const }] : []),
                 ...(cf.entrou.deposito ? [{ a: "+ Depósito do dinheiro da loja", b: "+ " + brl(cf.entrou.deposito), tom: "ok" as const }] : []),
                 ...cf.pagos.slice(0, 4).map((x) => ({ a: `− ${x.nome}`, b: "− " + brl(x.valor), tom: "bad" as const })),
                 ...(cf.pagos.length > 4 ? [{ a: `− e mais ${cf.pagos.length - 4} pagamentos`, b: "− " + brl(r2(cf.pagos.slice(4).reduce((t, x) => t + x.valor, 0))), tom: "bad" as const }] : []),
                 { a: `= Deveria ter em ${ddmm(cf.para)}`, b: brl(cf.previsto), forte: true },
                 { a: `Você lançou em ${ddmm(cf.para)}`, b: brl(cf.informado), forte: true },
                 { a: "= Diferença", b: (cf.diferenca > 0 ? "+ " : "") + sinal(cf.diferenca), forte: true, tom: cf.bateu ? "ok" : "bad" }] };

  // ── 3. Dá para pagar os boletos? ──
  const pagar: Quadro = (() => {
    const am = c.amanha, dAm = am.dia;
    const ate = c.aPagar.filter((x) => x.dia <= hoje), deAm = c.aPagar.filter((x) => x.dia > hoje && x.dia <= dAm);
    const soma = (l: typeof ate) => r2(l.reduce((t, x) => t + x.valor, 0));
    const sHoje = r2(c.agora - soma(ate)), sAm = r2(sHoje + am.entra.total - soma(deAm));
    const nomeAm = dAm === somarDias(hoje, 1) ? "amanhã" : ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][new Date(dAm + "T12:00:00").getDay()];
    const item = (x: (typeof ate)[number]) => ({ a: `− ${x.dia < hoje ? `atrasado ${ddmm(x.dia)} · ` : ""}${x.nome}`, b: "− " + brl(x.valor), tom: "bad" as const });
    const lista = (l: typeof ate, n0: number) => { const n = l.length === n0 + 1 ? n0 + 1 : n0; return [...l.slice(0, n).map(item), ...(l.length > n ? [{ a: `− e mais ${l.length - n} boletos`, b: "− " + brl(soma(l.slice(n))), tom: "bad" as const }] : [])]; };
    const frase = (v: number, quando: string) => (v >= 0 ? `sobram ${brl(v)}` : `faltam ${brl(-v)}`) + ` depois de pagar os boletos de ${quando}`;
    const falta = Math.max(0, -Math.min(sHoje, sAm));
    return { et: "Dá para pagar os boletos?", lado: `hoje e ${nomeAm}`, valor: sinal(sHoje), tom: sHoje < 0 ? "bad" : "ok",
      pill: sHoje < 0 ? { texto: `⚠ Hoje faltam ${brl(-sHoje)}`, bom: false } : sAm < 0 ? { texto: `Hoje dá · ${nomeAm} faltam ${brl(-sAm)}`, bom: false } : { texto: `✓ Dá para pagar hoje e ${nomeAm}`, bom: true },
      cmp: [`Hoje ${frase(sHoje, "hoje")}. ${nomeAm[0].toUpperCase() + nomeAm.slice(1)} ${frase(sAm, nomeAm)}.`,
            ...(falta > 0 ? [`Para cobrir os ${brl(falta)}, antecipe crédito da Cielo${c.naCielo > 0 ? ` (tem ${brl(c.naCielo)} lá)` : ""} ou negocie a data de algum boleto.`] : []),
            ...(am.hojeSemFech ? ["O débito das vendas de hoje só entra quando o fechamento de hoje for lançado (cai no dia útil seguinte)."] : [])],
      linhas: [{ a: "Tem no banco agora", b: brl(c.agora) },
               ...(ate.length ? lista(ate, 5) : [{ a: "− Boletos de hoje", b: brl(0) }]),
               { a: "= Sobra hoje", b: sinal(sHoje), forte: true, tom: sHoje < 0 ? "bad" as const : "ok" as const },
               ...(am.entra.debito ? [{ a: `+ Débito que cai ${nomeAm}`, b: "+ " + brl(am.entra.debito), tom: "ok" as const }] : []),
               ...(deAm.length ? lista(deAm, 5) : [{ a: `− Boletos de ${nomeAm}`, b: brl(0) }]),
               { a: `= Sobra ${nomeAm}`, b: sinal(sAm), forte: true, tom: sAm < 0 ? "bad" as const : "ok" as const }] };
  })();

  return {
    n: "03", titulo: "Conta da empresa", sub: `tem ${brl(c.agora)} no Itaú agora`,
    link: { href: "/banco", texto: "banco" }, mais: { href: "/banco", texto: "Ver mais no Banco" },
    // A ordem fica pronta para resultadoPrimeiro (o último vai para a frente): agora, o saldo bateu?, dá para pagar?
    quadros: [confere, pagar, agora],
  };
}
