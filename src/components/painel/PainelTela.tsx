// Tela do Painel (só o desenho). Os dados vêm prontos de src/app/(sistema)/page.tsx (montarPainel).
import { TrocarApelido } from "../TrocarApelido";
import { BotaoFoto } from "./BotaoFoto";
import Link from "next/link";
import { SaldoBanco } from "@/components/SaldoBanco";
import { Indicador } from "./Indicador";
import { Colunas, LinhaSaldo, MiniGrafico } from "./Graficos";
import { Atencao, type ItemAtencao } from "./Atencao";
import { MetasPainel } from "./MetasPainel";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";
import type { Construcao } from "@/lib/construcaoCaixa";
import { ConstrucaoCaixa } from "./ConstrucaoCaixa";
import { PainelLuz } from "./PainelLuz";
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

export function PainelTela({ nome, hoje, hora, saudacao, apelido, p, itens, saldo, contaAgora, construcao, conta, hh, metas, semanas, dados, operacao, conciliar, ocultos = [], naoPrevistos, whats, foto }: {
  nome: string; hoje: string; hora: string; saudacao: string; apelido: string;
  p: ReturnType<typeof montarPainel>; itens: ItemAtencao[];
  saldo: { rotulo: string; valor: string; velho: boolean } | null; conta: string;
  /** Último saldo do Itaú − boletos pagos depois. */
  construcao?: Construcao | null;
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

  return (
    <div className="grid painel painel-vivo">
      <PainelLuz />
      <section className="card c12 hero luz" aria-label="Venda">
        <div className="hero-topo">
          <div>
            <p className="hero-oi">Oi, <TrocarApelido atual={apelido} />, tudo bem? {saudacao} 👋</p>
            <h1>Painel · {nome}</h1>
            <p className="hero-data">{dataPorExtenso(hoje)} · atualizado às {hora}</p>
          </div>
          {whats && foto && <BotaoFoto d={foto} texto={whats} nome={`resumo-${hoje}.png`} />}
        </div>
        <div className="hero-ks tres">
          <div className="hero-k">
            <Link className="hero-rot" href="#hora">Hoje até {hh?.temHoje ? hh.hora + "h" : "agora"} ›</Link>
            {hh?.temHoje ? (
              <>
                <div className="hero-v" data-conta>{brl(hh.vendido)}</div>
                <div className="hero-d">
                  {hh.variacaoTxt && <span className={"hero-delta " + ((hh.variacao ?? 0) < 0 ? "ruim" : "")}>{(hh.variacao ?? 0) >= 0 ? "▲" : "▼"} {hh.variacaoTxt} vs {hh.nomeAnt}</span>}
                  <span>{hh.antMesmoHorario > 0 ? `${hh.nomeAnt} até ${hh.hora}h: ${brl(hh.antMesmoHorario)}` : "no mesmo horário"}</span>
                </div>
                {hh.previsao && <div className="hero-d hero-prev">Pelo seu jeito de vender, o dia deve fechar em ≈ {brl(Math.round(hh.previsao / 10) * 10)}</div>}
              </>
            ) : (
              <div className="hero-falta">{hh ? "A venda de hoje ainda não chegou." : "Planilha de venda por hora não ligada."}</div>
            )}
          </div>
          {destaque(vOntem)}
          {destaque(vMes)}
        </div>
      </section>

      {/* Faixa "Dados": só aparece cheia quando algo está atrasado ou faltando; com tudo em dia vira um selo discreto. */}
      {dados.some((d) => !d.ok) ? (
        <div className="card c12 dados-faixa" aria-label="Situação dos dados">
          <b>Atenção aos dados:</b>
          {dados.filter((d) => !d.ok).map((d) => (
            <span key={d.texto} className="dz w"><i />{d.texto}{d.link && <Link href={d.link.href}> {d.link.texto} ›</Link>}</span>
          ))}
        </div>
      ) : (
        <details className="c12 dados-ok">
          <summary><i />Dados em dia</summary>
          <div className="dados-faixa">
            {dados.map((d) => <span key={d.texto} className="dz"><i />{d.texto}</span>)}
          </div>
        </details>
      )}

      {construcao ? <ConstrucaoCaixa c={construcao} /> : <div className="card c12"><p className="sub2" style={{ padding: 4 }}>Construção do caixa: defina a abertura em <Link href="/cria-fluxo/parametros">Cria Fluxo › Parâmetros</Link> para o quadro aparecer.</p></div>}
      {contaAgora && (
        <div className="card c6 conta-agora conta-dest luz">
          <div className="ch"><h2>Deve ter na conta agora</h2><span className="sub2">Itaú</span></div>
          <div className="cd-v" data-conta>{brl(contaAgora.agora)}</div>
          <div className="ca-linhas">
            <div><span>Saldo inicial · Itaú em {ddmm(contaAgora.data)}</span><b>{brl(contaAgora.saldo)}</b></div>
            <div><span>− Pagamentos depois do saldo{contaAgora.qtd ? ` (${contaAgora.qtd})` : ""}<small>boletos e Pix lançados como pagos</small></span><b className="ca-sai">{brl(contaAgora.boletos)}</b></div>
            {contaAgora.lista.length > 0 && (
              <details className="ca-lista"><summary>ver os pagamentos</summary>
                {contaAgora.lista.map((x, k) => <div key={k}><span>{ddmm(x.dia)} · {x.nome} <small>{x.forma}</small></span><b>{brl(x.valor)}</b></div>)}
              </details>
            )}
          </div>
          <p className="sub2 ca-nota">Pagou algo no Pix (ex.: conserto)? Lance em Boletos › Pagamento não previsto e ele sai daqui. As vendas em Pix e cartão não entram: a conciliação da semana confere dia a dia.</p>
        </div>
      )}
      {ver("pendencias") && <div className="card c6 precisa luz">
        <div className="ch"><h2>O que precisa de você</h2><span className="sub2">{itens.length ? (itens.length === 1 ? "1 item" : itens.length + " itens") : "tudo em dia"}</span></div>
        <Atencao itens={itens} max={5} />
      </div>}
      <div className="card c12 luz pag-sem">
        <div className="ch"><h2>Pagamentos da semana</h2><b className="ps-tot" data-conta>{brl(p.totalPag)}</b></div>
        <div className="ps-dias">
          {p.pagamentos.map((c) => (
            <div key={c.rotulo} className={"ps-dia" + (c.valor ? "" : " vazio") + (c.destaque ? " hoje" : "")} title={c.dica.join(" · ")}>
              <b>{c.dica[0].replace(" (hoje)", "")}{c.destaque ? " · hoje" : ""}</b>
              <div className="ps-bar"><i style={{ ["--w" as string]: (c.valor ? (c.valor / Math.max(...p.pagamentos.map((x) => x.valor ?? 0), 1)) * 100 : 0) + "%" }} /></div>
              <span>{c.valor ? brl(c.valor) : "—"}</span>
            </div>
          ))}
        </div>
        <Link className="sub2 ps-link" href="/boletos">ver todos os boletos ›</Link>
      </div>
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
