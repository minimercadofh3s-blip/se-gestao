import "server-only";
// Assist FH: respostas que usam o Cria Fluxo (o que comprar hoje, quanto guardar) e a DCC (como fechou o caixa do mês).
// Tudo calculado pelo sistema com os dados da loja, sem IA.
import type { Loja } from "./dados";
import { boletosDaLoja, fechamentosDaLoja } from "./dados";
import { segundaDa } from "./capacidade";
import { vendaPrevistaPeriodo } from "./criaFluxo";
import { habitualDoExtrato, planoDaSemana } from "./criaFluxoAcao";
import { configDaLoja, fluxoDaLoja } from "./criaFluxoDados";
import { dccDosMeses } from "./criaFluxoDcc";
import { ddmm, nomeMes, somarDias } from "./datas";
import { extratoDaLoja, juntarConciliacoes } from "./extrato/dados";
import { conciliacoesDaLoja } from "./planilhas/conciliacao";
import { dreDaLoja } from "./planilhas/dre";
import { roteirosDaLoja, semanaDeHoje } from "./planilhas/teto";
import { tetoDaLoja } from "./tetoDados";

const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

/** Os planos de ação da loja (semana de hoje em diante), do mesmo jeito que a Meta semanal calcula. */
async function planos(loja: Loja, hoje: string) {
  const { cfg } = await configDaLoja(loja.id);
  const seg = segundaDa(hoje);
  const [fc, fech, ext] = await Promise.all([
    seguro(fluxoDaLoja(loja, cfg, hoje, somarDias(seg, 34)), null),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -60), hoje), []),
    seguro(extratoDaLoja(loja, somarDias(hoje, -40), hoje), null),
  ]);
  if (!fc) return null;
  const ult = ext?.lancamentos.at(-1)?.data;
  const habitual = ext && ult ? habitualDoExtrato(ext.lancamentos, somarDias(ult, 1)) : null;
  const ultimoDia = fc.dias.at(-1)?.data ?? seg;
  const venda = (i: string) => vendaPrevistaPeriodo(fech, i, somarDias(i, 6), hoje).total;
  const base = (i: string) => ({ dias: fc.dias, ini: i, hoje, guardar: Math.round(venda(i) * cfg.pctMeta), retirada: cfg.prolaboreSemana, habitual, vendaPrevista: venda(i), pctMeta: cfg.pctMeta });
  const folgaDe = (i: string) => (somarDias(i, 6) <= ultimoDia ? planoDaSemana(base(i)).folga : null);
  const de = (i: string) => (somarDias(i, 6) <= ultimoDia ? planoDaSemana({ ...base(i), folgaDe }) : null);
  return { de, folgaDe, fech, seg };
}

export async function oQueComprarHoje(loja: Loja, hoje: string): Promise<string> {
  const [p, r] = await Promise.all([planos(loja, hoje), seguro(roteirosDaLoja(loja.cnpj, hoje), null)]);
  const linhas: string[] = [];
  // 1) O roteiro de hoje.
  const qual = r ? semanaDeHoje(r.roteiros, hoje) : null;
  const sem = qual ? r!.roteiros.find((x) => x.mes === qual.mes)?.semanas.find((s) => s.n === qual.n) : undefined;
  const dm = ddmm(hoje);
  const deHoje = (sem?.itens ?? []).filter((i) => i.comprei == null && i.comprarAte > 0 && (i.quando.includes(dm) || /semana/i.test(i.quando)));
  // Cortes do plano: a compra de hoje cai numa semana que pode estar apertada.
  const cortes = p ? [0, 7, 14, 21].flatMap((k) => p.de(somarDias(p.seg, k))?.cortes ?? []) : [];
  if (deHoje.length) {
    const fixa = (t: string) => /^fix/i.test(t.normalize("NFD").replace(/[̀-ͯ]/g, ""));
    linhas.push(`Pelo roteiro, hoje (${dm}) estão previstas:`);
    for (const i of deHoje.sort((a, b) => b.comprarAte - a.comprarAte)) {
      const c = cortes.find((x) => x.fornecedor === i.fornecedor && (!x.compra || x.compra >= hoje));
      const como = [i.prazo, i.comoPaga].filter(Boolean).join(", ");
      linhas.push(fixa(i.tipo)
        ? `- ${i.fornecedor}: até ${brl0(i.comprarAte)} (fixa, pode comprar normal${como ? `; ${como}` : ""})`
        : c && c.para < i.comprarAte - 1
          ? `- ${i.fornecedor}: no máximo ${brl0(c.para)} em vez de ${brl0(i.comprarAte)} (variável; a semana em que vence está apertada)`
          : `- ${i.fornecedor}: até ${brl0(i.comprarAte)} (variável, cabe no caixa${como ? `; ${como}` : ""})`);
    }
  } else linhas.push(`O roteiro não tem compra prevista para hoje (${dm}) que ainda não foi feita.`);
  // 2) Teto de compras (regra da planilha Fluxo Semanal: débito + PIX da semana do vencimento − contas − fixas, × 80%).
  const t = await seguro(tetoDaLoja(loja, hoje), null);
  if (t) {
    const s = t.pedidoSemana, pd = t.pedido;
    linhas.push("", `Pedido feito hoje chega ~${ddmm(pd.chega)} e o boleto vence ${ddmm(pd.vence)}: ${pd.cabe > 0 ? `nesse dia cabe até ${brl0(pd.cabe)}` : "nesse dia não cabe nada"}.`,
      s.aindaPode > 0
        ? `Teto de variáveis da semana de ${ddmm(s.ini)}: ${brl0(s.podeUsar)} (80% de débito + PIX menos contas e fixas). Já lançou ${brl0(s.totVariaveis)}: ainda cabem ${brl0(s.aindaPode)}.`
        : `Teto de variáveis da semana de ${ddmm(s.ini)}: ${brl0(s.podeUsar)}. Já lançou ${brl0(s.totVariaveis)}: passou ${brl0(-s.aindaPode)}. Só o que é fixo e não pode faltar.`);
  }
  if (p) {
    // 3) Compra nova a prazo, fora do roteiro.
    const f14 = p.folgaDe(segundaDa(somarDias(hoje, 14)));
    if (f14 != null) linhas.push("", f14 > 0
      ? `Compra nova fora do roteiro, a prazo de 14 dias: vence na semana de ${ddmm(segundaDa(somarDias(hoje, 14)))}, que tem folga de ${brl0(f14)}. Pode comprar até esse valor sem atrapalhar a meta.`
      : `Compra nova fora do roteiro, a prazo de 14 dias: vence na semana de ${ddmm(segundaDa(somarDias(hoje, 14)))}, que já está ${brl0(-f14)} abaixo da meta. Melhor não.`);
  }
  return linhas.join("\n");
}

export async function quantoGuardar(loja: Loja, hoje: string): Promise<string> {
  const p = await planos(loja, hoje);
  if (!p) return "Falta o saldo de abertura do banco no Cria Fluxo › Parâmetros para eu calcular.";
  // No domingo, a semana que interessa é a que começa amanhã.
  const ini = new Date(hoje + "T12:00:00Z").getUTCDay() === 0 ? somarDias(p.seg, 7) : p.seg;
  const x = p.de(ini);
  if (!x) return "Ainda não tenho a previsão desta semana.";
  const l = [`Semana de ${ddmm(x.ini)} a ${ddmm(x.fim)}: ${x.resumo.texto}`, "",
    `Entram ${brl0(x.entra.total)} das vendas e saem ${brl0(x.sai.total + x.habitual)} (contas marcadas + Pix de costume). Sobram ${brl0(x.gera - x.habitual)}; a meta pede ${brl0(x.precisa)} (guardar ${brl0(x.guardar)} + retirada ${brl0(x.retirada)}).`];
  if (x.porque) l.push("", x.porque);
  if (x.acoes.length) l.push("", "O que fazer, nesta ordem:", ...x.acoes.map((a, i) => `${i + 1}. ${a}`));
  if (x.fecho) l.push("", x.fecho);
  l.push("", "Detalhes em Cria Fluxo › Meta semanal.");
  return l.join("\n");
}

async function dccs(loja: Loja, hoje: string) {
  const { cfg } = await configDaLoja(loja.id);
  const de = somarDias(hoje, -400);
  const [dre, conc, fech, boletos, ext] = await Promise.all([
    seguro(dreDaLoja(loja.cnpj), null), seguro(conciliacoesDaLoja(loja.cnpj), null),
    seguro(fechamentosDaLoja(loja.id, de, hoje), []), seguro(boletosDaLoja(loja.id, de, hoje), []), seguro(extratoDaLoja(loja, de, hoje), null),
  ]);
  if (!dre?.dados) return [];
  return dccDosMeses({ dre: dre.dados.dre, fechamentos: fech, boletos, conciliacoes: ext ? juntarConciliacoes(conc?.lista ?? [], ext) : conc?.lista ?? [], cfg });
}

export async function comoFechouOCaixa(loja: Loja, hoje: string): Promise<string> {
  const m = (await dccs(loja, hoje)).filter((d) => !d.parcial && d.temBanco).at(-1);
  if (!m) return "Ainda não tenho um mês fechado com o extrato do banco para montar a DCC.";
  const l = [`Caixa de ${nomeMes(m.mes + "-01")} (DCC):`];
  if (m.devia != null) l.push(`- Devia ter sobrado: ${brl0(m.devia)}`);
  if (m.banco) l.push(`- Sobrou no banco: ${brl0(m.banco.formou)}`);
  if (m.escapou != null) l.push(m.escapou > 0 ? `- Escapou: ${brl0(m.escapou)}` : `- Sobrou mais que o previsto: ${brl0(-m.escapou)}`);
  if (m.veredito.length) l.push("", ...m.veredito.map((v) => v.texto));
  l.push("", "Detalhes em Cria Fluxo › DCC.");
  return l.join("\n");
}

export async function ondeEscapou(loja: Loja, hoje: string): Promise<string> {
  const m = (await dccs(loja, hoje)).filter((d) => !d.parcial && d.temBanco).at(-1);
  if (!m) return "Ainda não tenho um mês fechado com o extrato do banco para montar a DCC.";
  const faltas = m.rastreio.filter((r) => (r.faltou ?? 0) > 1).sort((a, b) => b.faltou! - a.faltou!);
  if (!faltas.length) return `Em ${nomeMes(m.mes + "-01")} não escapou dinheiro: cada forma de pagamento chegou como devia.`;
  return [`Em ${nomeMes(m.mes + "-01")}, onde o dinheiro escapou:`, ...faltas.map((r) => `- ${r.nome}: ${brl0(r.faltou!)}. ${r.explica}`), ...(m.pendencias.length ? ["", `Ainda há ${m.pendencias.length} lançamento(s) sem explicação no extrato: responda em Banco › Conciliação.`] : []), "", "Detalhes em Cria Fluxo › DCC."].join("\n");
}
