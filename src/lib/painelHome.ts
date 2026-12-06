// Contas do Painel (funções puras: recebem os dados, devolvem o que a tela mostra).
// Regras: um número por cartão, sempre comparado com a própria loja
// (mesmo dia da semana anterior, mesmo período do mês passado, média dos últimos dias);
// quando falta um dado, o cartão diz o que falta, nunca mostra R$ 0,00 como se fosse verdade.
import { brl, pc } from "./formato";
import { ddmm, somarDias } from "./datas";
import { conferido, diferenca, type Fechamento } from "./fluxo";
import type { DiaPrevisao } from "./previsao";
import type { DadosIndicador, Delta } from "@/components/painel/Indicador";
import type { Coluna, PontoSaldo } from "@/components/painel/Graficos";

export type DiaVenda = { data: string; fat: number; cli: number };
export type MargemDiaria = { data: string; venda: number; custo: number | null; margemReal: number | null; vendaConfiavel: number | null };
export type BoletoAberto = { pagarEm: string; valor: number };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
export const diaCurto = (iso: string) => `${SEMANA[dow(iso)]} ${ddmm(iso)}`;
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const pctTxt = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const pp = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " p.p.";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const qtd = (n: number) => n + (n === 1 ? " boleto" : " boletos");

/** Variação a/b − 1 com seta. `subirEBom`: para venda é bom subir; para custo é ruim. */
export function delta(a: number | null | undefined, b: number | null | undefined, subirEBom = true, rotulo = ""): Delta | null {
  if (!a || !b) return null;
  const v = a / b - 1;
  const txt = (Math.abs(v) < 0.0005 ? "igual" : pctTxt(v)) + (rotulo ? " " + rotulo : "");
  return { texto: txt, sobe: v >= 0, bom: Math.abs(v) < 0.0005 ? null : v > 0 === subirEBom };
}

export type EntradaPainel = {
  hoje: string;
  fechamentos: Fechamento[];       // do 1º dia do mês passado até hoje
  comparativo: DiaVenda[] | null;  // planilha de Vendas (clientes e faturamento por dia)
  margem: MargemDiaria[] | null;   // planilha de Margem diária
  alertasOntem: number;
  margemLidaEm?: string;
  previsao: { saldo: { data: string; saldo: number }; dias: DiaPrevisao[]; baseOutras: string } | null;
  abertos: BoletoAberto[];         // boletos em aberto
};

export function montarPainel(e: EntradaPainel) {
  const { hoje } = e;
  const ontem = somarDias(hoje, -1);
  const mes = hoje.slice(0, 7);
  const porDia = new Map(e.fechamentos.map((f) => [f.data, f]));
  const comp = new Map((e.comparativo ?? []).map((d) => [d.data, d]));
  const venda = (d: string) => porDia.get(d)?.vendaSistema || comp.get(d)?.fat || 0;
  const ult14 = Array.from({ length: 14 }, (_, i) => somarDias(ontem, i - 13));
  const dica = (d: string, txt: string) => diaCurto(d) + "\n" + txt;
  const sem = SEMANA[dow(ontem)];

  // ── 1. Venda de ontem × mesmo dia da semana anterior ──
  const vOntem = venda(ontem), dAnt = somarDias(ontem, -7), vAnt = venda(dAnt);
  const indVenda: DadosIndicador = {
    rotulo: `Venda de ontem · ${diaCurto(ontem)}`, href: "/banco/fluxo", valor: brl(vOntem),
    falta: vOntem ? undefined : { texto: "Fechamento de ontem não lançado.", link: { href: "/banco/fluxo", texto: "Lançar" } },
    delta: delta(vOntem, vAnt, true, `vs ${sem} ant.`),
    nota: vAnt ? { texto: `${diaCurto(dAnt)}: ${brl(vAnt)}` } : undefined,
    mini: { tipo: "barras", valores: ult14.map(venda), dicas: ult14.map((d) => dica(d, venda(d) ? brl(venda(d)) : "sem venda")) },
    estado: vOntem ? "" : "warn",
    origem: ["Venda do sistema do fechamento de caixa de ontem (se ainda não tiver, a planilha de Vendas).", `Comparado com o mesmo dia da semana anterior (${diaCurto(dAnt)}).`, "Mini gráfico: venda dos últimos 14 dias."],
  };

  // ── 2. Venda do mês × mesmo período do mês passado ──
  const diaHoje = Number(hoje.slice(8, 10));
  const mesAnt = e.fechamentos.find((f) => !f.data.startsWith(mes))?.data.slice(0, 7) ?? "";
  const ateDiaAnt = mesAnt ? `${mesAnt}-${String(Math.min(diaHoje - 1, 31)).padStart(2, "0")}` : "";
  // Dia sem fechamento de caixa lançado entra com a venda do sistema (planilha de Vendas), para o total não ficar parado.
  const diasMes = Array.from({ length: Math.max(0, diaHoje - 1) }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
  const diasAnt = mesAnt && diaHoje > 1 ? Array.from({ length: Math.min(diaHoje - 1, 31) }, (_, i) => `${mesAnt}-${String(i + 1).padStart(2, "0")}`).filter((d) => d <= ateDiaAnt) : [];
  const vendidoMes = soma(diasMes.map(venda));
  const mesmoPeriodo = soma(diasAnt.map(venda));
  const semCaixa = diasMes.filter((d) => !porDia.get(d)?.vendaSistema && comp.get(d)?.fat).length;
  const nomeAnt = mesAnt ? MESES[Number(mesAnt.slice(5, 7)) - 1] : "";
  const acumulado = diasMes.reduce<number[]>((l, d) => [...l, (l.at(-1) ?? 0) + venda(d)], []);
  const indMes: DadosIndicador = {
    rotulo: `Venda do mês · ${MESES[Number(mes.slice(5, 7)) - 1]}`, href: "/vendas", valor: brl(vendidoMes),
    falta: diaHoje === 1 ? { texto: "Mês começou hoje." } : undefined,
    delta: delta(vendidoMes, mesmoPeriodo, true, `vs ${nomeAnt}`),
    nota: mesmoPeriodo ? { texto: `1 a ${diaHoje - 1}/${nomeAnt}: ${brl(mesmoPeriodo)}` } : undefined,
    mini: diasMes.length > 1 ? { tipo: "linha", valores: acumulado, dicas: diasMes.map((d, i) => dica(d, "acumulado " + brl(acumulado[i]))) } : undefined,
    origem: ["Soma da venda do sistema dos fechamentos do mês, até ontem." + (semCaixa ? ` ${semCaixa === 1 ? "1 dia ainda sem fechamento de caixa entrou" : semCaixa + " dias ainda sem fechamento de caixa entraram"} com a venda da planilha de Vendas.` : ""), `Comparado com os mesmos dias do mês passado (1 a ${diaHoje - 1} de ${nomeAnt}).`, "Mini gráfico: venda acumulada dia a dia."],
  };

  // ── 3. Ticket médio e 4. Clientes (planilha de Vendas) ──
  const ticketDe = (d: string) => { const c = comp.get(d); return c && c.cli ? c.fat / c.cli : null; };
  const cliDe = (d: string) => comp.get(d)?.cli || null;
  const semComp = { texto: e.comparativo ? "Ontem ainda não está na planilha de Vendas." : "Planilha de Vendas não ligada." };
  const tOntem = ticketDe(ontem), cOntem = cliDe(ontem), tAnt = ticketDe(dAnt), cAnt = cliDe(dAnt);
  const indTicket: DadosIndicador = {
    rotulo: "Ticket médio · ontem", href: "/vendas/comparativo", valor: tOntem ? brl(tOntem) : "—",
    falta: tOntem ? undefined : semComp,
    delta: delta(tOntem, tAnt, true, `vs ${sem} ant.`),
    nota: tAnt ? { texto: `${diaCurto(dAnt)}: ${brl(tAnt)}` } : undefined,
    mini: { tipo: "linha", valores: ult14.map(ticketDe), dicas: ult14.map((d) => dica(d, ticketDe(d) ? brl(ticketDe(d)!) : "—")) },
    origem: ["Faturamento ÷ número de clientes (cupons) do dia, da planilha Vendas – Comparativo.", "Comparado com o mesmo dia da semana anterior."],
  };
  const indClientes: DadosIndicador = {
    rotulo: "Clientes · ontem", href: "/vendas/comparativo", valor: cOntem ? cOntem.toLocaleString("pt-BR") : "—",
    falta: cOntem ? undefined : semComp,
    delta: delta(cOntem, cAnt, true, `vs ${sem} ant.`),
    nota: cAnt ? { texto: `${diaCurto(dAnt)}: ${cAnt.toLocaleString("pt-BR")}` } : undefined,
    mini: { tipo: "barras", valores: ult14.map(cliDe), dicas: ult14.map((d) => dica(d, cliDe(d) ? cliDe(d)!.toLocaleString("pt-BR") + " clientes" : "—")) },
    origem: ["Número de cupons do dia, da planilha Vendas – Comparativo.", "Comparado com o mesmo dia da semana anterior."],
  };

  // ── 5. Margem real de ontem × média dos 7 dias anteriores ──
  const margemDe = (d: string) => e.margem?.find((m) => m.data === d)?.margemReal ?? null;
  const mOntem = margemDe(ontem);
  const ant7 = Array.from({ length: 7 }, (_, i) => margemDe(somarDias(ontem, -1 - i))).filter((v): v is number => v != null);
  const mediaM = ant7.length ? soma(ant7) / ant7.length : null;
  const dm = mOntem != null && mediaM != null ? mOntem - mediaM : null;
  const indMargem: DadosIndicador = {
    rotulo: "Margem real · ontem", href: e.alertasOntem ? "/margem/alertas" : "/margem", valor: mOntem != null ? pc(mOntem) : "—",
    falta: mOntem != null ? undefined : { texto: e.margem ? "Ontem ainda não está na planilha de Margem." : "Planilha de Margem não ligada." },
    delta: dm === null ? null : { texto: pp(dm) + " vs média 7d", sobe: dm >= 0, bom: Math.abs(dm) < 0.0005 ? null : dm > 0 },
    nota: e.alertasOntem ? { texto: `${e.alertasOntem} produto${e.alertasOntem > 1 ? "s" : ""} com prejuízo ou custo errado`, tom: "ruim" } : mediaM != null ? { texto: `média 7 dias: ${pc(mediaM)}` } : undefined,
    mini: { tipo: "linha", valores: ult14.map(margemDe), dicas: ult14.map((d) => dica(d, margemDe(d) != null ? pc(margemDe(d)!) : "—")) },
    estado: e.alertasOntem ? "warn" : "",
    origem: ["(Venda − custo) ÷ venda, só com itens de custo confiável. Planilha Relatórios e Painel › Margem Diária" + (e.margemLidaEm ? `, lida às ${hora(e.margemLidaEm)}.` : "."), "Comparada com a média dos 7 dias anteriores."],
  };

  // ── 6. Caixa: diferença de ontem e do mês ──
  const fOntem = porDia.get(ontem);
  const lancado = !!fOntem && (fOntem.vendaSistema > 0 || conferido(fOntem) > 0);
  const difDe = (d: string) => { const f = porDia.get(d); return f && f.vendaSistema > 0 ? diferenca(f) : null; };
  const difOntem = lancado ? diferenca(fOntem!) : null;
  const difsMes = e.fechamentos.filter((f) => f.data.startsWith(mes) && f.data <= ontem && f.vendaSistema > 0).map(diferenca);
  const difMes = soma(difsMes);
  const diasFalta = difsMes.filter((d) => d < -1).length;
  const sinal = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + brl(Math.abs(v));
  const indCaixa: DadosIndicador = {
    rotulo: "Caixa · diferença de ontem", href: "/banco/fluxo",
    valor: difOntem === null ? "—" : difOntem === 0 ? "Bateu" : sinal(difOntem),
    falta: lancado ? undefined : { texto: "Fechamento de ontem não lançado.", link: { href: "/banco/fluxo", texto: "Lançar" } },
    nota: { texto: `No mês: ${sinal(difMes)} · ${diasFalta} dia${diasFalta === 1 ? "" : "s"} com falta`, tom: difMes < -50 ? "ruim" : "" },
    mini: { tipo: "barras", valores: ult14.map(difDe), dicas: ult14.map((d) => { const v = difDe(d); return dica(d, v == null ? "não lançado" : v === 0 ? "bateu" : (v > 0 ? "sobrou " : "faltou ") + brl(Math.abs(v))); }) },
    estado: difOntem !== null && difOntem < -10 ? "warn" : "",
    origem: ["Diferença = total conferido (dinheiro + cartões + Pix + convênio) − venda do sistema + sangria.", "Positivo = sobrou; negativo = faltou. No mini gráfico, barras vermelhas são os dias com falta."],
  };

  // ── Financeiro ──
  const tot = (l: BoletoAberto[]) => soma(l.map((b) => b.valor));
  const em7 = somarDias(hoje, 7);
  const deHoje = e.abertos.filter((b) => b.pagarEm === hoje);
  const atrasados = e.abertos.filter((b) => b.pagarEm < hoje).sort((a, b) => (a.pagarEm < b.pagarEm ? -1 : 1));
  const prox7 = e.abertos.filter((b) => b.pagarEm > hoje && b.pagarEm <= em7);
  const prox = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i + 1));
  const doDia = (d: string) => tot(e.abertos.filter((b) => b.pagarEm === d));
  const indHoje: DadosIndicador = {
    rotulo: "A pagar hoje", href: "/boletos", valor: brl(tot(deHoje)),
    nota: { texto: deHoje.length ? qtd(deHoje.length) : "nada para hoje", tom: deHoje.length ? "" : "bom" },
    origem: ["Boletos em aberto com data de pagamento hoje (vencimento em fim de semana ou feriado passa para o próximo dia útil)."],
  };
  const ind7: DadosIndicador = {
    rotulo: "A pagar · próximos 7 dias", href: "/boletos", valor: brl(tot(prox7)),
    nota: { texto: qtd(prox7.length) + ` até ${ddmm(em7)}` },
    mini: { tipo: "barras", valores: prox.map(doDia), dicas: prox.map((d) => dica(d, brl(doDia(d)))) },
    origem: ["Boletos em aberto de amanhã até daqui a 7 dias, pela data de pagamento."],
  };
  const indAtras: DadosIndicador = {
    rotulo: "Boletos atrasados", href: "/boletos", valor: brl(tot(atrasados)),
    nota: { texto: atrasados.length ? `${qtd(atrasados.length)} · desde ${ddmm(atrasados[0].pagarEm)}` : "nenhum", tom: atrasados.length ? "ruim" : "bom" },
    estado: atrasados.length ? "bad" : "",
    origem: ["Boletos com data de pagamento antes de hoje que ainda não foram marcados como pagos.", "Se já pagou, marque em Pendências › resolver."],
  };
  const prox7prev = e.previsao ? e.previsao.dias.filter((d) => d.data >= hoje && d.data <= em7) : [];
  const pior = prox7prev.length ? prox7prev.reduce((a, b) => (b.saldo < a.saldo ? b : a)) : null;
  const indPior: DadosIndicador = {
    rotulo: "Menor saldo previsto · 7 dias", href: "/banco/previsao", valor: pior ? brl(pior.saldo) : "—",
    falta: pior ? undefined : { texto: "Informe o saldo do Itaú para prever." },
    nota: pior ? { texto: `em ${diaCurto(pior.data)}`, tom: pior.saldo < 0 ? "ruim" : "" } : undefined,
    mini: prox7prev.length > 1 ? { tipo: "linha", valores: prox7prev.map((d) => d.saldo), dicas: prox7prev.map((d) => dica(d.data, "fica " + brl(d.saldo))) } : undefined,
    estado: pior && pior.saldo < 0 ? "warn" : "",
    origem: [
      e.previsao ? `Parte do saldo informado (${brl(e.previsao.saldo.saldo)} em ${ddmm(e.previsao.saldo.data)}).` : "Sem saldo informado.",
      "Soma as entradas previstas (débito D+1 útil, crédito e vale D+30, Pix na hora) e tira os boletos lançados, as compras fixas do roteiro e a média de outras saídas" + (e.previsao ? ` (${e.previsao.baseOutras}).` : "."),
    ],
  };
  const doMes = e.fechamentos.filter((f) => f.data.startsWith(mes) && f.data <= ontem);
  const vendaCmv = soma(doMes.map((f) => f.vendaSistema)), comprasMes = soma(doMes.map((f) => f.compras));
  const cmv = vendaCmv ? comprasMes / vendaCmv : null;
  const indCmv: DadosIndicador = {
    rotulo: "CMV do mês", href: "/compras/mes", valor: cmv != null ? pc(cmv) : "—",
    falta: cmv != null ? undefined : { texto: "Sem venda no mês para calcular." },
    nota: cmv != null ? { texto: cmv > 0.7 ? `passou ${brl(comprasMes - vendaCmv * 0.7)} do limite` : `limite 70% · cabem ${brl(vendaCmv * 0.7 - comprasMes)}`, tom: cmv > 0.7 ? "ruim" : "bom" } : undefined,
    estado: cmv != null && cmv > 0.7 ? "warn" : "",
    origem: [`Compras ${brl(comprasMes)} ÷ venda ${brl(vendaCmv)} do mês, até ontem (Fluxo de caixa).`, "Regra da loja: compras até 70% da venda."],
  };

  // ── Gráfico: venda dos últimos 14 dias, com a marca do mesmo dia da semana anterior ──
  const colunas: Coluna[] = ult14.map((d) => {
    const v = venda(d), a = venda(somarDias(d, -7));
    return {
      rotulo: d.slice(8, 10), sub: SEMANA[dow(d)].slice(0, 1).toUpperCase(), valor: v || null, ref: a || null, destaque: d === ontem,
      dica: [diaCurto(d), v ? brl(v) : "sem venda lançada", ...(a ? [`${diaCurto(somarDias(d, -7))}: ${brl(a)}${v ? ` (${pctTxt(v / a - 1)})` : ""}`] : [])],
    };
  });
  const comVenda = colunas.filter((c) => c.valor);
  const mediaDia = comVenda.length ? soma(comVenda.map((c) => c.valor!)) / comVenda.length : 0;

  // ── Formas de pagamento do mês ──
  const formas = ([["Débito", "debito"], ["Crédito", "credito"], ["Pix", "pix"], ["Dinheiro", "dinheiro"], ["Alimentação", "alimentacao"], ["Convênio", "convenio"]] as const)
    .map(([nome, k]) => ({ nome, valor: soma(doMes.map((f) => f[k])) })).filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor);

  // ── Saldo previsto e pagamentos da semana ──
  const pontos: PontoSaldo[] = (e.previsao?.dias ?? []).filter((d) => d.data >= hoje).map((d) => ({
    rotulo: SEMANA[dow(d.data)] + " " + d.data.slice(8, 10), saldo: d.saldo,
    dica: [diaCurto(d.data), `Fica: ${brl(d.saldo)}`, `Entra ${brl(d.entradas)} · sai ${brl(d.saidas)}`],
  }));
  const pagamentos: Coluna[] = [hoje, ...prox.slice(0, 6)].map((d) => {
    const n = e.abertos.filter((b) => b.pagarEm === d).length;
    return { rotulo: d.slice(8, 10), sub: SEMANA[dow(d)].slice(0, 1).toUpperCase(), valor: doDia(d) || null, destaque: d === hoje, dica: [diaCurto(d) + (d === hoje ? " (hoje)" : ""), brl(doDia(d)), qtd(n)] };
  });

  return {
    ontem, lancado, difOntem, pior, cmv,
    vendas: [indVenda, indMes, indTicket, indClientes, indMargem, indCaixa],
    financeiro: [indHoje, ind7, indAtras, indPior, indCmv],
    colunas, mediaDia, formas, pontos, pagamentos, totalPag: soma(pagamentos.map((c) => c.valor ?? 0)),
  };
}
