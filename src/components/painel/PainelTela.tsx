// Tela do Painel (só o desenho). Os dados vêm prontos de src/app/(sistema)/page.tsx (montarPainel).
import { TrocarApelido } from "../TrocarApelido";
import { BotaoFoto } from "./BotaoFoto";
import Link from "next/link";
import { Fragment } from "react";
import { SaldoBanco } from "@/components/SaldoBanco";
import { Indicador } from "./Indicador";
import { Colunas, LinhaSaldo, MiniGrafico } from "./Graficos";
import { Atencao, type ItemAtencao } from "./Atencao";
import { MetasPainel } from "./MetasPainel";
import { brl } from "@/lib/formato";
import { ddmm, somarDias } from "@/lib/datas";
import type { Construcao, HistoriaSemana } from "@/lib/construcaoCaixa";
import { PainelLinhas, type Linha, type Quadro } from "./PainelLinhas";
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

export function PainelTela({ nome, hoje, hora, saudacao, apelido, p, itens, saldo, contaAgora, dinheiroLoja, construcao, conta, hh, metas, semanas, dados, operacao, conciliar, ocultos = [], naoPrevistos, whats, foto }: {
  nome: string; hoje: string; hora: string; saudacao: string; apelido: string;
  p: ReturnType<typeof montarPainel>; itens: ItemAtencao[];
  saldo: { rotulo: string; valor: string; velho: boolean } | null; conta: string;
  /** Último saldo do Itaú − boletos pagos depois. */
  construcao?: Construcao | null;
  dinheiroLoja?: { abertura: string; tinha: number; vendas: number; diasVenda: number; sangria: number; pagos: { dia: string; nome: string; valor: number }[]; pagoTotal: number; agora: number; semFech: string[] } | null;
  contaAgora?: { data: string; saldo: number; boletos: number; qtd: number; lista: { dia: string; nome: string; forma: string; valor: number }[]; agora: number } | null;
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
  const quando = (d: string) => (d === hoje ? "hoje" : d === somarDias(hoje, -1) ? "ontem" : ddmm(d));
  if (construcao?.historia) linhas.push(linhaConstrucao(construcao.historia, hoje));
  if (contaAgora) {
    const porDia = new Map<string, { qtd: number; total: number }>();
    for (const x of contaAgora.lista) { const t = porDia.get(x.dia) ?? { qtd: 0, total: 0 }; t.qtd++; t.total += x.valor; porDia.set(x.dia, t); }
    const dias = [...porDia].sort((a, b) => (a[0] < b[0] ? 1 : -1));
    linhas.push({
      n: "03", titulo: "Conta da empresa", sub: "com quanto a conta começou, o que foi pago depois e o que tem que ter agora",
      link: { href: "/banco", texto: "banco" }, mais: { href: "/banco", texto: "Ver mais no Banco" },
      quadros: [
        { et: "Começo · a conta tinha", lado: `Itaú ${quando(contaAgora.data)}`, valor: brl(contaAgora.saldo),
          cmp: [<Fragment key="c">Saldo do Itaú em <b>{ddmm(contaAgora.data)}</b>, pelo extrato ou pelo que você informou no Painel.</Fragment>, "O que você já tinha lançado como pago antes de digitar o saldo está dentro dele. O que for pago depois sai desse valor."] },
        { et: "Meio · pago depois desse saldo", lado: contaAgora.qtd === 1 ? "1 pagamento" : `${contaAgora.qtd} pagamentos`, valor: (contaAgora.boletos ? "− " : "") + brl(contaAgora.boletos), tom: contaAgora.boletos ? "bad" : "",
          linhas: contaAgora.lista.length ? [...dias.slice(0, 3).map(([d, t]) => ({ a: `Pago ${quando(d)} · ${t.qtd} ${t.qtd === 1 ? "boleto" : "boletos"}`, b: "− " + brl(Math.round(t.total * 100) / 100) })),
                   ...(dias.length > 3 ? [{ a: `Outros ${dias.length - 3} dias`, b: "− " + brl(Math.round(dias.slice(3).reduce((s, [, t]) => s + t.total, 0) * 100) / 100) }] : []),
                   { a: "= Total pago", b: "− " + brl(contaAgora.boletos), forte: true }] : undefined,
          cmp: contaAgora.lista.length ? ["Boletos e Pix pagos pela conta do Itaú. O que foi pago em dinheiro do caixa não entra aqui."] : undefined,
          vazio: contaAgora.lista.length ? undefined : "Nenhum pagamento lançado depois do saldo." },
        { et: "Fim · deve ter na conta agora", lado: "Itaú", valor: brl(contaAgora.agora), tom: "laranja",
          linhas: [{ a: `Saldo Itaú ${quando(contaAgora.data)}`, b: brl(contaAgora.saldo) }, { a: "Pago depois", b: "− " + brl(contaAgora.boletos) }, { a: "= Deve ter agora", b: brl(contaAgora.agora), forte: true }],
          cmp: ["Confira no app do banco: se não bater, falta lançar algum pagamento."] },
      ],
    });
  }
  if (dinheiroLoja) {
    const d = dinheiroLoja;
    const porDia = new Map<string, { qtd: number; total: number }>();
    for (const x of d.pagos) { const t = porDia.get(x.dia) ?? { qtd: 0, total: 0 }; t.qtd++; t.total += x.valor; porDia.set(x.dia, t); }
    const dias = [...porDia].sort((a, b) => (a[0] < b[0] ? 1 : -1));
    const falta = d.semFech.length ? `Falta lançar o fechamento de ${d.semFech.slice(-3).map((x) => quando(x)).join(", ")}: o dinheiro das vendas desse dia ainda não entrou.` : null;
    linhas.push({
      n: "", titulo: "Dinheiro da loja", sub: `deve ter agora ${brl(d.agora)} na gaveta e no cofre · ${brl(d.tinha)} da abertura + ${brl(d.vendas)} de vendas em dinheiro − ${brl(Math.round((d.pagoTotal + d.sangria) * 100) / 100)} pagos em dinheiro`,
      link: { href: "/banco/caixa", texto: "caixa da loja" }, mais: { href: "/banco/caixa", texto: "Ver mais no Caixa da loja" },
      quadros: [
        { et: "Começo · tinha + vendas em dinheiro", lado: `desde ${ddmm(d.abertura)}`, valor: brl(Math.round((d.tinha + d.vendas) * 100) / 100),
          linhas: [{ a: `Tinha na abertura (${ddmm(d.abertura)})`, b: brl(d.tinha) },
                   { a: `+ Vendas em dinheiro${d.diasVenda ? ` · ${d.diasVenda} ${d.diasVenda === 1 ? "fechamento" : "fechamentos"}` : ""}`, b: "+ " + brl(d.vendas), tom: "ok" as const },
                   { a: "= Entrou no caixa", b: brl(Math.round((d.tinha + d.vendas) * 100) / 100), forte: true }],
          cmp: falta ? [falta] : ["A abertura vem do Cria Fluxo › Parâmetros; as vendas em dinheiro, de cada fechamento do caixa."] },
        { et: "Meio · saiu em dinheiro", lado: d.pagos.length === 1 ? "1 pagamento" : `${d.pagos.length} pagamentos`, valor: (d.pagoTotal + d.sangria ? "− " : "") + brl(Math.round((d.pagoTotal + d.sangria) * 100) / 100), tom: d.pagoTotal + d.sangria ? "bad" : "",
          linhas: d.pagos.length || d.sangria ? [
                   ...(d.sangria ? [{ a: "Sangria", b: "− " + brl(d.sangria) }] : []),
                   ...dias.slice(0, 3).map(([dia, t]) => ({ a: `Pago em dinheiro ${quando(dia)} · ${t.qtd}`, b: "− " + brl(Math.round(t.total * 100) / 100) })),
                   ...(dias.length > 3 ? [{ a: `Pago em dinheiro · outros ${dias.length - 3} dias`, b: "− " + brl(Math.round(dias.slice(3).reduce((s, [, t]) => s + t.total, 0) * 100) / 100) }] : []),
                   { a: "= Saiu", b: "− " + brl(Math.round((d.pagoTotal + d.sangria) * 100) / 100), forte: true }] : undefined,
          cmp: ["Compras e contas pagas com o dinheiro da gaveta (forma Dinheiro ou Sangria em Boletos)."],
          vazio: d.pagos.length || d.sangria ? undefined : "Nada pago em dinheiro desde a abertura." },
        { et: "Fim · deve ter em dinheiro agora", lado: "gaveta + cofre", valor: brl(d.agora), tom: "laranja",
          linhas: [{ a: "Entrou no caixa", b: brl(Math.round((d.tinha + d.vendas) * 100) / 100) },
                   { a: "− Saiu em dinheiro", b: "− " + brl(Math.round((d.pagoTotal + d.sangria) * 100) / 100) },
                   { a: "= Deve ter agora", b: brl(d.agora), forte: true }],
          cmp: [falta ?? "Conte o dinheiro: se não bater, falta lançar algum pagamento em dinheiro ou a sangria.", "As vendas de hoje entram quando o fechamento de hoje for lançado."] },
      ],
    });
  }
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
export function linhaConstrucao(h: HistoriaSemana, hoje: string): Linha {
    const ate = h.ate === hoje ? "hoje" : ddmm(h.ate);
    const sinalV = (v: number) => (v < 0 ? "− " : "") + brl(Math.abs(v));
    const aPagar = h.aPagar ?? 0, vai = Math.round((h.sobrou - aPagar) * 100) / 100;
    return {
      n: "02", titulo: "Construção do caixa", sub: `semana ${ddmm(h.ini)} a ${ddmm(h.fim)} · o que entrou, o que foi pago, o que sobrou e o plano`,
      link: { href: "/cria-fluxo/mensal", texto: "plano do mês" }, mais: { href: "/cria-fluxo", texto: "Ver mais no Cria Fluxo" },
      quadros: [
        { et: "Começo · entrou na semana", lado: `${ddmm(h.ini)} até ${ate}`, valor: brl(h.entrou), tom: "ok",
          linhas: [{ a: "Pix (cai na hora)", b: "+ " + brl(h.pix) },
                   { a: "Débito (cai no dia útil seguinte)", b: "+ " + brl(h.debito) },
                   { a: "Crédito e vale (vendas de 30 dias atrás)", b: "+ " + brl(h.creditoVale) },
                   { a: "= Caiu no Itaú", b: brl(h.itau), forte: true },
                   { a: `Dinheiro das vendas · ${h.diasFech} ${h.diasFech === 1 ? "fechamento" : "fechamentos"}`, b: "+ " + brl(h.dinheiro) },
                   { a: "= Entrou", b: brl(h.entrou), forte: true }],
          cmp: [<Fragment key="r">A receber: <b>{brl(h.aReceber)}</b> de crédito e vale vendidos nesta semana (caem daqui a 30 dias).</Fragment>,
                "Pelos fechamentos do caixa; no banco, o cartão cai com a taxa da Cielo descontada."] },
        { et: "Meio · pagou e sobrou", lado: `até ${ate}`, valor: sinalV(h.sobrou), tom: h.sobrou >= 0 ? "ok" : "bad",
          linhas: [{ a: "Entrou", b: brl(h.entrou) },
                   { a: `Boletos e Pix pagos pelo Itaú · ${h.qtdBanco}`, b: "− " + brl(h.pagoBanco) },
                   { a: `Pago em dinheiro · ${h.qtdDinheiro}`, b: "− " + brl(h.pagoDinheiro) },
                   ...(h.sangria ? [{ a: "Sangria", b: "− " + brl(h.sangria) }] : []),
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
          cmp: [vai >= h.metaSemana ? "Mesmo pagando tudo o que vence até domingo, a meta da semana já está batida ✓" : <Fragment key="f">Para bater a meta, o que ainda entra até {ddmm(h.fim)} (as vendas dos próximos dias) precisa deixar mais <b>{brl(Math.round((h.metaSemana - vai) * 100) / 100)}</b>.</Fragment>] },
      ],
    };
}
