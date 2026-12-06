// Cria Fluxo › Meta semanal: o caixa da semana dia a dia (débito + Pix + dinheiro; crédito fica para antecipar),
// quanto a semana gera de caixa, o ponto crítico, quando antecipar e o simulador "Pode retirar?".
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanoAcao } from "@/components/criaFluxo/PlanoAcao";
import { PodeRetirar } from "@/components/criaFluxo/PodeRetirar";
import { RitmoSemana } from "@/components/criaFluxo/RitmoSemana";
import { CardTopo } from "@/components/ui";
import { segundaDa } from "@/lib/capacidade";
import { pontoCritico, semanaDoCaixa, vendaPrevistaDoMes, vendaPrevistaPeriodo } from "@/lib/criaFluxo";
import { ritmoDaSemana } from "@/lib/criaFluxoRitmo";
import { habitualDoExtrato, planoDaSemana } from "@/lib/criaFluxoAcao";
import { extratoDaLoja } from "@/lib/extrato/dados";
import { apelidoAtual } from "@/lib/apelido";
import { configDaLoja, fluxoDaLoja } from "@/lib/criaFluxoDados";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { ddmm, ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { brl } from "@/lib/formato";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dsem = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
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
  const [fc, fech, ext] = await Promise.all([
    seguro(fluxoDaLoja(loja, cfg, hoje, somarDias(fim, 21)), null),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -45), hoje), []),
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

  const abertos = fc.dias.flatMap((d) => d.pagamentos.filter((p) => p.tipo === "titulo" || p.tipo === "roteiro").map((p) => ({ fornecedor: p.descricao, valor: p.valor, pagarEm: p.data })));
  const pc1 = pontoCritico(semana, cfg.reservaMin, abertos, ini);

  const venda = vendaPrevistaDoMes(fech, mes);
  const metaMes = Math.round(venda.total * cfg.pctMeta);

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


  return (
    <div className="grid">
      {aviso}
      <div className="c12">{nav}</div>

      {planoAtual && <PlanoAcao atual={planoAtual} proxima={planoProx} apelido={await apelidoAtual()} rotuloAtual={ini === padrao ? "Esta semana" : `Semana ${ddmm(ini)}`} />}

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

      <RitmoSemana rit={rit} hoje={hoje} pctMeta={cfg.pctMeta} vendaSemana={vendaSemana} guardar={guardar} retirada={retirada} tetoCompras={tetoCompras} meta={meta} />

      <div className="c12 card">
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

      <div className="c12 card">
        <CardTopo titulo="Pode retirar?"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Simule antes de qualquer retirada ou pagamento extra</span></CardTopo>
        <div className="cb">
          <PodeRetirar semana={semana} meta={meta} reservaMin={cfg.reservaMin} metaMes={metaMes} proxima={proxima} desde={hoje} />
        </div>
      </div>
    </div>
  );
}
