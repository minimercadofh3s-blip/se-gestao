// Fechamento da semana e do mês (funções puras): números, comparação, "previsto × aconteceu",
// a história em poucas palavras, os ACERTOS (o que deu certo, com o porquê) e as ações.
// Tom de aliado: primeiro o que melhorou, depois o que dá para ajustar.
import { brl, pc } from "./formato";
import { ddmm, somarDias } from "./datas";
import { diasDoMes, diferenca, type Fechamento } from "./fluxo";
import { preverSaldo } from "./previsao";
import { somarMes } from "./meses";
import { mesCurto, numerosDoPeriodo, type DiaMargem } from "./metas";
import type { PrevistoGuardado, Semana } from "./capacidade";
import type { VendaHora } from "./horaHora";

export type DiaComp = { data: string; fat: number; cli: number; cancel: number; cancelQtd: number };
export type BoletoF = { pagarEm: string; valor: number; pago: boolean; fornecedor: string; forma: string };
export type Num = { rotulo: string; valor: string; delta?: { texto: string; bom: boolean | null }; nota?: string };
export type LinhaDia = { data: string; rotulo: string; venda: number | null; ant: number | null; var: number | null; cli: number | null; ticket: number | null; caixa: number | null; melhor?: boolean; pior?: boolean };

const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEM_PL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const diaCurto = (iso: string) => `${SEM[dow(iso)]} ${iso.slice(8, 10)}`;
const pctTxt = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const ppTxt = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " p.p.";
const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const BANCO = (b: BoletoF) => !["Sangria", "Dinheiro", "Cartão"].includes(b.forma);

function var_(a: number | null, b: number | null, subirEBom = true, sufixo = "") {
  if (a == null || !b) return undefined;
  const v = a / b - 1;
  return { texto: (Math.abs(v) < 0.0005 ? "igual" : pctTxt(v)) + sufixo, bom: Math.abs(v) < 0.0005 ? null : v > 0 === subirEBom };
}

/** O que entrou de fato no banco em cada dia (cartões e Pix das vendas), pela mesma regra da previsão. */
function entradasReais(fech: Fechamento[], ini: string, fim: string, hoje: string): number {
  const dias = preverSaldo({ saldo: 0, saldoEm: somarDias(ini, -1), ate: fim, hoje, fechamentos: fech, boletos: [], outrasPorDiaUtil: 0, fixasAEntrar: [] });
  return soma(dias.filter((d) => d.data < hoje).map((d) => d.entradas));
}

/** Horário em que a venda de um dia mais caiu contra o mesmo dia da semana anterior. */
function horarioDaQueda(porHora: { inicio: number; dias: VendaHora[] } | null, dia: string): string | null {
  if (!porHora) return null;
  const a = porHora.dias.find((d) => d.data === dia), b = porHora.dias.find((d) => d.data === somarDias(dia, -7));
  if (!a || !b) return null;
  // janela de 3 horas com a maior queda
  let melhor = { i: -1, d: 0 };
  for (let i = 0; i + 3 <= a.horas.length; i++) {
    const d = soma(a.horas.slice(i, i + 3)) - soma(b.horas.slice(i, i + 3));
    if (d < melhor.d) melhor = { i, d };
  }
  return melhor.i >= 0 && melhor.d < -150 ? `a venda das ${porHora.inicio + melhor.i}h às ${porHora.inicio + melhor.i + 3}h ficou ${brl(-melhor.d)} abaixo` : null;
}

export type EntradaSemana = {
  hoje: string; ini: string;
  fechamentos: Fechamento[];               // de ini−75 dias até hoje
  comparativo: DiaComp[] | null;
  margem: DiaMargem[] | null;
  alertas: { data: string; produto: string }[];
  boletos: BoletoF[];                      // pagar_em de ini até fim + 7
  previsto: PrevistoGuardado | null;       // guardado pelo Painel no começo da semana
  proxima: Semana | null;                  // capacidade da semana seguinte (previsão atual)
  porHora: { inicio: number; dias: VendaHora[] } | null;
};

export function fechamentoSemana(e: EntradaSemana) {
  const { hoje, ini } = e;
  const fim = somarDias(ini, 6), iniAnt = somarDias(ini, -7), fimAnt = somarDias(ini, -1);
  const emAndamento = fim >= hoje;
  const ateReal = emAndamento ? somarDias(hoje, -1) : fim;
  const porDia = new Map(e.fechamentos.map((f) => [f.data, f]));
  const comp = new Map((e.comparativo ?? []).map((d) => [d.data, d]));
  const venda = (d: string) => porDia.get(d)?.vendaSistema || comp.get(d)?.fat || 0;
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(ini, i));
  const dados = { fechamentos: e.fechamentos, comparativo: e.comparativo, margem: e.margem };
  // Semana anterior comparada nos mesmos dias já fechados (semana em andamento: só até ontem).
  const nDias = dias.filter((d) => d <= ateReal).length;
  const agora = numerosDoPeriodo(dados, ini, ateReal), antes = numerosDoPeriodo(dados, iniAnt, somarDias(iniAnt, Math.max(0, nDias - 1)));
  const cancel = (de: string, ate: string) => { const l = (e.comparativo ?? []).filter((d) => d.data >= de && d.data <= ate); return l.length ? { v: soma(l.map((d) => d.cancel)), q: soma(l.map((d) => d.cancelQtd)) } : null; };
  const cAgora = cancel(ini, ateReal), cAntes = cancel(iniAnt, somarDias(iniAnt, Math.max(0, nDias - 1)));
  const vendaSem = soma(dias.filter((d) => d <= ateReal).map(venda)), vendaAnt = soma(dias.filter((d) => d <= ateReal).map((d) => venda(somarDias(d, -7))));
  const cliSem = soma(dias.filter((d) => d <= ateReal).map((d) => comp.get(d)?.cli ?? 0));
  const comprasSem = soma(e.fechamentos.filter((f) => f.data >= ini && f.data <= ateReal).map((f) => f.compras));
  // Compra ÷ venda: até 70% (o CMV). O teto de cada pedido é o de Compras › Teto (débito + PIX da semana do vencimento).
  const teto = vendaSem * 0.7;
  const faltas = dias.filter((d) => d <= ateReal && (porDia.get(d)?.vendaSistema ?? 0) > 0).map((d) => ({ d, v: diferenca(porDia.get(d)!) })).filter((x) => x.v < -1);
  const faltaTot = -soma(faltas.map((x) => x.v));

  // Pagamentos (boletos com data de pagamento na semana)
  const bol = e.boletos.filter((b) => b.pagarEm >= ini && b.pagarEm <= fim);
  const pagos = bol.filter((b) => b.pago), abertos = bol.filter((b) => !b.pago && b.pagarEm < hoje), aVencer = bol.filter((b) => !b.pago && b.pagarEm >= hoje);
  const emDia = bol.filter((b) => b.pagarEm < hoje);

  // Linhas dia a dia
  const linhas: LinhaDia[] = dias.map((d) => {
    const v = d <= ateReal ? venda(d) || null : null, a = venda(somarDias(d, -7)) || null, c = comp.get(d);
    const f = porDia.get(d);
    return { data: d, rotulo: diaCurto(d), venda: v, ant: a, var: v && a ? v / a - 1 : null, cli: c?.cli ?? null, ticket: c && c.cli ? c.fat / c.cli : null, caixa: f && f.vendaSistema > 0 ? diferenca(f) : null };
  });
  const comVar = linhas.filter((l) => l.var != null);
  const melhor = comVar.length > 1 ? comVar.reduce((a, b) => (b.var! > a.var! ? b : a)) : null;
  const pior = comVar.length > 1 ? comVar.reduce((a, b) => (b.var! < a.var! ? b : a)) : null;
  if (melhor) melhor.melhor = true;
  if (pior && pior !== melhor) pior.pior = true;

  // Previsto × aconteceu (capacidade de pagamento)
  const entrou = entradasReais(e.fechamentos, ini, fim, hoje);
  const pagoBanco = soma(pagos.filter(BANCO).map((b) => b.valor));
  let capacidade: { previsto: string; aconteceu: string; porque: string[]; tom: "bom" | "atencao" | "ruim" } | null = null;
  if (e.previsto && !emAndamento) {
    const p = e.previsto, prevPagar = p.boletos + p.fixas, prevFolga = p.entra - prevPagar;
    const folga = entrou - pagoBanco, dif = folga - prevFolga;
    const porque: string[] = [];
    const dEntra = entrou - p.entra;
    if (Math.abs(dEntra) >= 100) porque.push(`Entrou ${brl(Math.abs(dEntra))} ${dEntra > 0 ? "a mais" : "a menos"} que o previsto${vendaAnt ? ` (a venda da semana ficou ${pctTxt(vendaSem / vendaAnt - 1)} contra a anterior)` : ""}.`);
    const dPaga = pagoBanco - prevPagar;
    if (Math.abs(dPaga) >= 100) porque.push(dPaga > 0 ? `Foram pagos ${brl(dPaga)} a mais que o previsto: boletos lançados depois do começo da semana ou compras fora do roteiro.` : `Foram pagos ${brl(-dPaga)} a menos que o previsto${abertos.length ? `: ${abertos.length} boleto${abertos.length > 1 ? "s" : ""} ficou${abertos.length > 1 ? "ram" : ""} em aberto` : ""}.`);
    capacidade = {
      previsto: `Entrar ${brl(p.entra)} e pagar ${brl(prevPagar)} (folga ${brl(prevFolga)})`,
      aconteceu: `Entrou ${brl(entrou)} e foram pagos ${brl(pagoBanco)} (folga ${brl(folga)})`,
      porque, tom: dif >= 0 ? "bom" : dif > -500 ? "atencao" : "ruim",
    };
    if (dif >= 0) capacidade.porque.unshift(`A semana fechou ${brl(dif)} melhor que o previsto.`);
    else capacidade.porque.unshift(`A semana fechou ${brl(-dif)} abaixo do previsto.`);
  }

  // ── Acertos (o que deu certo, com o porquê) ──
  const acertos: string[] = [];
  if (vendaAnt && vendaSem > vendaAnt) acertos.push(`Venda ${pctTxt(vendaSem / vendaAnt - 1)} contra a semana anterior${agora.ticket && antes.ticket && agora.ticket > antes.ticket ? `, puxada pelo ticket médio (${pctTxt(agora.ticket / antes.ticket - 1)})` : agora.clientes && antes.clientes && agora.clientes > antes.clientes ? `, com mais clientes (${pctTxt(agora.clientes / antes.clientes - 1)})` : ""}.`);
  if (nDias >= 3 && !faltas.length) acertos.push("O caixa bateu em todos os dias. Conferência bem feita.");
  if (emDia.length && !abertos.length) acertos.push(`Todos os ${emDia.length} boletos da semana foram pagos em dia.`);
  if (teto && comprasSem && comprasSem <= teto) acertos.push(`Compras dentro dos 70% da venda: ${brl(comprasSem)} de ${brl(teto)}.`);
  if (agora.margem != null && antes.margem != null && agora.margem > antes.margem + 0.002) acertos.push(`Margem real subiu para ${pc(agora.margem)} (${ppTxt(agora.margem - antes.margem)}).`);
  if (capacidade?.tom === "bom") acertos.push(capacidade.porque[0]);

  // ── A história em poucas palavras ──
  const hist: string[] = [];
  if (vendaAnt) {
    const dv = vendaSem / vendaAnt - 1;
    let t = `A venda ${Math.abs(dv) < 0.005 ? "ficou igual à" : dv > 0 ? `subiu ${pctTxt(dv).slice(1)} sobre a` : `caiu ${pctTxt(dv).slice(1)} contra a`} semana anterior${emAndamento ? " (até ontem)" : ""}.`;
    if (agora.clientes && antes.clientes && agora.ticket && antes.ticket) {
      const dc = agora.clientes / antes.clientes - 1, dt = agora.ticket / antes.ticket - 1;
      t += ` Vieram ${Math.abs(dc) < 0.01 ? "quase os mesmos clientes" : `${Math.abs(Math.round(dc * 100))}% ${dc > 0 ? "mais" : "menos"} clientes`} e cada um gastou ${Math.abs(dt) < 0.01 ? "quase o mesmo" : `${Math.abs(Math.round(dt * 100))}% ${dt > 0 ? "a mais" : "a menos"}`}.`;
    }
    hist.push(t);
  }
  if (pior && pior.var! < -0.03) {
    const q = horarioDaQueda(e.porHora, pior.data);
    hist.push(`O dia mais fraco foi ${pior.rotulo} (${pctTxt(pior.var!)})${q ? `: ${q}` : ""}.`);
  }
  if (melhor && melhor.var! > 0.03) hist.push(`O melhor foi ${melhor.rotulo} (${pctTxt(melhor.var!)}).`);
  if (teto && comprasSem) hist.push(`As compras somaram ${brl(comprasSem)}, ${comprasSem <= teto ? "dentro" : `${brl(comprasSem - teto)} acima`} dos 70% da venda da semana (${brl(teto)}).`);
  if (abertos.length) hist.push(`${abertos.length} boleto${abertos.length > 1 ? "s" : ""} (${brl(soma(abertos.map((b) => b.valor)))}) passou${abertos.length > 1 ? "ram" : ""} da data sem baixa.`);

  // ── Ações para a próxima semana (no máximo 3, a mais importante primeiro) ──
  const acoes: string[] = [];
  if (abertos.length) acoes.push(`Dar baixa ou pagar ${abertos.length > 1 ? `os ${abertos.length} boletos em aberto` : "o boleto em aberto"} (${abertos.slice(0, 2).map((b) => b.fornecedor).join(", ")}${abertos.length > 2 ? "…" : ""}), antes de juros.`);
  if (teto && comprasSem > teto) acoes.push(`Compras passaram ${brl(comprasSem - teto)} dos 70% da venda: segure as variáveis que não são de giro na próxima semana.`);
  if (faltaTot > 30) acoes.push(`Conferir o caixa: ${faltas.length} dia${faltas.length > 1 ? "s" : ""} com falta (${faltas.map((x) => diaCurto(x.d)).join(", ")}), somando ${brl(faltaTot)}.`);
  if (pior && pior.var! < -0.05 && acoes.length < 3) acoes.push(`${pior.rotulo[0].toUpperCase() + pior.rotulo.slice(1)} foi o dia mais fraco (${pctTxt(pior.var!)}): vale uma oferta anunciada para ${["o domingo", "a segunda", "a terça", "a quarta", "a quinta", "a sexta", "o sábado"][dow(pior.data)]}.`);
  const alertasSem = e.alertas.filter((a) => a.data >= ini && a.data <= fim);
  if (alertasSem.length && acoes.length < 3) { const q = new Set(alertasSem.map((a) => a.produto)).size; acoes.push(`Corrigir ${q} produto${q > 1 ? "s" : ""} com custo errado ou prejuízo (Margem › Alertas).`); }
  if (e.proxima && acoes.length < 3) acoes.push(e.proxima.folga >= 0 ? `Semana que vem a folga é de ${brl(e.proxima.folga)}: dá para comprar a prazo até esse valor.` : `Semana que vem os pagamentos passam ${brl(-e.proxima.folga)} do que entra: evite novos boletos para ela.`);

  const numeros: Num[] = [
    { rotulo: "Venda da semana", valor: brl(vendaSem), delta: var_(vendaSem, vendaAnt, true, " vs sem. ant.") },
    { rotulo: "Clientes", valor: cliSem ? int(cliSem) : "—", delta: var_(agora.clientes, antes.clientes) },
    { rotulo: "Ticket médio", valor: agora.ticket ? brl(agora.ticket) : "—", delta: var_(agora.ticket, antes.ticket) },
    { rotulo: "Margem real", valor: agora.margem != null ? pc(agora.margem) : "—", delta: agora.margem != null && antes.margem != null ? { texto: ppTxt(agora.margem - antes.margem), bom: agora.margem >= antes.margem } : undefined },
    { rotulo: "Falta no caixa", valor: brl(faltaTot), nota: faltas.length ? `${faltas.length} dia${faltas.length > 1 ? "s" : ""} com falta` : "caixa bateu todos os dias" },
    { rotulo: "Cancelamentos", valor: cAgora ? `${cAgora.q} · ${brl(cAgora.v)}` : "—", nota: cAntes ? `sem. ant.: ${cAntes.q} · ${brl(cAntes.v)}` : undefined },
    { rotulo: "Compras ÷ venda", valor: vendaSem ? pc(comprasSem / vendaSem) : "—", nota: vendaSem ? (comprasSem / vendaSem <= 0.7 ? "dentro dos 70%" : "acima dos 70%") : undefined },
    { rotulo: "Boletos pagos em dia", valor: emDia.length ? `${emDia.length - abertos.length} de ${emDia.length}` : "—", nota: abertos.length ? `${abertos.length} em aberto` : emDia.length ? "nenhum atrasado" : undefined },
  ];

  return {
    ini, fim, rotulo: `${diaCurto(ini)}/${ini.slice(5, 7)} a ${diaCurto(fim)}/${fim.slice(5, 7)}`, rotuloAnt: `${ddmm(iniAnt)} a ${ddmm(fimAnt)}`,
    emAndamento, numeros, linhas, acertos, hist, acoes, capacidade,
    total: { venda: vendaSem, ant: vendaAnt, cli: cliSem, ticket: agora.ticket, caixa: soma(linhas.map((l) => l.caixa ?? 0)) },
    pagamentos: { previsto: soma(bol.map((b) => b.valor)), qtd: bol.length, pago: soma(pagos.map((b) => b.valor)), aberto: soma(abertos.map((b) => b.valor)), aVencer: soma(aVencer.map((b) => b.valor)) },
    compras: { comprado: comprasSem, teto, pct: vendaSem ? comprasSem / vendaSem : null },
  };
}

// ───────────────────────────── Mês ─────────────────────────────

export type EntradaMes = {
  hoje: string; mes: string;
  fechamentos: Fechamento[];               // do 1º dia do mês anterior até o fim do mês
  comparativo: DiaComp[] | null;
  margem: (DiaMargem & { custoErrado?: number | null })[] | null;
  alertas: { data: string; produto: string }[];
  boletos: BoletoF[];
  porHora: { inicio: number; dias: VendaHora[] } | null;
  metas: { valores: Partial<Record<string, number>> } | null;
};

export function fechamentoMes(e: EntradaMes) {
  const { hoje, mes } = e;
  const ant = somarMes(mes, -1), ano = somarMes(mes, -12);
  const dias = diasDoMes(mes), fim = dias.at(-1)!;
  const emAndamento = fim >= hoje;
  const ate = emAndamento ? somarDias(hoje, -1) : fim;
  const n = Number(ate.slice(8, 10));
  const ateAnt = [ant + "-" + String(n).padStart(2, "0"), diasDoMes(ant).at(-1)!].sort()[0];
  const ateAno = [ano + "-" + String(n).padStart(2, "0"), diasDoMes(ano).at(-1)!].sort()[0];
  const dados = { fechamentos: e.fechamentos, comparativo: e.comparativo, margem: e.margem };
  const agora = numerosDoPeriodo(dados, mes + "-01", ate), antes = numerosDoPeriodo(dados, ant + "-01", ateAnt);
  // Ano passado: só pelo comparativo (planilha de Vendas), se tiver.
  const compAno = (e.comparativo ?? []).filter((d) => d.data >= ano + "-01" && d.data <= ateAno);
  const vendaAno = compAno.length >= 20 ? soma(compAno.map((d) => d.fat)) : null;
  const LONGO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const longo = (m: string) => LONGO[Number(m.slice(5, 7)) - 1];
  const nomeAnt = longo(ant), nome = longo(mes);

  // Sobra de caixa (só no fechamento do mês)
  const sobra = (de: string, a: string) => {
    const f = e.fechamentos.filter((x) => x.data >= de && x.data <= a);
    const v = soma(f.map((x) => x.vendaSistema));
    return v ? { venda: v, compras: soma(f.map((x) => x.compras)), fixos: soma(f.map((x) => x.custoFixo)), contas: soma(f.map((x) => x.contaVariavel)) } : null;
  };
  const s = sobra(mes + "-01", ate), sAnt = sobra(ant + "-01", ateAnt);
  const sobraV = s ? s.venda - s.compras - s.fixos - s.contas : null, sobraAnt = sAnt ? sAnt.venda - sAnt.compras - sAnt.fixos - sAnt.contas : null;
  const sobraPorque: string[] = [];
  if (s && sAnt && sobraV != null && sobraAnt != null) {
    const d = sobraV - sobraAnt;
    sobraPorque.push(`Sobraram ${brl(Math.abs(d))} ${d >= 0 ? "a mais" : "a menos"} que em ${nomeAnt}${emAndamento ? " no mesmo período" : ""}.`);
    const partes = [
      { nome: "a venda", d: s.venda - sAnt.venda, sinal: 1 },
      { nome: "as compras", d: s.compras - sAnt.compras, sinal: -1 },
      { nome: "os custos fixos", d: s.fixos - sAnt.fixos, sinal: -1 },
      { nome: "as contas variáveis", d: s.contas - sAnt.contas, sinal: -1 },
    ].filter((p) => Math.abs(p.d) >= 100).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    for (const p of partes.slice(0, 2)) {
      const ajudou = p.d * p.sinal > 0;
      sobraPorque.push(`${p.nome[0].toUpperCase() + p.nome.slice(1)} ${p.d > 0 ? "subi" : "caí"}${p.nome.endsWith("s") ? "ram" : "u"} ${brl(Math.abs(p.d))}: ${ajudou ? "ajudou" : "pesou"} no resultado.`);
    }
  }

  // Dia da semana (média do mês × mês anterior)
  const media = (de: string, a: string, w: number) => { const l = e.fechamentos.filter((f) => f.data >= de && f.data <= a && f.vendaSistema > 0 && dow(f.data) === w).map((f) => f.vendaSistema); return l.length ? soma(l) / l.length : null; };
  const porDiaSemana = [1, 2, 3, 4, 5, 6, 0].map((w) => { const a = media(mes + "-01", ate, w), b = media(ant + "-01", ateAnt, w); return { w, nome: SEM[w], media: a, var: a && b ? a / b - 1 : null }; });
  const comVar = porDiaSemana.filter((x) => x.var != null);
  const melhorDs = comVar.length >= 3 ? comVar.reduce((a, b) => (b.var! > a.var! ? b : a)) : null;
  const piorDs = comVar.length >= 3 ? comVar.reduce((a, b) => (b.var! < a.var! ? b : a)) : null;

  // Mapa de calor: venda média por dia da semana × hora
  let calor: { inicio: number; linhas: { nome: string; horas: number[] }[]; max: number; pico: string | null; fraca: string | null } | null = null;
  if (e.porHora) {
    const doMes = e.porHora.dias.filter((d) => d.data >= mes + "-01" && d.data <= ate && d.total > 0);
    if (doMes.length >= 5) {
      const nh = doMes[0].horas.length;
      const linhas = [1, 2, 3, 4, 5, 6, 0].map((w) => { const l = doMes.filter((d) => dow(d.data) === w); return { nome: SEM[w], horas: Array.from({ length: nh }, (_, i) => (l.length ? soma(l.map((d) => d.horas[i] ?? 0)) / l.length : 0)) }; }).filter((l) => soma(l.horas) > 0);
      const todas = linhas.flatMap((l) => l.horas.map((v, i) => ({ v, i, nome: l.nome })));
      const abertas = todas.filter((x) => x.v > 50);
      const max = Math.max(...todas.map((x) => x.v), 1);
      const pk = abertas.length ? abertas.reduce((a, b) => (b.v > a.v ? b : a)) : null;
      const fr = abertas.length ? abertas.reduce((a, b) => (b.v < a.v ? b : a)) : null;
      calor = { inicio: e.porHora.inicio, linhas, max, pico: pk ? `${pk.nome} ${e.porHora.inicio + pk.i}h` : null, fraca: fr ? `${fr.nome} ${e.porHora.inicio + fr.i}h` : null };
    }
  }

  // Metas do mês: bateu ou não
  const metaLinhas: { nome: string; meta: string; atual: string; ok: boolean }[] = [];
  const mv = e.metas?.valores ?? {};
  const add = (nomeM: string, meta: number | undefined, atual: number | null, fmt: (v: number) => string, maiorMelhor = true) => {
    if (meta == null || atual == null) return;
    metaLinhas.push({ nome: nomeM, meta: fmt(meta), atual: fmt(atual), ok: maiorMelhor ? atual >= meta : atual <= meta });
  };
  add("Venda", mv.venda, agora.venda, brl); add("Ticket médio", mv.ticket, agora.ticket, brl);
  add("Clientes por dia", mv.clientes, agora.clientes, (v) => int(v)); add("Margem real", mv.margem, agora.margem, (v) => pc(v));
  add("Compras ÷ venda", mv.cmv, agora.cmv, (v) => pc(v), false); add("Sobra de caixa", mv.sobra, sobraV, brl); add("Falta no caixa", mv.caixa, agora.caixa, brl, false);

  // Compras, margem e boletos
  const alertas = e.alertas.filter((a) => a.data.startsWith(mes) && a.data <= ate);
  const custoErrado = Math.max(0, ...(e.margem ?? []).filter((m) => m.data.startsWith(mes)).map((m) => m.custoErrado ?? 0));
  const bol = e.boletos.filter((b) => b.pagarEm.startsWith(mes) && b.pagarEm < hoje);
  const atrasados = bol.filter((b) => !b.pago);
  const faltas = e.fechamentos.filter((f) => f.data.startsWith(mes) && f.data <= ate && f.vendaSistema > 0 && diferenca(f) < -1);

  // Acertos, história e plano
  const acertos: string[] = [];
  if (agora.venda && antes.venda && agora.venda > antes.venda) acertos.push(`Venda ${pctTxt(agora.venda / antes.venda - 1)} sobre ${nomeAnt}${vendaAno ? ` e ${pctTxt(agora.venda / vendaAno - 1)} sobre ${mesCurto(ano)}/${ano.slice(2, 4)}` : ""}.`);
  if (agora.ticket && antes.ticket && agora.ticket > antes.ticket * 1.005) acertos.push(`Ticket médio subiu para ${brl(agora.ticket)} (${pctTxt(agora.ticket / antes.ticket - 1)}): cada cliente levando mais.`);
  if (agora.cmv != null && agora.cmv <= 0.7) acertos.push(`Compras dentro da regra: ${pc(agora.cmv)} da venda (limite 70%).`);
  if (sobraV != null && sobraAnt != null && sobraV > sobraAnt) acertos.push(`Sobrou mais dinheiro que em ${nomeAnt}: ${brl(sobraV - sobraAnt)} a mais.`);
  if (bol.length && !atrasados.length) acertos.push(`Todos os ${bol.length} boletos do mês pagos em dia.`);
  const metasBatidas = metaLinhas.filter((m) => m.ok);
  if (metasBatidas.length) acertos.push(`Metas batidas: ${metasBatidas.map((m) => m.nome.toLowerCase()).join(", ")}.`);

  const hist: string[] = [];
  if (agora.venda) {
    let t = `${nome[0].toUpperCase() + nome.slice(1)} vendeu ${brl(agora.venda)}${emAndamento ? " até ontem" : ""}`;
    if (antes.venda) t += `, ${pctTxt(agora.venda / antes.venda - 1)} contra ${emAndamento ? "o mesmo período de " : ""}${nomeAnt}`;
    if (vendaAno) t += ` e ${pctTxt(agora.venda / vendaAno - 1)} contra ${mesCurto(ano)}/${ano.slice(2, 4)}`;
    t += ".";
    if (agora.clientes && antes.clientes && agora.ticket && antes.ticket) {
      const dc = agora.clientes / antes.clientes - 1, dt = agora.ticket / antes.ticket - 1;
      t += ` O resultado veio ${Math.abs(dt) > Math.abs(dc) ? `do ticket (${pctTxt(dt)})` : `do movimento de clientes (${pctTxt(dc)})`}; ${Math.abs(dt) > Math.abs(dc) ? `os clientes por dia ficaram ${pctTxt(dc)}` : `o ticket ficou ${pctTxt(dt)}`}.`;
    }
    hist.push(t);
  }
  if (melhorDs && piorDs && melhorDs !== piorDs) hist.push(`Por dia da semana, o melhor foram as ${SEM_PL[melhorDs.w]} (${pctTxt(melhorDs.var!)}) e o mais fraco as ${SEM_PL[piorDs.w]} (${pctTxt(piorDs.var!)}).`);
  if (faltas.length) hist.push(`A falta no caixa somou ${brl(-soma(faltas.map(diferenca)))} em ${faltas.length} dia${faltas.length > 1 ? "s" : ""}.`);
  if (atrasados.length) hist.push(`${atrasados.length} boleto${atrasados.length > 1 ? "s" : ""} do mês ainda sem baixa (${brl(soma(atrasados.map((b) => b.valor)))}).`);

  const plano: string[] = [];
  if (atrasados.length) plano.push(atrasados.length > 1 ? `Dar baixa ou pagar os ${atrasados.length} boletos sem baixa do mês.` : `Dar baixa ou pagar o boleto sem baixa do mês (${atrasados[0].fornecedor}).`);
  if (agora.cmv != null && agora.cmv > 0.7) plano.push(`Compras em ${pc(agora.cmv)} da venda: no próximo mês, segure as variáveis até voltar para 70%.`);
  if (faltas.length >= 3) plano.push(`Caixa: ${faltas.length} dias com falta. Combine a conferência na troca de turno e anote toda sangria.`);
  if (custoErrado > 0) plano.push(`Corrigir os produtos com custo errado no cadastro (${custoErrado} no pior dia): a margem real fica mais confiável.`);
  if (piorDs && piorDs.var! < -0.05 && plano.length < 3) plano.push(`As ${SEM_PL[piorDs.w]} caíram ${pctTxt(piorDs.var!).slice(1)}: teste uma oferta fixa nesse dia.`);
  if (plano.length < 3) plano.push(`Definir as metas de ${longo(somarMes(mes, 1))} em Vendas › Metas (a sugestão já vem pronta).`);

  const numeros: Num[] = [
    { rotulo: "Venda do mês", valor: agora.venda ? brl(agora.venda) : "—", delta: var_(agora.venda, antes.venda, true, ` vs ${nomeAnt}`), nota: vendaAno && agora.venda ? `${pctTxt(agora.venda / vendaAno - 1)} vs ${mesCurto(ano)}/${ano.slice(2, 4)}` : undefined },
    { rotulo: "Clientes por dia", valor: agora.clientes ? int(agora.clientes) : "—", delta: var_(agora.clientes, antes.clientes, true, ` vs ${nomeAnt}`) },
    { rotulo: "Ticket médio", valor: agora.ticket ? brl(agora.ticket) : "—", delta: var_(agora.ticket, antes.ticket, true, ` vs ${nomeAnt}`) },
    { rotulo: "Margem real", valor: agora.margem != null ? pc(agora.margem) : "—", delta: agora.margem != null && antes.margem != null ? { texto: ppTxt(agora.margem - antes.margem) + ` vs ${nomeAnt}`, bom: agora.margem >= antes.margem } : undefined },
  ];

  return {
    mes, nome, nomeAnt, emAndamento, ate, numeros, acertos, hist, plano, metaLinhas, calor, porDiaSemana,
    sobra: s ? { ...s, valor: sobraV!, ant: sobraAnt, porque: sobraPorque } : null,
    compras: { cmv: agora.cmv, alertas: new Set(alertas.map((a) => a.produto)).size, custoErrado, atrasados: atrasados.length, boletos: bol.length },
    periodo: emAndamento ? `1 a ${n}/${mes.slice(5, 7)} (até ontem), comparado com 1 a ${Number(ateAnt.slice(8))}/${ant.slice(5, 7)}` : `mês fechado, comparado com ${nomeAnt}`,
  };
}
