// Cria Fluxo › Meta semanal: o caixa da semana dia a dia (débito + Pix + dinheiro; crédito fica para antecipar),
// quanto a semana gera de caixa, o ponto crítico, quando antecipar e o simulador "Pode retirar?".
import Link from "next/link";
import { redirect } from "next/navigation";
import { GraficoSemana } from "@/components/criaFluxo/GraficoSemana";
import { PlanoAcao } from "@/components/criaFluxo/PlanoAcao";
import { PodeRetirar } from "@/components/criaFluxo/PodeRetirar";
import { RitmoSemana } from "@/components/criaFluxo/RitmoSemana";
import { CardTopo } from "@/components/ui";
import { segundaDa } from "@/lib/capacidade";
import { diasDeCobertura, pontoCritico, semanaDoCaixa, vendaPrevistaDoMes, vendaPrevistaPeriodo } from "@/lib/criaFluxo";
import { ritmoDaSemana } from "@/lib/criaFluxoRitmo";
import { habitualDoExtrato, planoDaSemana } from "@/lib/criaFluxoAcao";
import { extratoDaLoja } from "@/lib/extrato/dados";
import { apelidoAtual } from "@/lib/apelido";
import { configDaLoja, fluxoDaLoja } from "@/lib/criaFluxoDados";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { ddmm, ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { brl, pc } from "@/lib/formato";
import { dreDaLoja } from "@/lib/planilhas/dre";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dsem = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dias1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);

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
  const minIni = somarDias(segAtual, -7), maxIni = somarDias(segAtual, 21);
  if (ini < minIni) ini = minIni;
  if (ini > maxIni) ini = maxIni;
  const fim = somarDias(ini, 6), mes = hoje.slice(0, 7);

  const { cfg, falta, erro } = await configDaLoja(loja.id);
  const [fc, fech, dre, ext] = await Promise.all([
    seguro(fluxoDaLoja(loja, cfg, hoje, somarDias(fim, 21)), null),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -45), hoje), []),
    seguro(dreDaLoja(loja.cnpj), null),
    seguro(extratoDaLoja(loja, somarDias(hoje, -40), hoje), null),
  ]);

  const nav = (
    <div className="cf-nav">
      {ini > minIni && <Link href={`/cria-fluxo?semana=${somarDias(ini, -7)}`}>‹ Semana anterior</Link>}
      <b>Semana {ddmm(ini)} a {ddmm(fim)}</b>
      {ini < maxIni && <Link href={`/cria-fluxo?semana=${somarDias(ini, 7)}`}>Próxima semana ›</Link>}
    </div>
  );
  const aviso = falta ? (
    <div className="card c12 aviso-banco"><b>Falta um passo para salvar os parâmetros</b><p>As tabelas do Cria Fluxo ainda não existem no banco de dados. <b>Como resolver:</b> no Supabase, abra <b>SQL Editor</b>, cole o conteúdo do arquivo <code>supabase/migrations/0016_cria_fluxo.sql</code> e clique em <b>Run</b>. Depois recarregue esta página.</p>{erro && <p style={{ fontSize: 12, color: "var(--mute)" }}>Mensagem do banco: {erro}</p>}</div>
  ) : null;

  if (!fc) {
    return (
      <div className="grid">
        {aviso}
        <div className="card c12"><div className="soon">
          <h3>Falta o saldo de abertura</h3>
          <p>O fluxo parte do saldo do Itaú. Informe o saldo de abertura em <Link href="/cria-fluxo/parametros">Parâmetros</Link>.</p>
        </div></div>
      </div>
    );
  }

  const diasSem = fc.dias.filter((d) => d.data >= ini && d.data <= fim);
  const semana = semanaDoCaixa(fc.dias, ini);
  const porDia = new Map(diasSem.map((d) => [d.data, d]));
  const datas = Array.from({ length: 7 }, (_, i) => somarDias(ini, i));
  const desde = diasSem[0]?.data ?? null;
  const t = (k: "debito" | "pix" | "dinheiro" | "titulos" | "roteiro" | "despesas" | "folha" | "avista" | "sangria" | "antecipar") => soma(diasSem.map((d) => d[k]));
  const recebimentos = t("debito") + t("pix") + t("dinheiro");
  const pagamentos = t("titulos") + t("roteiro") + t("despesas") + t("folha") + t("avista") + t("sangria");
  const meta = recebimentos - pagamentos;
  const saldoIni = diasSem[0] ? diasSem[0].bancoIni + diasSem[0].especieIni : null;
  const saldoFim = diasSem.at(-1)?.resta ?? null;
  const antecipar = t("antecipar");
  const realizado = semana.filter((d) => d.data < hoje && !d.estimado);
  const realAteOntem = realizado.reduce((s, d) => s + d.liquido, 0);

  const abertos = fc.dias.flatMap((d) => d.pagamentos.filter((p) => p.tipo === "titulo" || p.tipo === "roteiro").map((p) => ({ fornecedor: p.descricao, valor: p.valor, pagarEm: p.data })));
  const pc1 = pontoCritico(semana, cfg.reservaMin, abertos, ini);

  const venda = vendaPrevistaDoMes(fech, mes);
  const metaMes = Math.round(venda.total * cfg.pctMeta);
  const despesaMes = dre?.dados?.fixos.total ?? fc.outrasDia * 22;
  const cobertura = diasDeCobertura(fc.saldoBanco + fc.especie, despesaMes);

  const proxIni = somarDias(ini, 7);
  const prox = fc.dias.filter((d) => d.data >= proxIni && d.data <= somarDias(proxIni, 6));
  const proxima = prox.length === 7 ? { rotulo: `${ddmm(proxIni)} a ${ddmm(somarDias(proxIni, 6))}`, meta: soma(prox.map((d) => d.entradas - d.aPagar)) } : null;

  // Ritmo da semana e o que fazer até domingo (recalculam a cada fechamento lançado).
  const rit = ritmoDaSemana(fech, ini);
  const vendaSemana = vendaPrevistaPeriodo(fech, ini, fim, hoje).total;
  const guardar = Math.round(vendaSemana * cfg.pctMeta);
  const retirada = cfg.prolaboreSemana;
  const tetoCompras = Math.round(vendaPrevistaPeriodo(fech, somarDias(ini, -7), somarDias(ini, -1), hoje).total * 0.65);

  // Plano de ação: esta semana e a próxima, com o gasto habitual no Pix tirado do extrato (últimas 4 semanas com extrato).
  const ultimoExtrato = ext?.lancamentos.at(-1)?.data;
  const habitual = ext && ultimoExtrato ? habitualDoExtrato(ext.lancamentos, somarDias(ultimoExtrato, 1)) : null;
  const vendaDe = (i: string) => vendaPrevistaPeriodo(fech, i, somarDias(i, 6), hoje).total;
  const guardarDe = (i: string) => Math.round(vendaDe(i) * cfg.pctMeta);
  const ultimoDia = fc.dias.at(-1)?.data ?? ini;
  const base = (i: string) => ({ dias: fc.dias, ini: i, hoje, guardar: guardarDe(i), retirada, habitual, vendaPrevista: vendaDe(i), pctMeta: cfg.pctMeta });
  const folgaDe = (i: string) => (somarDias(i, 6) <= ultimoDia ? planoDaSemana(base(i)).folga : null);
  const planoAtual = diasSem.length ? planoDaSemana({ ...base(ini), guardar, vendaPrevista: vendaSemana, folgaDe }) : null;
  const planoProx = somarDias(proxIni, 6) <= ultimoDia ? planoDaSemana({ ...base(proxIni), folgaDe }) : null;

  const frase = !diasSem.length
    ? "Sem previsão para esta semana: o saldo informado é posterior a ela."
    : meta >= 0
      ? `Débito, Pix e dinheiro pagam os títulos, as compras e a folha da semana e geram ${brl(meta)} de caixa.`
      : `Os pagamentos da semana passam ${brl(-meta)} do que entra em débito, Pix e dinheiro: a semana consome caixa${antecipar > 0 ? ` e pede ${brl(antecipar)} de antecipação` : ""}.`;

  return (
    <div className="grid">
      {aviso}
      <div className="c12">{nav}</div>

      {planoAtual && <PlanoAcao atual={planoAtual} proxima={planoProx} apelido={await apelidoAtual()} rotuloAtual={ini === padrao ? "Esta semana" : `Semana ${ddmm(ini)}`} />}

      <RitmoSemana rit={rit} hoje={hoje} pctMeta={cfg.pctMeta} vendaSemana={vendaSemana} guardar={guardar} retirada={retirada} tetoCompras={tetoCompras} meta={meta} />

      <div className="c5 acct">
        <span className="cf-selo">Semana {ddmm(ini)} a {ddmm(fim)} · débito + Pix + dinheiro</span>
        <div style={{ marginTop: 14, position: "relative", zIndex: 1 }}><small>Geração de caixa da semana · até domingo</small></div>
        <div className="cf-big">{brl(meta)}</div>
        <p className="cf-frase">{frase}</p>
        <div className="mini">
          <div><small>Em caixa na abertura</small><b>{saldoIni == null ? "—" : brl(saldoIni)}</b></div>
          <div><small>Antecipar na semana</small><b>{brl(antecipar)}</b></div>
          <div><small>Resta no domingo</small><b>{saldoFim == null ? "—" : brl(saldoFim)}</b></div>
        </div>
      </div>

      <div className="c7 card">
        <CardTopo titulo="Evolução semanal"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Geração de caixa acumulada</span></CardTopo>
        <div className="cf-leg"><span><i />Realizado</span><span><i className="t" />Projeção</span><span><i className="m" />Fim da semana</span></div>
        <GraficoSemana meta={meta} pontos={datas.map((d) => ({ data: d, acumulado: semana.find((x) => x.data === d)?.acumulado ?? null, estimado: semana.find((x) => x.data === d)?.estimado ?? true }))} />
        {realizado.length > 0 && <p className="cf-nota" style={{ padding: "0 20px 14px", margin: 0 }}>Realizado até ontem: {brl(realAteOntem)}.</p>}
      </div>

      <div className="c12 cf-kpis">
        <div className={"cf-kp " + (cobertura == null ? "" : cobertura < 7 ? "ruim" : cobertura < 20 ? "at" : "bom")}>
          <small>Dias de cobertura</small><b>{cobertura == null ? "—" : dias1(cobertura) + " dias"}</b>
          <span>banco + espécie ÷ despesa fixa diária · mínimo 7</span>
        </div>
        <div className="cf-kp"><small>Meta do mês ({pc(cfg.pctMeta, 0)} da venda)</small><b>{brl(metaMes)}</b><span>venda prevista de {MESES[Number(mes.slice(5, 7)) - 1]}: {brl(venda.total)}</span></div>
        <div className={"cf-kp " + (antecipar > 0 ? "at" : "bom")}><small>Antecipação na semana</small><b>{brl(antecipar)}</b><span>{antecipar > 0 ? "crédito que precisa ser antecipado" : "a semana fecha sem antecipar"}</span></div>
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
              <p>Banco + espécie ficam em <b>{brl(pc1.saldo)}</b>, {pc1.negativo ? "negativo" : `abaixo da reserva mínima de ${brl(cfg.reservaMin)}`}.
                {pc1.negativo && <> Sem mudar nada, será preciso <b>antecipar {brl(-pc1.saldo)}</b> do crédito.</>}
                {pc1.sugestao
                  ? <> Alternativa: renegociar {pc1.sugestao.titulos.length === 1 ? "o título " : "os títulos "}
                    {pc1.sugestao.titulos.map((x, i) => <span key={x.fornecedor + x.pagarEm + i}>{i ? (i === pc1.sugestao!.titulos.length - 1 ? " e " : ", ") : ""}<b>{x.fornecedor}</b> ({brl(x.valor)}, {ddmm(x.pagarEm)})</span>)}
                    {" "}para {ddmm(pc1.sugestao.para)}. O menor saldo passa a {brl(pc1.sugestao.saldoDepois)}.</>
                  : " Segure compras a prazo e retiradas até esse dia."}
              </p>
            </div>
          </div>
        ) : (
          <div className="c12 cf-alerta bom">
            <div className="ic">✓</div>
            <div><b>Liquidez em ordem nesta semana.</b><p>O menor saldo é {brl(pc1.saldo)} ({dsem(pc1.data)}, {ddmm(pc1.data)}), acima da reserva mínima de {brl(cfg.reservaMin)}.</p></div>
          </div>
        )
      )}

      <div className="c7 card">
        <CardTopo titulo="Fluxo diário"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Saldo final = disponível − desembolsos</span></CardTopo>
        <div className="cb">
          <div className="cf-dias2">
            <div className="cf-d2-th"><span>Disponível</span><span>Desembolsos</span><span>Saldo final</span></div>
            {datas.map((d) => {
              const x = porDia.get(d);
              const cab = <div className="cf-d2-cab"><b>{dsem(d)}, {ddmm(d)}</b><small>{!x ? "antes do saldo" : x.fechada ? "loja fechada" : x.estimado ? "projeção" : d < hoje ? "realizado" : "lançado"}</small></div>;
              if (!x) return <div key={d} className="cf-d2 vazio">{cab}</div>;
              const linha = (rot: string, v: number, k?: number | string) => <div key={k ?? rot} className="cf-d2-l"><span>{rot}</span><span>{brl0(v)}</span></div>;
              const outrosPagar = [
                x.despesas > 0 ? linha("Despesas", x.despesas) : null,
                x.sangria > 0 ? linha("Sangria", x.sangria) : null,
              ];
              return (
                <div key={d} className={"cf-d2" + (d === hoje ? " hoje" : "") + (x.antecipar > 0 ? " neg" : "")}>
                  {cab}
                  <div className="cf-d2-cols">
                    <div className="cf-d2-col">
                      <b>{brl0(x.emCaixa)}</b>
                      {linha("Banco", x.bancoIni)}
                      {linha("Dinheiro", x.especieIni + x.dinheiro)}
                      {x.debito > 0 && linha("Débito", x.debito)}
                      {x.pix > 0 && linha("Pix", x.pix)}
                    </div>
                    <div className="cf-d2-col">
                      <b>{brl0(-x.aPagar)}</b>
                      {x.pagamentos.map((p, i) => linha(p.descricao, p.valor, i))}
                      {outrosPagar}
                      {x.aPagar === 0 && <div className="cf-d2-l"><span>Nada a pagar</span><span /></div>}
                    </div>
                    <div className={"cf-d2-col saldo " + (x.antecipar > 0 ? "ruim" : x.resta < cfg.reservaMin ? "at" : "bom")}>
                      <b>{brl0(x.antecipar > 0 ? x.restaSemAntecipar : x.resta)}</b>
                      {x.antecipar > 0 && <div className="cf-d2-l forte"><span>Antecipar</span><span>{brl0(x.antecipar)}</span></div>}
                      {x.antecipar > 0 && <div className="cf-d2-l"><span>Após antecipar</span><span>{brl0(x.resta)}</span></div>}
                      {x.dinheiroVendido > 0 && <div className="cf-d2-l"><span>Dinheiro p/ amanhã</span><span>{brl0(x.dinheiroVendido)}</span></div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {desde && desde > ini && <p className="cf-nota">O fluxo começa em {ddmm(desde)}, dia seguinte ao saldo informado ({ddmmaaaa(fc.saldoEm)}).</p>}
        </div>
      </div>

      <div className="c5 card">
        <CardTopo titulo="Orçamento da semana"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Débito + Pix + dinheiro</span></CardTopo>
        <div className="cb">
          {saldoIni != null && <div className="kv"><span>Em caixa na abertura<small>Banco + dinheiro já disponível</small></span><b>{brl(saldoIni)}</b></div>}
          <div className="kv"><span>+ Débito<small>Cai no dia útil seguinte</small></span><b>{brl(t("debito"))}</b></div>
          <div className="kv"><span>+ Pix</span><b>{brl(t("pix"))}</b></div>
          <div className="kv"><span>+ Dinheiro<small>Das vendas do dia anterior</small></span><b>{brl(t("dinheiro"))}</b></div>
          <div className="kv"><span>− Títulos lançados</span><b>{brl(-t("titulos"))}</b></div>
          <div className="kv"><span>− Compras previstas (roteiro)<small>A prazo, ainda não lançadas</small></span><b>{brl(-t("roteiro"))}</b></div>
          <div className="kv"><span>− Compras à vista<small>Pagas em dinheiro do caixa</small></span><b>{brl(-(t("avista") + t("sangria")))}</b></div>
          <div className="kv"><span>− Folha e 13º<small>Dias 15, 20 e 30</small></span><b>{brl(-t("folha"))}</b></div>
          <div className="kv tot"><span>= Geração de caixa da semana</span><b className={meta < 0 ? "ruim" : ""}>{brl(meta)}</b></div>
          {saldoIni != null && <div className="kv tot"><span>= Resta no domingo<small>Sem antecipar</small></span><b className={saldoIni + meta < 0 ? "ruim" : ""}>{brl(saldoIni + meta)}</b></div>}
          <p className="cf-nota">Crédito e vale não entram: a loja antecipa. Quando o saldo fica negativo, o dia mostra quanto antecipar.</p>
        </div>
      </div>

      <div className="c12 card">
        <CardTopo titulo="Pode retirar?"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Simule antes de qualquer retirada ou pagamento extra</span></CardTopo>
        <div className="cb">
          <PodeRetirar semana={semana} meta={meta} reservaMin={cfg.reservaMin} metaMes={metaMes} proxima={proxima} desde={hoje} />
        </div>
      </div>
    </div>
  );
}
