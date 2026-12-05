// Contas do Painel (funções puras: recebem os dados, devolvem o que a tela mostra).
// Regras: comparar sempre com a própria loja (mesmo dia da semana passado, média dos últimos dias);
// quando falta um dado, dizer o que falta, nunca mostrar R$ 0,00 como se fosse verdade.
import { brl, pc } from "./formato";
import { ddmm, somarDias } from "./datas";
import { conferido, diferenca, previsaoDoMes, type Fechamento } from "./fluxo";
import type { DiaPrevisao } from "./previsao";
import type { DadosIndicador, Delta } from "@/components/painel/Indicador";
import type { Coluna, PontoSaldo } from "@/components/painel/Graficos";

export type DiaVenda = { data: string; fat: number; cli: number };
export type MargemDiaria = { data: string; venda: number; custo: number | null; margemReal: number | null; vendaConfiavel: number | null; custoErrado: number | null };
export type Trecho = { t: string; forte?: boolean; tom?: "bom" | "ruim" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
/** "o melhor sábado/domingo", "a melhor segunda…sexta". */
const artigo = (iso: string) => ([0, 6].includes(dow(iso)) ? "o melhor" : "a melhor");
/** "sábado passado", "sexta passada". */
const passado = (iso: string) => ([0, 6].includes(dow(iso)) ? "passado" : "passada");
export const diaCurto = (iso: string) => `${SEMANA[dow(iso)]} ${ddmm(iso)}`;
const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const pctTxt = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const pp = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " p.p.";

/** Variação a/b − 1 em texto com seta. `subirEBom`: para venda é bom subir; para CMV é ruim. */
export function delta(a: number | null | undefined, b: number | null | undefined, subirEBom = true, rotulo = ""): Delta | null {
  if (!a || !b) return null;
  const v = a / b - 1;
  if (Math.abs(v) < 0.0005) return { texto: "igual" + (rotulo ? " " + rotulo : ""), sobe: true, bom: null };
  return { texto: pctTxt(v) + (rotulo ? " " + rotulo : ""), sobe: v > 0, bom: v > 0 === subirEBom };
}

export type EntradaPainel = {
  hoje: string;
  fechamentos: Fechamento[];          // do 1º dia do mês passado até hoje
  vendaPrevistaMes: number;           // média dos 3 meses anteriores (0 = sem histórico)
  comparativo: DiaVenda[] | null;     // planilha de Vendas (clientes e faturamento por dia)
  margem: MargemDiaria[] | null;      // planilha de Margem diária
  alertasOntem: number;
  margemLidaEm?: string;
  previsao: { saldo: { data: string; saldo: number }; dias: DiaPrevisao[]; baseOutras: string } | null;
};

export function montarPainel(e: EntradaPainel) {
  const { hoje } = e;
  const ontem = somarDias(hoje, -1);
  const mes = hoje.slice(0, 7);
  const porDia = new Map(e.fechamentos.map((f) => [f.data, f]));
  const comp = new Map((e.comparativo ?? []).map((d) => [d.data, d]));
  /** Venda do dia: fechamento lançado no site; senão a planilha de Vendas. */
  const venda = (d: string) => (porDia.get(d)?.vendaSistema || comp.get(d)?.fat || 0);

  // ── Venda de ontem ──
  const vOntem = venda(ontem), vSemAnt = venda(somarDias(ontem, -7));
  const fOntem = porDia.get(ontem);
  const lancado = !!fOntem && (fOntem.vendaSistema > 0 || conferido(fOntem) > 0);
  const dif = lancado ? diferenca(fOntem!) : null;
  // Recorde: maior venda do mesmo dia da semana em todo o período lido (~2 meses).
  const mesmos = e.fechamentos.filter((f) => f.data < ontem && dow(f.data) === dow(ontem) && venda(f.data) > 0);
  const recorde = vOntem > 0 && mesmos.length >= 3 && mesmos.every((f) => venda(f.data) < vOntem);

  const indVenda: DadosIndicador = {
    icone: "chart", rotulo: `Venda de ontem (${diaCurto(ontem)})`, valor: brl(vOntem),
    falta: vOntem ? undefined : { texto: "Fechamento de ontem ainda não lançado.", link: { href: "/banco/fluxo", texto: "Lançar fechamento" } },
    delta: delta(vOntem, vSemAnt, true, `vs ${SEMANA[dow(ontem)]} ${passado(ontem)}`),
    linhas: [
      ...(vSemAnt ? [{ texto: `${diaCurto(somarDias(ontem, -7))}: ${brl(vSemAnt)}` }] : []),
      ...(recorde ? [{ texto: `🏆 ${artigo(ontem).replace(/^./, (c) => c.toUpperCase())} ${SEMANA_LONGA[dow(ontem)]} desde ${ddmm(mesmos[0].data)}`, tom: "bom" as const }] : []),
      ...(dif !== null ? [{ texto: dif === 0 ? "Caixa bateu certinho" : `Caixa: ${dif > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(dif))}`, tom: (dif < -10 ? "ruim" : "") as "ruim" | "" }] : []),
    ],
    estado: !vOntem ? "warn" : dif !== null && dif < -10 ? "warn" : "",
    origem: [
      "Venda do sistema lançada no fechamento de caixa de ontem (Banco › Fluxo de caixa)." + (!porDia.get(ontem)?.vendaSistema && comp.get(ontem) ? " Como o fechamento ainda não tem a venda, usei a planilha de Vendas." : ""),
      `Comparação com o mesmo dia da semana anterior (${diaCurto(somarDias(ontem, -7))}).`,
      "Diferença de caixa = total conferido − venda do sistema + sangria.",
    ],
    link: { href: "/banco/fluxo", texto: "Ver fluxo de caixa" },
  };

  // ── Venda do mês ──
  const dias: string[] = [];
  for (let d = mes + "-01"; d.startsWith(mes); d = somarDias(d, 1)) dias.push(d);
  const doMes = e.fechamentos.filter((f) => f.data.startsWith(mes));
  const mesAnt = e.fechamentos.filter((f) => !f.data.startsWith(mes));
  const vendido = soma(doMes.map((f) => f.vendaSistema));
  const projecao = soma(previsaoDoMes(dias, doMes, mesAnt));
  const passou = dias.filter((d) => d < hoje).length / dias.length;
  const meta = e.vendaPrevistaMes;
  const indMes: DadosIndicador = {
    icone: "cal", rotulo: `Venda do mês (${mesNome(mes)})`, valor: brl(vendido),
    falta: vendido || dias[0] !== hoje ? undefined : { texto: "Mês começou hoje: ainda sem venda lançada." },
    delta: meta && projecao ? delta(projecao, meta, true, "previsto vs média") : null,
    barra: meta ? { pct: vendido / meta, marca: passou, tom: vendido / meta >= passou - 0.03 ? "bom" : "ruim" } : undefined,
    linhas: meta ? [
      { texto: `${pc(vendido / meta, 0)} da média mensal (${brl(meta)}) · ${pc(passou, 0)} do mês já passou` },
      { texto: `No ritmo atual fecha em ${brl(projecao)}`, tom: projecao >= meta ? "bom" : "ruim" },
    ] : [{ texto: "Sem meses anteriores para comparar." }],
    origem: [
      "Soma da venda do sistema dos fechamentos do mês.",
      "Média mensal = média da venda dos 3 meses anteriores (regra da planilha).",
      "Ritmo: dias já fechados + previsão dos dias que faltam (média do mesmo dia da semana).",
      "O tracinho na barra marca quanto do mês já passou: barra antes do tracinho = vendendo abaixo da média.",
    ],
    link: { href: "/vendas", texto: "Ver o mês" },
  };

  // ── Ticket médio e clientes (planilha de Vendas) ──
  const cOntem = comp.get(ontem), cAnt = comp.get(somarDias(ontem, -7));
  const ticket = cOntem && cOntem.cli ? cOntem.fat / cOntem.cli : null;
  const ticketAnt = cAnt && cAnt.cli ? cAnt.fat / cAnt.cli : null;
  const indTicket: DadosIndicador = {
    icone: "users", rotulo: "Ticket médio de ontem", valor: ticket ? brl(ticket) : "—",
    falta: ticket ? undefined : { texto: e.comparativo ? "Ontem ainda não está na planilha de Vendas." : "Planilha de Vendas não ligada.", link: { href: "/vendas/comparativo", texto: "Ver vendas" } },
    delta: delta(ticket, ticketAnt, true, `vs ${SEMANA[dow(ontem)]} ${passado(ontem)}`),
    linhas: cOntem?.cli ? [{ texto: `${cOntem.cli.toLocaleString("pt-BR")} clientes` + (cAnt?.cli ? ` (${pctTxt(cOntem.cli / cAnt.cli - 1)})` : "") }] : [],
    origem: ["Ticket médio = faturamento ÷ número de clientes (cupons) do dia, da planilha Vendas – Comparativo.", "Comparação com o mesmo dia da semana anterior."],
    link: { href: "/vendas/comparativo", texto: "Ver comparativo" },
  };

  // ── Margem real de ontem + CMV do mês ──
  const mOntem = e.margem?.find((m) => m.data === ontem && m.margemReal != null) ?? null;
  const ant7 = (e.margem ?? []).filter((m) => m.data < ontem && m.data >= somarDias(ontem, -7) && m.margemReal != null);
  const mediaM = ant7.length ? soma(ant7.map((m) => m.margemReal!)) / ant7.length : null;
  const vendaMesAteOntem = soma(doMes.filter((f) => f.data <= ontem).map((f) => f.vendaSistema));
  const comprasMes = soma(doMes.filter((f) => f.data <= ontem).map((f) => f.compras));
  const cmv = vendaMesAteOntem ? comprasMes / vendaMesAteOntem : null;
  const dm = mOntem && mediaM !== null ? mOntem.margemReal! - mediaM : null;
  const indMargem: DadosIndicador = {
    icone: "pct", rotulo: "Margem real de ontem", valor: mOntem ? pc(mOntem.margemReal!) : "—",
    falta: mOntem ? undefined : { texto: e.margem ? "Ontem ainda não está na planilha de Margem." : "Planilha de Margem não ligada.", link: { href: "/margem", texto: "Ver margem" } },
    delta: dm === null ? null : { texto: pp(dm) + " vs média 7 dias", sobe: dm >= 0, bom: Math.abs(dm) < 0.0005 ? null : dm > 0 },
    linhas: [
      ...(e.alertasOntem ? [{ texto: `${e.alertasOntem} produto${e.alertasOntem > 1 ? "s" : ""} com prejuízo ou custo errado`, tom: "ruim" as const }] : []),
      ...(cmv !== null ? [{ texto: `CMV do mês: ${pc(cmv)} (limite 70%)`, tom: (cmv > 0.7 ? "ruim" : "bom") as "ruim" | "bom" }] : []),
    ],
    estado: e.alertasOntem || (cmv !== null && cmv > 0.7) ? "warn" : "",
    origem: [
      "Margem real = (venda − custo) ÷ venda, só com os itens de custo confiável (planilha Relatórios e Painel › Margem Diária)" + (e.margemLidaEm ? `, lida às ${hora(e.margemLidaEm)}.` : "."),
      mOntem ? `Ontem: venda confiável ${brl(mOntem.vendaConfiavel ?? mOntem.venda)}${mOntem.custo != null ? `, custo ${brl(mOntem.custo)}` : ""}.` : "",
      `CMV do mês = compras ${brl(comprasMes)} ÷ venda ${brl(vendaMesAteOntem)} (fechamentos até ontem). Regra da loja: até 70%.`,
    ].filter(Boolean),
    link: { href: e.alertasOntem ? "/margem/alertas" : "/margem", texto: e.alertasOntem ? "Ver produtos" : "Ver margem" },
  };

  // ── Banco: menor saldo nos próximos 7 dias ──
  const prox = e.previsao ? e.previsao.dias.filter((d) => d.data >= hoje && d.data <= somarDias(hoje, 7)) : [];
  const pior = prox.length ? prox.reduce((a, b) => (b.saldo < a.saldo ? b : a)) : null;
  const indPior: DadosIndicador = {
    icone: "alert", rotulo: "Menor saldo nos próximos 7 dias", valor: pior ? brl(pior.saldo) : "—",
    falta: pior ? undefined : { texto: "Informe o saldo do Itaú para prever.", link: { href: "/#saldo", texto: "Informar saldo" } },
    linhas: pior ? [{ texto: pior.saldo < 0 ? `Fica negativo em ${diaCurto(pior.data)}` : `Em ${diaCurto(pior.data)} · o banco cobre a semana`, tom: pior.saldo < 0 ? "ruim" : "bom" }] : [],
    estado: pior ? (pior.saldo < 0 ? "bad" : "ok") : "warn",
    origem: [
      e.previsao ? `Parte do saldo informado (${brl(e.previsao.saldo.saldo)} em ${ddmm(e.previsao.saldo.data)}).` : "Sem saldo informado.",
      "Soma as entradas previstas (débito D+1 útil, crédito e vale D+30, Pix na hora) e tira os boletos lançados, as compras fixas do roteiro e a média de outras saídas" + (e.previsao ? ` (${e.previsao.baseOutras}).` : "."),
    ],
    link: { href: "/banco/previsao", texto: "Ver previsão dia a dia" },
  };

  // ── Gráfico: venda dos últimos 14 dias ──
  const colunas: Coluna[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = somarDias(ontem, -i), v = venda(d), a = venda(somarDias(d, -7));
    colunas.push({
      rotulo: d.slice(8, 10), sub: SEMANA[dow(d)].slice(0, 1).toUpperCase(), valor: v || null, destaque: d === ontem,
      dica: [diaCurto(d), v ? brl(v) : "sem venda lançada", ...(v && a ? [`vs ${diaCurto(somarDias(d, -7))}: ${pctTxt(v / a - 1)}`] : [])],
    });
  }
  const total14 = soma(colunas.map((c) => c.valor ?? 0));
  const comVenda = colunas.filter((c) => c.valor).length;

  // ── Gráfico: saldo previsto ──
  const pontos: PontoSaldo[] = (e.previsao?.dias ?? []).filter((d) => d.data >= hoje).map((d) => ({
    rotulo: SEMANA[dow(d.data)].slice(0, 3) + " " + d.data.slice(8, 10), saldo: d.saldo,
    dica: [diaCurto(d.data), `Fica: ${brl(d.saldo)}`, `Entra ${brl(d.entradas)} · sai ${brl(d.saidas)}`, ...(d.boletos ? [`Boletos: ${brl(d.boletos)}`] : [])],
  }));

  return { ontem, vOntem, vSemAnt, recorde, lancado, dif, pior, indVenda, indMes, indTicket, indMargem, indPior, colunas, mediaDia: comVenda ? total14 / comVenda : 0, pontos, cmv };
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesNome = (aaaamm: string) => MESES[Number(aaaamm.slice(5, 7)) - 1];
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/** Manchete do dia: a loja em 3 frases, escrita por regras (sem IA). */
export function manchete(p: ReturnType<typeof montarPainel>, saldoInformado: { data: string } | null, hoje: string, pendentes: number): Trecho[][] {
  const frases: Trecho[][] = [];
  const nomeDia = SEMANA_LONGA[dow(p.ontem)];
  if (p.vOntem) {
    const f: Trecho[] = [{ t: `Ontem (${nomeDia}) a loja vendeu ` }, { t: brl(p.vOntem), forte: true }];
    if (p.vSemAnt) {
      const v = p.vOntem / p.vSemAnt - 1;
      f.push({ t: `, ${pctTxt(v)} vs ${nomeDia} ${passado(p.ontem)}`, tom: v >= 0 ? "bom" : "ruim" });
    }
    if (p.recorde) f.push({ t: ` — ${artigo(p.ontem)} ${nomeDia} dos últimos 2 meses 🏆`, tom: "bom" });
    frases.push([...f, { t: "." }]);
  } else frases.push([{ t: "O fechamento de ontem ainda não foi lançado", forte: true }, { t: ": sem ele a venda e o caixa ficam incompletos." }]);

  if (!saldoInformado) frases.push([{ t: "Informe o saldo do Itaú", forte: true }, { t: " para o sistema prever se o dinheiro cobre os pagamentos." }]);
  else if (saldoInformado.data < somarDias(hoje, -3)) frases.push([{ t: `O saldo do banco é de ${ddmm(saldoInformado.data)}: ` }, { t: "atualize", forte: true }, { t: " para a previsão ficar certa." }]);
  else if (p.pior && p.pior.saldo < 0) frases.push([{ t: "Atenção: o banco fica " }, { t: `negativo em ${diaCurto(p.pior.data)} (${brl(p.pior.saldo)})`, forte: true, tom: "ruim" }, { t: "." }]);
  else if (p.pior) frases.push([{ t: "O banco " }, { t: "cobre os pagamentos dos próximos 7 dias", tom: "bom" }, { t: ` (menor saldo ${brl(p.pior.saldo)} em ${diaCurto(p.pior.data)}).` }]);

  frases.push(pendentes
    ? [{ t: pendentes === 1 ? "1 coisa precisa de você" : `${pendentes} coisas precisam de você`, forte: true }, { t: " hoje (lista abaixo)." }]
    : [{ t: "Nada pendente: tudo em dia ✓", tom: "bom" }]);
  return frases;
}
